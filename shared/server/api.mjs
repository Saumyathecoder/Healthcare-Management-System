import { randomUUID, createHash, timingSafeEqual } from "node:crypto";
import jwt from "jsonwebtoken";
import bcrypt from "bcryptjs";
import {
  Problem,
  check,
  field,
  profile,
  decide,
  defaultHours,
  help,
} from "../domain.mjs";
import { database, apply, snapshot, reportScope } from "./store.mjs";

function response(data, status = 200, headers = {}) {
  return Response.json(data, {
    status,
    headers: { "Cache-Control": "no-store", ...headers },
  });
}
const hash = (v) => createHash("sha256").update(v).digest();
const secret = () => process.env.JWT_SECRET;
const tokenName = (role) => "carebridge_" + role;
const issuer = "carebridge";
const admin = () => ({
  role: "admin",
  id: "admin",
  email: process.env.ADMIN_EMAIL?.trim().toLowerCase(),
  name: "Administrator",
});
async function limit(db, key, max) {
  const window = 10 * 60 * 1000;
  const bucket = Math.floor(Date.now() / window);
  const count = await db
    .collection("limits")
    .findOneAndUpdate(
      { _id: hash(key + ":" + bucket).toString("hex") },
      {
        $inc: { hits: 1 },
        $setOnInsert: { expires: new Date((bucket + 1) * window) },
      },
      { upsert: true, returnDocument: "after" },
    );
  check(count.hits <= max, "Too many attempts. Try again later.", 429);
}
function session(req, role, id) {
  const token = id
    ? jwt.sign({ sub: id, role }, secret(), {
        algorithm: "HS256",
        issuer,
        expiresIn: "8h",
      })
    : "";
  const secure =
    req.nextUrl.protocol === "https:" ||
    req.headers.get("x-forwarded-proto") === "https";
  return response({ ok: true }, 200, {
    "Set-Cookie":
      tokenName(role) +
      "=" +
      token +
      "; Path=/; HttpOnly; SameSite=Lax; Max-Age=" +
      (id ? 28800 : 0) +
      (secure ? "; Secure" : ""),
  });
}
const denied = "Email or password is incorrect.";
async function authenticate(db, req, role, b) {
  const email = field(b, "email", 254).toLowerCase();
  const pw = b.password;
  check(
    /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) &&
      typeof pw === "string" &&
      pw.length > 0 &&
      Buffer.byteLength(pw) <= 72,
    "Check your email and password (maximum 72 bytes).",
    400,
  );
  await limit(db, role + email, 25);
  if (b.action === "signup") {
    check(role !== "admin");
    check(
      pw.length >= 8,
      "Choose a password of at least eight characters.",
      400,
    );
    const account = {
      ...profile(role, b),
      email,
      role,
      id: randomUUID(),
      revision: 0,
      password: await bcrypt.hash(pw, 12),
      created: new Date().toISOString(),
      status: role === "patient" ? "Approved" : "Pending",
    };
    if (role === "doctor") account.hours = defaultHours();
    await db.collection("accounts").insertOne(account);
    return response({ ok: true, pending: role === "doctor" }, 201);
  }
  if (role === "admin") {
    check(
      admin().email && process.env.ADMIN_PASSWORD?.length >= 12,
      "Configure administrator access on the server.",
      503,
    );
    check(
      email === admin().email &&
        timingSafeEqual(hash(pw), hash(process.env.ADMIN_PASSWORD)),
      denied,
      401,
    );
    return session(req, role, "admin");
  }
  const a = await db.collection("accounts").findOne({ email, role });
  check(a && (await bcrypt.compare(pw, a.password)), denied, 401);
  check(
    a.status === "Approved",
    a.status === "Pending"
      ? "Your registration is waiting for administrator approval."
      : "Your account isn't active. Contact your clinic.",
    403,
  );
  return session(req, role, a.id);
}
async function identify(db, req, role) {
  let payload;
  try {
    payload = jwt.verify(req.cookies.get(tokenName(role))?.value, secret(), {
      algorithms: ["HS256"],
      issuer,
    });
  } catch {
    throw new Problem("Sign in to continue.", 401);
  }
  check(payload.role === role, "Please sign in again.", 401);
  if (role === "admin") {
    check(
      payload.sub === "admin" &&
        admin().email &&
        process.env.ADMIN_PASSWORD?.length >= 12,
    );
    return admin();
  }
  const account = await db
    .collection("accounts")
    .findOne(
      { id: payload.sub, role, status: "Approved" },
      { projection: { password: 0, _id: 0 } },
    );
  check(account, "Sign in to continue.", 401);
  return account;
}
async function assistant(db, me, b) {
  check(me.role === "patient");
  const message = field(b, "text", 500);
  await limit(db, "assistant:" + me.id, 40);
  const url = process.env.ASSISTANT_URL,
    key = process.env.ASSISTANT_SECRET;
  if (url && key) {
    try {
      const r = await fetch(new URL("/chat", url), {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: "Bearer " + key,
        },
        body: JSON.stringify({ message }),
        signal: AbortSignal.timeout(12000),
      });
      if (r.ok) {
        const { answer } = await r.json();
        if (typeof answer === "string" && answer.trim())
          return response({ answer });
      }
    } catch {} // Optional provider. The local navigation guide is always available.
  }
  return response({ answer: help(message) });
}
export async function handle(req) {
  try {
    const role = req.headers.get("x-portal-role");
    check(
      ["admin", "patient", "doctor"].includes(role),
      "Unknown portal.",
      400,
    );
    let b;
    if (req.method === "POST") {
      check(
        req.headers.get("content-type")?.split(";")[0] === "application/json",
      );
      check(
        Number(req.headers.get("content-length") || 0) < 3600000,
        "File too large.",
        413,
      );
      try {
        b = await req.json();
      } catch {
        throw new Problem("Invalid request.");
      }
      check(b && typeof b.action === "string", "Missing action.", 400);
      if (b.action === "logout") return session(req, role);
    }
    const db = await database();
    if (["login", "signup"].includes(b?.action))
      return await authenticate(db, req, role, b);
    const me = await identify(db, req, role);
    if (b?.action === "help") return await assistant(db, me, b);
    if (b?.action === "download") {
      const report = await db
        .collection("reports")
        .findOne({ ...reportScope(me), id: field(b, "id") });
      check(report, "Report unavailable.", 404);
      return response({ file: report.file, name: report.name });
    }
    const state = await snapshot(db, me);
    if (!b) return response(state);
    await apply(db, decide(state, b, randomUUID()));
    return response({ ok: true });
  } catch (e) {
    if (e instanceof Problem) return response({ error: e.message }, e.status);
    if (e.code === 11000)
      return response(
        {
          error: e.keyPattern?.email
            ? "An account already exists. Please sign in."
            : "This slot is already reserved. Choose a different time.",
        },
        409,
      );
    console.error("CareBridge request failed", e.name, e.code);
    return response({ error: "Request failed. Please try again." }, 500);
  }
}
