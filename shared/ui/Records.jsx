import { useState, useEffect, useRef } from "react";
import {
  Plus,
  Pill,
  FileText,
  Download,
  Printer,
  Trash2,
  Send,
} from "lucide-react";
import {
  today,
  clinicDate,
  dateLabel,
  timeLabel,
  associated,
  types,
  slots,
  days,
} from "../domain.mjs";
import {
  Dialog,
  Actions,
  Input,
  Avatar,
  Empty,
  Filter,
  Heading,
  PersonFields,
  data,
  person,
  other,
} from "./common";
export function Profile({ state, submit, busy, role, open, go }) {
  const m = state.me;
  return (
    <>
      <Heading
        title="My profile"
        subtitle="Keep your contact and profile details up to date."
      />
      <div className="grid profile">
        <section className="card pad">
          <Avatar name={m.name} />
          <h2>{m.name}</h2>
          <p>{m.email}</p>
          <p>{m.specialty || "Patient"}</p>
          {role === "patient" && (
            <small>Blood group · {m.bloodGroup || "Unknown"}</small>
          )}
        </section>
        <form
          key={m.revision}
          className="card pad"
          onSubmit={(e) =>
            submit({ ...data(e), action: "profile" }, "Profile updated")
          }
        >
          <h2>Personal information</h2>
          <div className="fields">
            <PersonFields role={role} me={m} />
          </div>
          <button disabled={busy}>Save changes</button>
        </form>
      </div>
      {role === "patient" && (
        <section className="card pad stack history">
          <div className="between wrap">
            <h2>Medical history</h2>
            <button className="link" onClick={() => go("appointments")}>
              All visits
            </button>
          </div>
          <div className="grid">
            <div className="stack">
              <h3>Recent consultations</h3>
              {state.visits
                .filter((v) => v.status === "Completed")
                .sort((a, b) =>
                  (b.date + b.time).localeCompare(a.date + a.time),
                )
                .slice(0, 3)
                .map((v) => (
                  <button
                    className="outline"
                    key={v.id}
                    onClick={() => open({ kind: "details", v })}
                  >
                    {dateLabel(v.date)} · {other(state, v).name}
                  </button>
                ))}
              {!state.visits.some((v) => v.status === "Completed") && (
                <p>No completed visits yet.</p>
              )}
            </div>
            <div className="stack">
              <h3>Recorded diagnoses and medications</h3>
              {state.prescriptions.slice(0, 3).map((rx) => (
                <button
                  className="outline"
                  key={rx.id}
                  onClick={() => open({ kind: "viewRx", rx })}
                >
                  {rx.diagnosis} · {rx.meds.map((m) => m.name).join(", ")}
                </button>
              ))}
              {!state.prescriptions.length && <p>No prescriptions yet.</p>}
              <button className="link" onClick={() => go("prescriptions")}>
                All prescriptions
              </button>
            </div>
          </div>
        </section>
      )}
    </>
  );
}
export function Availability({ state, submit, busy }) {
  const [hours, edit] = useState(state.me.hours || {});
  const [day, select] = useState("Monday");
  const times = hours[day] || [];
  const update = (arr) => edit({ ...hours, [day]: arr });
  return (
    <>
      <Heading
        title="Availability"
        subtitle="Set weekly 30-minute slots in India Standard Time. Existing visits stay booked."
      />
      <div className="card pad stack">
        <div className="tabs weekdays">
          {days.map((d) => (
            <button key={d} aria-pressed={day === d} onClick={() => select(d)}>
              {d.slice(0, 3)} ({hours[d]?.length || 0})
            </button>
          ))}
        </div>
        <div className="between">
          <h2>{day}</h2>
          <button className="link" onClick={() => update([])}>
            Clear day
          </button>
        </div>
        <div className="slots hours">
          {slots.map((t) => (
            <button
              key={t}
              aria-pressed={times.includes(t)}
              onClick={() =>
                update(
                  times.includes(t)
                    ? times.filter((item) => item !== t)
                    : [...times, t],
                )
              }
            >
              {timeLabel(t)}
            </button>
          ))}
        </div>
        <div className="row wrap">
          <button
            disabled={busy}
            onClick={() =>
              submit({ action: "hours", hours }, "Availability saved")
            }
          >
            Save availability
          </button>
          <button
            className="outline"
            onClick={() =>
              edit({
                ...hours,
                ...Object.fromEntries(days.slice(1, 6).map((d) => [d, times])),
              })
            }
          >
            Copy to weekdays
          </button>
        </div>
      </div>
    </>
  );
}
export function Admin({ state, open }) {
  const [q, set] = useState("");
  const doctors = state.doctors
    .filter((d) =>
      (d.name + d.email + d.specialty).toLowerCase().includes(q.toLowerCase()),
    )
    .sort(
      (a, b) => Number(b.status === "Pending") - Number(a.status === "Pending"),
    );
  const action = (d, status) =>
    open({
      kind: "admin",
      title: "Change doctor access",
      message:
        d.name +
        " will be marked " +
        status.toLowerCase() +
        ". Visit history will be retained.",
      status,
      id: d.id,
    });
  return (
    <>
      <Heading
        title="Doctor approvals"
        subtitle="Review each clinician’s details before granting access."
      />
      <div className="toolbar">
        <Filter placeholder="Search doctors" value={q} set={set} />
      </div>
      <div className="stack">
        {doctors.map((d) => (
          <section key={d.id} className="card pad between wrap">
            <div>
              <span className={"badge " + d.status}>{d.status}</span>
              <h2>
                {d.name} · {d.specialty}
              </h2>
              <p>
                {d.qualifications} · {d.address}
              </p>
              <small>
                {d.email} · {d.phone}
              </small>
            </div>
            <div className="row wrap">
              {d.status !== "Approved" && (
                <button onClick={() => action(d, "Approved")}>Approve</button>
              )}
              {d.status === "Pending" && (
                <button
                  className="outline"
                  onClick={() => action(d, "Rejected")}
                >
                  Reject
                </button>
              )}
              <button className="danger" onClick={() => action(d, "Removed")}>
                Remove
              </button>
            </div>
          </section>
        ))}
        {!doctors.length && <Empty>No registrations found</Empty>}
      </div>
    </>
  );
}
export function Records({ state, role, page, open, call, setError }) {
  const [q, set] = useState("");
  const [filter, choose] = useState("");
  const rx = page === "prescriptions",
    doc = role === "doctor";
  const list = state[page].filter(
    (r) =>
      [
        person(state, doc ? r.patient : r.doctor).name,
        r.name,
        r.diagnosis,
        r.notes,
        r.meds?.map((m) => m.name).join(" "),
      ]
        .join(" ")
        .toLowerCase()
        .includes(q.toLowerCase()) &&
      (!filter || (rx ? clinicDate(r.created) >= filter : r.type === filter)),
  );
  async function download(r) {
    try {
      const { file, name } = await call({ action: "download", id: r.id });
      const a = document.createElement("a");
      a.download = name;
      a.href = file;
      document.body.append(a);
      a.click();
      a.remove();
    } catch (e) {
      setError(e.message);
    }
  }
  return (
    <>
      <Heading
        title={rx ? "Prescriptions" : "Reports"}
        subtitle={
          rx
            ? "Diagnoses, medications and instructions from your consultations."
            : "Visit documents and reports shared with your care team."
        }
      >
        {(!rx || doc) && (
          <button onClick={() => open({ kind: rx ? "rx" : "upload" })}>
            <Plus />
            {rx ? "New prescription" : "Upload report"}
          </button>
        )}
      </Heading>
      <div className="toolbar">
        <Filter
          value={q}
          set={set}
          placeholder={rx ? "Search prescriptions" : "Search reports"}
        />
        {rx ? (
          <label className="row">
            From
            <input
              aria-label="From date"
              type="date"
              value={filter}
              onChange={(e) => choose(e.target.value)}
            />
          </label>
        ) : (
          <select
            aria-label="Report type"
            value={filter}
            onChange={(e) => choose(e.target.value)}
          >
            <option value="">All report types</option>
            {types.map((x) => (
              <option key={x}>{x}</option>
            ))}
          </select>
        )}
      </div>
      <div className="grid">
        {list.map((r) => (
          <section key={r.id} className="card pad stack">
            <div className="between">
              <span className="badge">
                {rx ? <Pill /> : <FileText />}
                {rx ? "Prescription" : r.type}
              </span>
              <small>{dateLabel(rx ? clinicDate(r.created) : r.date)}</small>
            </div>
            <div>
              <h2>{rx ? r.diagnosis : r.name}</h2>
              <p>
                {doc
                  ? person(state, r.patient).name
                  : rx
                    ? person(state, r.doctor).name
                    : "Shared with " +
                      r.doctors.map((id) => person(state, id).name).join(", ")}
              </p>
            </div>
            <small>{rx ? r.meds.map((m) => m.name).join(", ") : r.notes}</small>
            {rx ? (
              <button
                className="outline"
                onClick={() => open({ kind: "viewRx", rx: r })}
              >
                View prescription
              </button>
            ) : (
              <button className="outline" onClick={() => download(r)}>
                <Download />
                Download
              </button>
            )}
          </section>
        ))}
      </div>
      {!list.length && <Empty>No matching {page}</Empty>}
    </>
  );
}
export function RecordDialog(ctx) {
  const {
    modal,
    open,
    state: s,
    role,
    demo,
    submit,
    busy,
    error,
    setError,
  } = ctx;
  const [keys, set] = useState([0]),
    [reading, read] = useState(false);
  const doc = role === "doctor",
    upload = modal.kind === "upload";
  const close = () => open(null);
  const visits = s.visits.filter((v) =>
    ["Confirmed", "Completed"].includes(v.status),
  );
  const people = (doc ? s.patients : s.doctors).filter(
    (p) => associated(s, p.id) && (doc || p.status === "Approved"),
  );
  if (modal.kind === "viewRx") {
    const r = modal.rx;
    return (
      <Dialog title="Prescription" close={close}>
        <div className="stack print">
          <h2>CareBridge {demo && "· Demo only"}</h2>
          <p>
            {person(s, r.doctor).name} · {dateLabel(clinicDate(r.created))}
          </p>
          <div>
            <small>Patient</small>
            <h3>{person(s, r.patient).name}</h3>
          </div>
          <div>
            <small>Diagnosis</small>
            <h3>{r.diagnosis}</h3>
          </div>
          {r.meds.map((m, i) => (
            <div key={i} className="info">
              <b>
                {m.name} · {m.dosage}
              </b>
              <p>
                {m.frequency} · {m.duration}
              </p>
              <p>{m.instructions}</p>
            </div>
          ))}
          <p>{r.notes}</p>
          <button onClick={() => window.print()}>
            <Printer />
            Print / Save PDF
          </button>
        </div>
      </Dialog>
    );
  }
  async function send(e) {
    const input = data(e);
    if (!upload) {
      const meds = keys.map((i) =>
        Object.fromEntries(
          ["name", "dosage", "frequency", "duration", "instructions"].map(
            (key) => [key, input[key + i]],
          ),
        ),
      );
      await submit(
        {
          action: "prescribe",
          id: input.visit,
          diagnosis: input.diagnosis,
          notes: input.notes,
          meds,
        },
        "Prescription issued",
        () => ctx.go("prescriptions"),
      );
      return;
    }
    const recipients = new FormData(e.currentTarget).getAll("doctors");
    const f = input.file;
    if (!f.size || f.size > 2500000)
      return setError("Choose a file up to 2.5 MB.");
    if (!doc && !recipients.length)
      return setError("Choose at least one doctor.");
    read(true);
    try {
      const file = await new Promise((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => resolve(reader.result);
        reader.onerror = () => reject(new Error("Cannot read file."));
        reader.readAsDataURL(f);
      });
      await submit(
        { ...input, action: "upload", file, doctors: recipients, name: f.name },
        "Report shared",
        () => ctx.go("reports"),
      );
    } catch (e) {
      setError(e.message);
    } finally {
      read(false);
    }
  }
  return (
    <Dialog title={upload ? "Upload report" : "New prescription"} close={close}>
      {!visits.length || (upload && !people.length) ? (
        <Empty>
          You need a confirmed or completed appointment with an active care team
          first.
        </Empty>
      ) : (
        <form onSubmit={send}>
          {upload ? (
            <>
              {demo && (
                <p className="info">
                  Demo only. Use a sample file without personal information. It
                  stays in this browser.
                </p>
              )}
              {doc ? (
                <label>
                  Patient
                  <select name="patient" required>
                    {people.map((p) => (
                      <option value={p.id} key={p.id}>
                        {p.name}
                      </option>
                    ))}
                  </select>
                </label>
              ) : (
                <fieldset>
                  <legend>Share with</legend>
                  {people.map((d) => (
                    <label className="row" key={d.id}>
                      <input type="checkbox" name="doctors" value={d.id} />
                      {d.name}
                    </label>
                  ))}
                </fieldset>
              )}
              <div className="fields">
                <label>
                  Report type
                  <select name="type">
                    {types.map((t) => (
                      <option key={t}>{t}</option>
                    ))}
                  </select>
                </label>
                <Input
                  label="Report date"
                  type="date"
                  name="date"
                  value={today()}
                  max={today()}
                />
              </div>
              <Input
                label="File (PDF, PNG or JPEG · max 2.5 MB)"
                name="file"
                type="file"
                accept="application/pdf,image/png,image/jpeg"
              />
            </>
          ) : (
            <>
              <label>
                Appointment
                <select name="visit" defaultValue={modal.v?.id || ""} required>
                  <option value="" disabled>
                    Select patient and visit
                  </option>
                  {visits.map((v) => (
                    <option key={v.id} value={v.id}>
                      {person(s, v.patient).name} · {dateLabel(v.date)} ·{" "}
                      {timeLabel(v.time)}
                    </option>
                  ))}
                </select>
              </label>
              <Input name="diagnosis" label="Diagnosis" maxLength={400} />
              {keys.map((i, n) => (
                <fieldset key={i}>
                  <legend>Medication {n + 1}</legend>
                  <div className="fields">
                    <Input label="Medication name" name={"name" + i} />
                    <Input label="Dosage" name={"dosage" + i} />
                    <Input label="Frequency" name={"frequency" + i} />
                    <Input label="Duration" name={"duration" + i} />
                  </div>
                  <Input
                    label="Instructions (optional)"
                    name={"instructions" + i}
                    optional
                    maxLength={300}
                  />
                  {keys.length > 1 && (
                    <button
                      type="button"
                      className="danger"
                      onClick={() => set(keys.filter((k) => k !== i))}
                    >
                      <Trash2 />
                      Remove
                    </button>
                  )}
                </fieldset>
              ))}
              {keys.length < 20 && (
                <button
                  type="button"
                  className="outline"
                  onClick={() => set([...keys, keys.at(-1) + 1])}
                >
                  <Plus />
                  Add medication
                </button>
              )}
            </>
          )}
          <label>
            Notes (optional)
            <textarea name="notes" maxLength={upload ? 500 : 2000} />
          </label>
          <Actions
            busy={busy || reading}
            error={error}
            label={upload ? "Share report" : "Issue prescription"}
          />
        </form>
      )}
    </Dialog>
  );
}
export function Chat({
  state: s,
  chatId,
  setChatId,
  page,
  call,
  submit,
  busy,
  demo,
}) {
  const guide = page === "chatbot";
  const [talk, add] = useState([]),
    [draft, edit] = useState(""),
    [waiting, wait] = useState(false);
  const bottom = useRef();
  const visits = s.visits.filter((v) =>
    ["Confirmed", "Completed"].includes(v.status),
  );
  const id = visits.find((v) => v.id === chatId)?.id || visits[0]?.id;
  const messages = guide
    ? talk
    : s.messages.filter((m) => m.visit === id).reverse();
  useEffect(() => {
    if (bottom.current) bottom.current.scrollTop = bottom.current.scrollHeight;
  }, [messages.length, id]);
  async function send(text) {
    if (!text.trim() || waiting || busy) return;
    if (!guide) {
      await submit({ action: "message", id, text }, "Message sent", () =>
        edit(""),
      );
      return;
    }
    wait(true);
    edit("");
    add((t) => [...t, { sender: s.me.id, text }]);
    try {
      const r = await call({ action: "help", text });
      add((t) => [...t, { text: r.answer }]);
    } catch (e) {
      add((t) => [...t, { text: e.message }]);
    } finally {
      wait(false);
    }
  }
  return (
    <>
      <Heading
        title={guide ? "Care assistant" : "Messages"}
        subtitle={
          guide
            ? "Get help navigating your care. Please keep personal and medical information out of chat."
            : "Private conversations for confirmed and completed visits."
        }
      />
      {!guide && !visits.length ? (
        <Empty>No conversations available</Empty>
      ) : (
        <section className="card pad stack">
          {!guide && (
            <label>
              Conversation
              <select
                value={id}
                onChange={(e) => {
                  edit("");
                  setChatId(e.target.value);
                }}
              >
                {visits.map((v) => (
                  <option value={v.id} key={v.id}>
                    {other(s, v).name} · {dateLabel(v.date)} ·{" "}
                    {timeLabel(v.time)}
                  </option>
                ))}
              </select>
            </label>
          )}
          {guide && (
            <div className="row wrap">
              {[
                "Book a visit",
                "Cancel an appointment",
                "Share a report",
                "Find prescriptions",
              ].map((x) => (
                <button
                  className="outline small"
                  key={x}
                  onClick={() => send(x)}
                >
                  {x}
                </button>
              ))}
            </div>
          )}
          <div ref={bottom} className="conversation" aria-live="polite">
            {!messages.length && (
              <Empty>
                {guide
                  ? "Choose a topic or ask about the portal."
                  : "Start the conversation."}
              </Empty>
            )}
            {messages.map((m, i) => (
              <div
                className={m.sender === s.me.id ? "mine bubble" : "bubble"}
                key={m.id || i}
              >
                {m.text}
                {m.created && (
                  <small>
                    {new Date(m.created).toLocaleString("en-IN", {
                      timeZone: "Asia/Kolkata",
                    }) + " IST"}
                  </small>
                )}
              </div>
            ))}
            {waiting && <small>Thinking…</small>}
          </div>
          <form
            className="row"
            onSubmit={(e) => {
              e.preventDefault();
              send(draft);
            }}
          >
            <input
              aria-label="Message"
              value={draft}
              maxLength={guide ? 500 : 1200}
              required
              onChange={(e) => edit(e.target.value)}
              placeholder="Type a message…"
            />
            <button disabled={waiting || busy}>
              <Send />
              Send
            </button>
          </form>
          {guide && (
            <small>
              {demo
                ? "This demo uses a local help guide."
                : "A configured clinic assistant may send your question to an AI provider."}{" "}
              For portal support only.
            </small>
          )}
        </section>
      )}
    </>
  );
}
