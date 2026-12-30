import { decide, days, offset, help } from "../shared/domain.mjs";
const storageKey = "carebridge-sample-v1";
const ids = { doctor: "d1", patient: "p1", admin: "admin" };
const hours = Object.fromEntries(
  days.map((d) => [
    d,
    [
      "09:00",
      "09:30",
      "10:00",
      "10:30",
      "11:00",
      "11:30",
      "14:00",
      "14:30",
      "15:00",
      "16:00",
      "16:30",
    ],
  ]),
);
const readers = [
  "Riya Kapoor",
  "Arjun Patel",
  "Ananya Rao",
  "Vikram Shah",
  "Meera Nair",
];
function seed() {
  const patients = readers.map((name, i) => ({
    name,
    id: "p" + (i + 1),
    role: "patient",
    phone: "+91 00000 0000" + i,
    email: "patient" + (i + 1) + "@example.com",
    gender: ["Female", "Male", "Female", "Male", "Female"][i],
    dob: "199" + i + "-03-12",
  }));
  const doctors = [
    ["Dr. Aarav Mehta", "General Medicine", "MBBS, MD"],
    ["Dr. Kavya Iyer", "Dermatology", "MBBS, MD"],
    ["Dr. Neel Shah", "Cardiology", "MD, DM"],
    ["Dr. Sara Khan", "Ophthalmology", "MBBS, MS"],
    ["Dr. Kiran Verma", "Orthopaedics", "MBBS, MS"],
  ].map(([name, specialty, qualifications], i) => ({
    name,
    specialty,
    qualifications,
    id: "d" + (i + 1),
    address: "CareBridge Clinic, Bengaluru",
    bio: "In-person and video consultations by appointment.",
    email: "doctor" + (i + 1) + "@example.com",
    phone: "+91 00000 0001" + i,
    role: "doctor",
    hours,
    status: i === 4 ? "Pending" : "Approved",
  }));
  const visits = [
    [1, 1, 0, "09:30", "Confirmed", "Follow-up visit"],
    [2, 1, 0, "11:00", "Confirmed", "Annual checkup"],
    [3, 1, 0, "14:30", "Confirmed", "Report review"],
    [4, 1, 0, "16:00", "Confirmed", "General consultation"],
    [5, 1, 1, "10:00", "Pending", "First consultation"],
    [1, 1, 2, "11:30", "Pending", "Follow-up visit"],
    [1, 2, 3, "10:00", "Confirmed", "Routine review"],
    [1, 1, -7, "09:30", "Completed", "Initial visit"],
    [2, 1, -4, "11:00", "Completed", "Routine checkup"],
    [1, 3, -2, "10:30", "Cancelled", "Review"],
  ].map(([p, d, n, time, status, reason], i) => ({
    id: "v" + i,
    patient: "p" + p,
    doctor: "d" + d,
    date: offset(n),
    time,
    status,
    reason,
    link: status === "Confirmed" ? "sample" : "",
    notes: status === "Completed" ? "Reviewed the submitted records." : "",
    active: ["Confirmed", "Pending"].includes(status),
  }));
  const prescriptions = [
    {
      id: "rx",
      doctor: "d1",
      patient: "p1",
      visit: "v7",
      created: offset(-7),
      diagnosis: "Routine follow-up",
      meds: [
        {
          name: "Sample medication",
          dosage: "Example only",
          frequency: "As discussed",
          duration: "Demo",
          instructions: "Illustrative record only.",
        },
      ],
      notes: "Bring your previous reports to the next visit.",
    },
  ];
  const reports = [
    {
      id: "r1",
      doctors: ["d1"],
      patient: "p1",
      name: "Visit-summary.txt",
      date: offset(-7),
      notes: "Fictional record for portal testing.",
      type: "Consultation",
      file:
        "data:text/plain;base64," +
        btoa(
          "CareBridge DEMO - fictional visit summary. No clinical information.",
        ),
    },
  ];
  return {
    accounts: [
      ...doctors,
      ...patients,
      {
        id: "admin",
        role: "admin",
        name: "Clinic administrator",
        email: "admin@example.com",
      },
    ],
    visits,
    prescriptions,
    reports,
    messages: [
      {
        id: "m",
        sender: "d1",
        visit: "v0",
        doctor: "d1",
        patient: "p1",
        text: "Thanks for sharing your visit summary. We can review it at your appointment.",
        created: new Date().toISOString(),
      },
    ],
  };
}
let temporary;
function load() {
  let saved;
  try {
    saved = localStorage.getItem(storageKey);
  } catch {
    return structuredClone((temporary ||= seed()));
  }
  if (saved) {
    try {
      return JSON.parse(saved);
    } catch {
      /* Restore a corrupt sample workspace. */
    }
  }
  const db = seed();
  save(db);
  return db;
}
function save(data) {
  if (temporary) {
    temporary = data;
    return;
  }
  try {
    localStorage.setItem(storageKey, JSON.stringify(data));
  } catch {
    throw new Error(
      "Browser storage is full. Try a smaller file or reset the demo.",
    );
  }
}
export function reset() {
  save(seed());
}
export function selectDoctor(id) {
  const db = load();
  if (
    db.accounts.some(
      (a) => a.role === "doctor" && a.status === "Approved" && a.id === id,
    )
  ) {
    db.selectedDoctor = id;
    save(db);
  }
}
export function view(db, role) {
  const selected =
    role === "doctor" &&
    db.accounts.find(
      (a) =>
        a.role === "doctor" &&
        a.id === db.selectedDoctor &&
        a.status === "Approved",
    );
  const me = selected || db.accounts.find((a) => a.id === ids[role]);
  const mine = (v) => v[role] === me.id;
  const visits =
    role === "admin"
      ? db.visits
          .filter((v) => v.active)
          .map(({ doctor, status }) => ({ doctor, status }))
      : db.visits.filter(mine);
  return {
    me,
    visits,
    patients: db.accounts.filter(
      (a) =>
        a.role === "patient" &&
        (a.id === me.id ||
          (role === "doctor" && visits.some((v) => v.patient === a.id))),
    ),
    doctors: db.accounts.filter(
      (a) =>
        a.role === "doctor" &&
        (role === "admin"
          ? a.status !== "Removed"
          : a.status === "Approved" || visits.some((v) => v.doctor === a.id)),
    ),
    taken: db.visits
      .filter((v) => v.active)
      .map(({ doctor, date, time }) => ({ doctor, date, time })),
    prescriptions: db.prescriptions.filter(mine),
    messages: db.messages.filter(mine),
    reports: db.reports
      .filter((r) => r.patient === me.id || r.doctors.includes(me.id))
      .map(({ file, ...r }) => r),
  };
}
export async function call(role, b) {
  const db = load();
  const state = view(db, role);
  if (!b) return state;
  if (b.action === "help") return { answer: help(b.text) };
  if (b.action === "download" && state.reports.some((r) => r.id === b.id))
    return db.reports.find((r) => r.id === b.id);
  if (b.action === "review" && b.id === "d1" && b.status !== "Approved")
    throw new Error(
      "Keep the primary demo doctor active. Try a different profile.",
    );
  const c = decide(state, b, crypto.randomUUID());
  if (c.insert) db[c.table].unshift(c.insert);
  else
    Object.assign(
      db[c.table].find((r) => r.id === c.id),
      c.patch,
    );
  save(db);
  return { ok: true };
}
