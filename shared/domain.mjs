// Pure validation and workflow rules shared by the API and the isolated demo.
export class Problem extends Error {
  constructor(message, status = 400) {
    super(message);
    this.status = status;
  }
}
export function check(
  ok,
  message = "You don't have permission to do that.",
  status = 403,
) {
  if (!ok) throw new Problem(message, status);
}
export function field(input, name, limit = 120, optional = false) {
  const value = input?.[name] ?? "";
  check(
    typeof value === "string" &&
      value.length <= limit &&
      (optional || value.trim()),
    "Check " + name + " (up to " + limit + " characters).",
    400,
  );
  return value.trim();
}
export const days = [
  "Sunday",
  "Monday",
  "Tuesday",
  "Wednesday",
  "Thursday",
  "Friday",
  "Saturday",
];
export const types = [
  "Lab",
  "Imaging",
  "Pathology",
  "Consultation",
  "Discharge",
  "Other",
];
export function now() {
  return new Date(Date.now() + 330 * 60000).toISOString().slice(0, 16);
}
export const bloodGroups = ["A+", "A-", "B+", "B-", "AB+", "AB-", "O+", "O-"];
export const clinicDate = (stamp) =>
  stamp.length === 10
    ? stamp
    : new Date(Date.parse(stamp) + 330 * 60000).toISOString().slice(0, 10);
export function today() {
  return now().slice(0, 10);
}
export function offset(n, date = today()) {
  return new Date(Date.parse(date) + n * 86400000).toISOString().slice(0, 10);
}
export const weekday = (date) => days[new Date(date).getUTCDay()];
export const dateLabel = (
  date,
  options = { day: "numeric", month: "short", year: "numeric" },
) =>
  new Date(date).toLocaleDateString("en-IN", { ...options, timeZone: "UTC" });
export function timeLabel(t) {
  return (
    ((Number(t.slice(0, 2)) + 11) % 12) +
    1 +
    t.slice(2) +
    (t < "12" ? " AM" : " PM")
  );
}
function calendar(d) {
  check(
    typeof d === "string" &&
      /^\d{4}-\d\d-\d\d$/.test(d) &&
      Number.isFinite(Date.parse(d)) &&
      offset(0, d) === d,
    "Enter a valid date.",
    400,
  );
  return d;
}
const validTime = (t) =>
  typeof t === "string" && /^([01]\d|2[0-3]):[03]0$/.test(t);
export const slots = Array.from(
  { length: 48 },
  (_, i) =>
    String(Math.floor(i / 2)).padStart(2, "0") + (i % 2 ? ":30" : ":00"),
);
export const defaultHours = () =>
  Object.fromEntries(
    days
      .slice(1, 6)
      .map((d) => [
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
          "15:30",
          "16:00",
        ],
      ]),
  );
export function profile(role, input) {
  const data = {
    name: field(input, "name", 80),
    phone: field(input, "phone", 22),
  };
  check(
    /^\+?[\d ()-]+$/.test(data.phone) &&
      /^\d{7,15}$/.test(data.phone.replace(/\D/g, "")),
    "Enter a valid phone number.",
    400,
  );
  if (role === "doctor") {
    Object.assign(data, {
      specialty: field(input, "specialty", 60),
      qualifications: field(input, "qualifications"),
      address: field(input, "address", 200),
      bio: field(input, "bio", 600, true),
    });
  } else {
    data.dob = calendar(input.dob);
    check(
      data.dob <= today() && data.dob >= "1900-01-01",
      "Check your date of birth.",
      400,
    );
    check(
      ["Female", "Male", "Other", "Prefer not to say"].includes(input.gender),
      "Select a gender.",
      400,
    );
    data.gender = input.gender;
    data.bloodGroup = field(input, "bloodGroup", 3, true);
    check(
      !data.bloodGroup || bloodGroups.includes(data.bloodGroup),
      "Select a valid blood group.",
      400,
    );
  }
  return data;
}
export function openSlots(state, doctor, date, except = "") {
  const available = doctor?.hours?.[weekday(date)] || [];
  const sameSlot = (v, t) => v.date === date && v.time === t;
  const current = state.visits.find(
    (v) => v.id === except && v.doctor === doctor?.id,
  );
  const clock = now();
  return available.filter((t) => {
    if (date + "T" + t <= clock) return false;
    if (
      state.me.role === "patient" &&
      state.visits.some((v) => active(v) && sameSlot(v, t))
    )
      return false;
    if (current && sameSlot(current, t)) return true;
    return !state.taken.some((v) => v.doctor === doctor.id && sameSlot(v, t));
  });
}
export function safeLink(link) {
  if (!link) return "";
  try {
    const url = new URL(link);
    if (url.protocol === "https:" && !url.username && !url.password)
      return url.href;
  } catch {}
  throw new Problem("Please enter a valid HTTPS meeting link.");
}
export const active = (v) => ["Pending", "Confirmed"].includes(v.status);
export const associated = (s, id) =>
  s.visits.some(
    (v) =>
      v[s.me.role] === s.me.id &&
      v[s.me.role === "doctor" ? "patient" : "doctor"] === id &&
      ["Confirmed", "Completed"].includes(v.status),
  );
