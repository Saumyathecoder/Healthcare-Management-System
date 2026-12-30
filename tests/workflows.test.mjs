import { test, beforeEach } from "node:test";
import assert from "node:assert/strict";
import {
  decide,
  profile,
  openSlots,
  offset,
  today,
  weekday,
  clinicDate,
  timeLabel,
  safeLink,
  help,
} from "../shared/domain.mjs";
import * as demo from "../demo/store.mjs";

const date = offset(3);
const hours = { [weekday(date)]: ["09:00", "09:30", "10:00"] };
const doctor = { role: "doctor", id: "doctor", hours, status: "Approved" };
const patient = { role: "patient", id: "patient" };
const visit = {
  id: "v",
  date,
  doctor: doctor.id,
  patient: patient.id,
  time: "09:30",
  status: "Confirmed",
  active: true,
  revision: 2,
};
const state = (me) => ({
  me,
  visits: [visit],
  doctors: [doctor],
  patients: [patient],
  taken: [visit],
});
const book = {
  action: "book",
  date,
  time: "09:00",
  doctor: doctor.id,
  patient: "someone else",
  reason: "Review",
};
const file = "data:application/pdf;base64," + btoa("%PDF-1.5\n%%EOF");
const upload = {
  action: "upload",
  doctors: [doctor.id],
  patient: patient.id,
  file,
  type: "Lab",
  name: "sample.pdf",
  date: today(),
};
function rejects(me, b, status) {
  assert.throws(() => decide(state(me), b, "id"), { status });
}

