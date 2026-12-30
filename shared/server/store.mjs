import { MongoClient } from "mongodb";
import { check, Problem } from "../domain.mjs";
let connection;
export async function database() {
  const uri = process.env.MONGODB_URI;
  check(
    uri && process.env.JWT_SECRET?.length >= 32,
    "Set MONGODB_URI and a JWT_SECRET of at least 32 characters on the server.",
    503,
  );
  if (!connection)
    connection = (async () => {
      const client = new MongoClient(uri, {
        serverSelectionTimeoutMS: 5000,
        maxPoolSize: 10,
      });
      try {
        await client.connect();
        const db = client.db();
        for (const name of [
          "accounts",
          "visits",
          "reports",
          "prescriptions",
          "messages",
        ]) {
          await db.collection(name).createIndex({ id: 1 }, { unique: true });
        }
        await db
          .collection("accounts")
          .createIndex({ role: 1, email: 1 }, { unique: true });
        for (const actor of ["doctor", "patient"]) {
          await db
            .collection("visits")
            .createIndex(
              { [actor]: 1, date: 1, time: 1 },
              { unique: true, partialFilterExpression: { active: true } },
            );
          for (const name of ["messages", "prescriptions"])
            await db.collection(name).createIndex({ [actor]: 1, created: -1 });
        }
        await db.collection("reports").createIndex({ patient: 1 });
        await db.collection("reports").createIndex({ doctors: 1 });
        await db
          .collection("limits")
          .createIndex({ expires: 1 }, { expireAfterSeconds: 0 });
        return db;
      } catch (error) {
        await client.close();
        throw error;
      }
    })();
  try {
    return await connection;
  } catch {
    connection = null;
    throw new Problem(
      "Database unavailable. Check your MongoDB configuration.",
      503,
    );
  }
}
const query = (db, name, filter, projection) =>
  db
    .collection(name)
    .find(filter, { projection: { _id: 0, ...projection } })
    .sort({ created: -1 })
    .toArray();
export function reportScope(me) {
  check(me.role !== "admin");
  return me.role === "patient" ? { patient: me.id } : { doctors: me.id };
}
export async function snapshot(db, me) {
  const state = {
    me,
    patients: [],
    doctors: [],
    prescriptions: [],
    reports: [],
    messages: [],
    visits: [],
    taken: [],
  };
  if (me.role === "admin") {
    state.doctors = await query(
      db,
      "accounts",
      { role: "doctor", status: { $ne: "Removed" } },
      { password: 0 },
    );
    state.visits = await query(
      db,
      "visits",
      { active: true },
      { doctor: 1, status: 1 },
    );
    return state;
  }
  const filter = { [me.role]: me.id };
  [state.visits, state.prescriptions, state.reports, state.messages] =
    await Promise.all([
      query(db, "visits", filter),
      query(db, "prescriptions", filter),
      query(db, "reports", reportScope(me), { file: 0 }),
      query(db, "messages", filter),
    ]);
  if (me.role === "patient") {
    state.patients = [me];
    state.doctors = await query(
      db,
      "accounts",
      {
        role: "doctor",
        $or: [
          { status: "Approved" },
          { id: { $in: state.visits.map((v) => v.doctor) } },
        ],
      },
      { password: 0, email: 0, phone: 0 },
    );
    state.taken = await query(
      db,
      "visits",
      { active: true },
      { doctor: 1, date: 1, time: 1 },
    );
  } else {
    state.doctors = [me];
    state.patients = await query(
      db,
      "accounts",
      { role: "patient", id: { $in: state.visits.map((v) => v.patient) } },
      { name: 1, id: 1, gender: 1, dob: 1 },
    );
    state.taken = state.visits.filter((v) => v.active);
  }
  return state;
}
export async function apply(db, command) {
  const collection = db.collection(command.table);
  if (command.insert) return collection.insertOne(command.insert);
  const result = await collection.updateOne(
    { id: command.id, revision: command.revision },
    { $set: command.patch, $inc: { revision: 1 } },
  );
  check(result.matchedCount, "The record changed. Refresh and try again.", 409);
}