function schedule(state, d, b, except) {
  const date = calendar(b.date);
  check(
    d?.status === "Approved" &&
      validTime(b.time) &&
      date <= offset(180) &&
      openSlots(state, d, date, except).includes(b.time),
    "Select an available future time within 180 days.",
    409,
  );
  return { date, time: b.time };
}
export function decide(s, b, id) {
  const m = s.me,
    doctor = m.role === "doctor",
    patient = m.role === "patient";
  const visit = s.visits.find((v) => v.id === b.id);
  const add = (table, data) => ({
    table,
    insert: { id, created: new Date().toISOString(), ...data },
  });
  const change = (table, record, patch) => ({
    table,
    id: record.id,
    revision: record.revision ?? 0,
    patch,
  });
  switch (b.action) {
    case "profile":
      check(patient || doctor);
      return change("accounts", m, profile(m.role, b));
    case "hours": {
      check(doctor);
      let hours = {};
      for (const day of days) {
        const times = b.hours?.[day] ?? [];
        check(
          Array.isArray(times) && times.length <= 48 && times.every(validTime),
          "Invalid availability.",
          400,
        );
        hours[day] = [...new Set(times)].sort();
      }
      return change("accounts", m, { hours });
    }
    case "review": {
      const account = s.doctors.find((d) => d.id === b.id);
      check(
        m.role === "admin" &&
          account &&
          ["Approved", "Rejected", "Removed"].includes(b.status),
      );
      check(
        !(
          b.status !== "Approved" &&
          s.visits.some((v) => active(v) && v.doctor === account.id)
        ),
        "Resolve active appointments before removing access.",
        409,
      );
      return change("accounts", account, { status: b.status });
    }
    case "book": {
      check(patient);
      const d = s.doctors.find((d) => d.id === b.doctor);
      const slot = schedule(s, d, b);
      check(
        !s.visits.some(
          (v) => active(v) && v.date === slot.date && v.time === slot.time,
        ),
        "You already have an appointment at this time.",
        409,
      );
      return add("visits", {
        ...slot,
        patient: m.id,
        doctor: d.id,
        reason: field(b, "reason", 500),
        status: "Pending",
        active: true,
        revision: 0,
      });
    }
    case "confirm":
    case "reschedule": {
      check(doctor && visit && active(visit));
      check(
        visit.status === (b.action === "confirm" ? "Pending" : "Confirmed"),
        "Appointment has already changed.",
        409,
      );
      return change("visits", visit, {
        ...schedule(s, m, b, visit.id),
        status: "Confirmed",
        link: safeLink(field(b, "link", 500, true)),
      });
    }
    case "cancel":
      check((doctor || patient) && visit && active(visit));
      return change("visits", visit, {
        status: "Cancelled",
        active: false,
        link: "",
      });
    case "complete":
      check(doctor && visit?.status === "Confirmed");
      return change("visits", visit, {
        status: "Completed",
        active: false,
        notes: field(b, "notes", 2000, true),
      });
    case "prescribe": {
      check(doctor && ["Confirmed", "Completed"].includes(visit?.status));
      check(
        Array.isArray(b.meds) && b.meds.length && b.meds.length <= 20,
        "Include 1 to 20 medications.",
        400,
      );
      const meds = b.meds.map((x) => ({
        name: field(x, "name"),
        dosage: field(x, "dosage"),
        frequency: field(x, "frequency"),
        duration: field(x, "duration"),
        instructions: field(x, "instructions", 300, true),
      }));
      return add("prescriptions", {
        doctor: m.id,
        patient: visit.patient,
        visit: visit.id,
        diagnosis: field(b, "diagnosis", 400),
        meds,
        notes: field(b, "notes", 2000, true),
      });
    }
    case "upload": {
      const recipients = doctor ? [m.id] : b.doctors;
      const pid = doctor ? b.patient : m.id;
      check(
        (patient || doctor) &&
          Array.isArray(recipients) &&
          recipients.length > 0 &&
          recipients.length <= 10 &&
          recipients.every(
            (i) =>
              associated(s, doctor ? pid : i) &&
              (doctor ||
                s.doctors.some((d) => d.id === i && d.status === "Approved")),
          ),
      );
      check(
        types.includes(b.type) && calendar(b.date) <= today(),
        "Choose a report type and date.",
        400,
      );
      const file = field(b, "file", 3500000);
      check(
        /^data:(application\/pdf;base64,JVBERi0|image\/png;base64,iVBORw0KGgo|image\/jpeg;base64,\/9j\/)/.test(
          file,
        ) &&
          /^[a-zA-Z0-9+/]+={0,2}$/.test(file.split(",")[1]) &&
          file.split(",").length === 2,
        "Upload a PDF, PNG or JPEG up to 2.5 MB.",
        400,
      );
      const encoded = file.split(",")[1];
      const size =
        (encoded.length * 3) / 4 -
        (encoded.endsWith("==") ? 2 : encoded.endsWith("=") ? 1 : 0);
      check(
        encoded.length % 4 === 0 && size <= 2500000,
        "Invalid file length or size exceeds 2.5 MB.",
        400,
      );
      const extension = file.startsWith("data:application/pdf")
        ? "pdf"
        : file.startsWith("data:image/png")
          ? "png"
          : "jpg";
      const stem =
        field(b, "name", 160)
          .replace(/\.[^.]*$/, "")
          .replace(/[^a-zA-Z0-9 _-]/g, "_")
          .trim() || "report";
      return add("reports", {
        patient: pid,
        doctors: [...new Set(recipients)],
        uploadedBy: m.id,
        type: b.type,
        date: b.date,
        name: stem + "." + extension,
        notes: field(b, "notes", 500, true),
        file,
      });
    }
    case "message":
      check(
        (patient || doctor) &&
          visit &&
          ["Confirmed", "Completed"].includes(visit.status),
      );
      return add("messages", {
        visit: visit.id,
        doctor: visit.doctor,
        patient: visit.patient,
        sender: m.id,
        text: field(b, "text", 1200),
      });
    default:
      throw new Problem("Unknown action.");
  }
}
export function help(text) {
  if (/cancel|reschedul|move/i.test(text))
    return "Open Appointments and choose Cancel on a pending or confirmed visit. To change a confirmed time, message your doctor or cancel and book another slot.";
  if (/prescri|medication/i.test(text))
    return "Select Prescriptions to review a doctor’s instructions. Open a record to print it or save it as a PDF.";
  if (/file|report|upload/i.test(text))
    return "Open Reports and select Upload report. You can share a PDF, PNG or JPEG with a doctor after they confirm your appointment.";
  if (/meet|video|call|join/i.test(text))
    return "Open a confirmed appointment and select Join call. If the meeting link is missing, use Messages to request it.";
  if (/book|schedule|appointment|doctor|time|available/i.test(text))
    return "Open Find a doctor, filter by specialty, choose Book visit, then select a date and time. Your request stays pending until the doctor confirms it.";
  return "I can help with booking, cancelling, video visits, prescriptions and reports. For medical questions please speak with your clinician.";
}