test("dates follow IST across midnight, months and leap days", () => {
  assert.equal(clinicDate("2024-02-29T18:30:00.000Z"), "2024-03-01");
  assert.equal(offset(1, "2024-02-28"), "2024-02-29");
  assert.equal(offset(-1, "2026-01-01"), "2025-12-31");
  assert.equal(timeLabel("00:00"), "12:00 AM");
  assert.equal(timeLabel("12:30"), "12:30 PM");
});
test("profile accepts only editable data and valid dates", () => {
  const p = {
    name: " A ",
    phone: "0000000000",
    gender: "Other",
    dob: "2000-02-29",
    role: "admin",
    status: "Approved",
  };
  assert.deepEqual(profile("patient", p), {
    name: "A",
    phone: p.phone,
    gender: "Other",
    dob: p.dob,
    bloodGroup: "",
  });
  for (const props of [
    { dob: offset(2) },
    { dob: "2025-02-29" },
    { name: " " },
    { phone: "123" },
    { bloodGroup: "X+" },
  ])
    assert.throws(() => profile("patient", { ...p, ...props }), {
      status: 400,
    });
});
test("hours are normalized and limited to half-hour intervals", () => {
  const b = { action: "hours", hours: { Monday: ["10:00", "09:00", "10:00"] } };
  assert.deepEqual(decide(state(doctor), b).patch.hours.Monday, [
    "09:00",
    "10:00",
  ]);
  rejects(doctor, { ...b, hours: { Sunday: ["24:00"] } }, 400);
  rejects(doctor, { ...b, hours: { Sunday: ["09:15"] } }, 400);
  rejects(patient, b, 403);
});
test("slot picker suppresses overlaps with either participant", () => {
  assert.deepEqual(openSlots(state(patient), doctor, date), ["09:00", "10:00"]);
  assert.deepEqual(
    openSlots(state(patient), { ...doctor, id: "second" }, date),
    ["09:00", "10:00"],
  );
  assert.deepEqual(
    openSlots(state(doctor), doctor, date, visit.id),
    hours[weekday(date)],
  );
});
test("bookings derive patient identity from the session", () => {
  const { insert } = decide(state(patient), book, "id");
  assert.equal(insert.patient, patient.id);
  assert.equal(insert.status, "Pending");
  assert.equal(insert.active, true);
  rejects(doctor, book, 403);
  for (const delta of [
    { time: "09:30" },
    { time: "09:15" },
    { date: offset(-1) },
    { date: offset(181) },
    { doctor: "unknown" },
  ])
    rejects(patient, { ...book, ...delta }, 409);
  rejects(patient, { ...book, date: "2026-02-30" }, 400);
});
test("only scoped parties can act, and revision is carried through", () => {
  const changes = decide(state(patient), { action: "cancel", id: visit.id });
  assert.deepEqual(changes.patch, {
    status: "Cancelled",
    active: false,
    link: "",
  });
  assert.equal(changes.revision, 2);
  rejects(patient, { action: "complete", id: "v" }, 403);
  rejects(doctor, { action: "confirm", id: "v" }, 409);
  rejects(doctor, { action: "prescribe", id: "v", meds: [] }, 400);
  rejects(patient, { action: "message", id: "other", text: "private" }, 403);
});
test("meeting links allow HTTPS without embedded credentials", () => {
  for (const u of [
    "http://example.org",
    "javascript:void(0)",
    "https://user@example.org",
    "bad",
  ])
    assert.throws(() => safeLink(u));
  assert.equal(
    safeLink("https://example.org/meeting"),
    "https://example.org/meeting",
  );
  assert.equal(safeLink(""), "");
});
test("file type, date, recipients and filename are validated", () => {
  rejects(patient, { ...upload, doctors: [patient.id] }, 403);
  rejects(doctor, { ...upload, patient: doctor.id }, 403);
  rejects(patient, { ...upload, doctors: ["other"] }, 403);
  rejects(patient, { ...upload, date: offset(1) }, 400);
  rejects(patient, { ...upload, file: "data:text/html;base64,JVBERi0=" }, 400);
  rejects(patient, { ...upload, file: file + "." }, 400);
  const c = decide(state(patient), {
    ...upload,
    name: "../sample.exe",
    patient: "other",
  });
  assert.equal(c.insert.patient, patient.id);
  assert.match(c.insert.name, /^[\w -]+\.pdf$/);
});
test("an active visit prevents doctor removal", () => {
  rejects(
    { role: "admin" },
    { action: "review", id: doctor.id, status: "Removed" },
    409,
  );
});
test("local help covers all key workflows", () => {
  for (const [question, match] of [
    ["booking", /Book visit/],
    ["cancel", /Cancel/],
    ["upload", /Reports/],
    ["prescription", /PDF/],
    ["video", /Join call/],
    ["other", /clinician/],
  ])
    assert.match(help(question), match);
});
const storage = new Map();
beforeEach(() => {
  storage.clear();
  Object.defineProperty(globalThis, "localStorage", {
    configurable: true,
    value: {
      getItem: (k) => storage.get(k),
      setItem: (k, v) => storage.set(k, v),
    },
  });
});
test("demo supports booking, switching to a second doctor, messaging, completion and reset", async () => {
  const initial = await demo.call("patient");
  const d = initial.doctors[1];
  const req = { ...book, doctor: d.id, date: offset(6) };
  await demo.call("patient", req);
  demo.selectDoctor(d.id);
  const doc = await demo.call("doctor");
  const id = doc.visits.find((v) => v.date === req.date).id;
  await demo.call("doctor", { ...req, id, action: "confirm" });
  await demo.call("patient", { action: "message", id, text: "Sample" });
  assert.equal((await demo.call("doctor")).messages[0].text, "Sample");
  await demo.call("doctor", { action: "complete", id, notes: "Sample notes" });
  assert.equal((await demo.call("patient")).visits[0].notes, "Sample notes");
  demo.reset();
  assert.equal(
    (await demo.call("patient")).visits.length,
    initial.visits.length,
  );
  assert.equal((await demo.call("doctor")).me.id, "d1");
});
test("admin approvals appear in the patient directory", async () => {
  const d = (await demo.call("admin")).doctors.find(
    (d) => d.status === "Pending",
  );
  assert(!(await demo.call("patient")).doctors.some((a) => a.id === d.id));
  await demo.call("admin", { action: "review", id: d.id, status: "Approved" });
  assert((await demo.call("patient")).doctors.some((a) => a.id === d.id));
});
