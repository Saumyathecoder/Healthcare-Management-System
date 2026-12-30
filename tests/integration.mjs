// Test production Next servers with an isolated database, never the app's .env.
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { spawn } from "node:child_process";
import { createRequire } from "node:module";
import { setTimeout as wait } from "node:timers/promises";
import { MongoClient } from "mongodb";
import { days, offset, today } from "../shared/domain.mjs";

const port = Number(process.env.TEST_MONGO_PORT || 27017);
assert(Number.isInteger(port) && port > 0 && port < 65536);
const uri =
  "mongodb://127.0.0.1:" +
  port +
  "/carebridge_test_" +
  randomUUID().replaceAll("-", "");
const mongo = new MongoClient(uri, { serverSelectionTimeoutMS: 8000 });
const admin = { email: "admin@example.test", password: randomUUID() };
const servers = [];
const base = {
  doctor: "http://127.0.0.1:15301",
  patient: "http://127.0.0.1:15302",
};
base.admin = base.doctor;
const auth = {};
const next = createRequire(import.meta.url).resolve("next/dist/bin/next");
async function start(role) {
  const url = base[role];
  const child = spawn(
    process.execPath,
    [next, "start", "-H", "127.0.0.1", "-p", new URL(url).port],
    {
      cwd: role + "-portal",
      stdio: "inherit",
      env: {
        ...process.env,
        NEXT_TELEMETRY_DISABLED: "1",
        MONGODB_URI: uri,
        JWT_SECRET: jwtSecret,
        ADMIN_EMAIL: admin.email,
        ADMIN_PASSWORD: admin.password,
        ASSISTANT_URL: "",
        ASSISTANT_SECRET: "",
      },
    },
  );
  servers.push(child);
  for (let i = 0; i < 120; i++) {
    assert.equal(child.exitCode, null);
    const r = await fetch(url + "/" + role + "/login").catch(() => null);
    if (r) {
      assert.equal(r.status, 200);
      assert.match(await r.text(), /Welcome back/);
      return;
    }
    await wait(250);
  }
  throw new Error("Could not start " + role);
}
const jwtSecret = randomUUID();
const request = async (user, b, status = 200) => {
  const role = user.replace(/[0-9]+$/, "");
  const r = await fetch(base[role] + "/api/portal", {
    method: b ? "POST" : "GET",
    headers: {
      "X-Portal-Role": role,
      "Content-Type": "application/json",
      Cookie: auth[user] || "",
    },
    body: b ? JSON.stringify(b) : undefined,
    signal: AbortSignal.timeout(15000),
  });
  const data = await r.json();
  if (status)
    assert.equal(
      r.status,
      status,
      user +
        " " +
        (b?.action || "snapshot") +
        ": " +
        (data.error || "unexpected success"),
    );
  if (b?.action === "login" && r.ok) {
    const cookie = r.headers.get("set-cookie");
    assert.match(cookie, /HttpOnly/);
    assert.match(cookie, /SameSite=Lax/);
    auth[user] = cookie.split(";")[0];
  }
  if (b?.action === "logout") {
    assert.match(r.headers.get("set-cookie"), /Max-Age=0/);
    delete auth[user];
  }
  assert.match(r.headers.get("cache-control"), /no-store/);
  return status ? data : r.status;
};
try {
  await mongo.connect();
  await Promise.all(["doctor", "patient"].map(start));
  for (const role of ["doctor", "patient", "admin"])
    await request(role, null, 401);
  const account = {
    name: "Test Doctor",
    email: "doc@example.test",
    password: randomUUID(),
    phone: "0000000000",
    specialty: "General",
    qualifications: "Demo",
    address: "Test",
  };
  const patient = {
    name: "Test Patient",
    email: "pat@example.test",
    password: randomUUID(),
    phone: "1111111111",
    gender: "Other",
    dob: "1990-06-15",
  };
  const second = { ...patient, email: "user2@example.test" };
  const login = (a) => ({
    action: "login",
    email: a.email,
    password: a.password,
  });
  const signup = (a) => ({ action: "signup", ...a });
  await request("admin", signup(account), 403);
  await request("doctor", signup(account), 201);
  await request("doctor", login(account), 403);
  await request(
    "patient",
    signup({ ...patient, role: "admin", status: "Approved" }),
    201,
  );
  await request(
    "patient",
    signup({ ...patient, email: patient.email.toUpperCase() }),
    409,
  );
  await request("patient2", signup(second), 201);
  await request("patient", login({ ...patient, password: "incorrect" }), 401);
  await request("patient", login(patient));
  await request("patient2", login(second));
  assert.equal((await request("patient")).doctors.length, 0);
  await request("admin", login(admin));
  const d = (await request("admin")).doctors[0];
  assert.equal(d.status, "Pending");
  assert(!("password" in d));
  const review = { action: "review", id: d.id, status: "Approved" };
  await request("patient", review, 403);
  await request("admin", review);
  await request("doctor", login(account));
  assert.equal((await request("doctor")).me.id, d.id);
  assert.equal((await request("patient")).me.role, "patient");
  assert.equal((await request("patient")).doctors[0].email, undefined);
  await request("doctor", {
    action: "profile",
    ...account,
    bio: "Clinic bio",
    role: "admin",
  });
  assert.equal((await request("patient")).doctors[0].bio, "Clinic bio");
  await request("patient", {
    action: "profile",
    ...patient,
    name: "Updated patient",
  });
  assert.equal((await request("patient")).me.name, "Updated patient");
  console.log(
    "PASS registration, pending access, review, sessions, profiles and privacy",
  );
  await request("doctor", {
    action: "hours",
    hours: Object.fromEntries(
      days.map((day) => [day, ["09:00", "10:00", "11:00"]]),
    ),
  });
  const date = offset(2);
  const book = {
    action: "book",
    doctor: d.id,
    date,
    time: "09:00",
    reason: "Test visit",
  };
  await request("patient", { ...book, time: "09:30" }, 409);
  const race = await Promise.all(
    ["patient", "patient2"].map((user) => request(user, book, 0)),
  );
  assert.deepEqual([...race].sort(), [200, 409]);
  const [owner, stranger] =
    race[0] === 200 ? ["patient", "patient2"] : ["patient2", "patient"];
  const pid = (await request(owner)).me.id;
  const v = (await request("doctor")).visits[0];
  const id = v.id;
  assert.equal(v.patient, pid);
  assert.equal((await request(stranger)).visits.length, 0);
  assert.equal((await request(stranger)).taken[0].patient, undefined);
  assert.equal((await request("admin")).visits[0].reason, undefined);
  await request("admin", { ...review, status: "Removed" }, 409);
  await request(stranger, { action: "cancel", id }, 403);
  const confirm = {
    action: "confirm",
    id,
    date,
    time: book.time,
    link: "https://example.test/visit",
  };
  await request(owner, confirm, 403);
  await request("doctor", { ...confirm, link: "http://example.test" }, 400);
  await request("doctor", confirm);
  assert.equal((await request(owner)).visits[0].link, confirm.link);
  await request("doctor", { ...confirm, action: "reschedule", time: "10:00" });
  assert.equal((await request(owner)).visits[0].time, "10:00");
  await request(stranger, book);
  const temp = (await request(stranger)).visits[0];
  await request(stranger, { action: "cancel", id: temp.id });
  assert.equal((await request(stranger)).visits[0].status, "Cancelled");
  console.log(
    "PASS availability, concurrent booking, confirmation, rescheduling and cancellation",
  );
  const message = { action: "message", id, text: "Sample message" };
  await request(stranger, message, 403);
  await request(owner, message);
  assert.equal((await request("doctor")).messages[0].sender, pid);
  await request("doctor", { ...message, text: "Sample reply" });
  assert.equal((await request(owner)).messages.length, 2);
  const upload = {
    action: "upload",
    type: "Lab",
    doctors: [d.id],
    name: "sample.pdf",
    date: today(),
    file:
      "data:application/pdf;base64," +
      Buffer.from("%PDF-1.4\n%%EOF").toString("base64"),
  };
  await request(stranger, upload, 403);
  await request(
    owner,
    { ...upload, file: "data:application/pdf;base64,ZmFrZQ==" },
    400,
  );
  await request(owner, upload);
  const report = (await request("doctor")).reports[0];
  assert.equal(report.file, undefined);
  const download = { action: "download", id: report.id };
  await request(stranger, download, 404);
  await request("admin", download, 403);
  assert.equal((await request("doctor", download)).file, upload.file);
  await request("doctor", { ...upload, patient: pid });
  assert.equal((await request(owner)).reports.length, 2);
  assert.equal((await request(stranger)).reports.length, 0);
  await request("doctor", { action: "complete", id, notes: "Demo notes" });
  await request("doctor", {
    action: "prescribe",
    id,
    diagnosis: "Sample",
    meds: [
      { name: "Sample", dosage: "Demo", frequency: "Demo", duration: "Demo" },
    ],
  });
  const records = await request(owner);
  assert.equal(records.visits[0].notes, "Demo notes");
  assert.equal(records.prescriptions[0].doctor, d.id);
  assert.equal((await request(stranger)).prescriptions.length, 0);
  assert.match(
    (await request(owner, { action: "help", text: "Book visit" })).answer,
    /Find a doctor/,
  );
  await request("admin", { ...review, status: "Removed" });
  await request("doctor", null, 401);
  await request(owner, { action: "logout" });
  await request(owner, null, 401);
  console.log(
    "PASS messages, files, consultation notes, prescriptions, assistant, removal and logout",
  );
} finally {
  for (const child of servers) child.kill("SIGTERM");
  try {
    await mongo.db().dropDatabase();
  } finally {
    await mongo.close();
  }
}
