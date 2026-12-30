import { useState } from "react";
import {
  CalendarDays,
  UsersRound,
  Pill,
  Clock3,
  ChevronLeft,
  ChevronRight,
  Plus,
  CalendarCheck2,
  Files,
  Video,
  MessageCircle,
  MapPin,
  Check,
} from "lucide-react";
import {
  Avatar,
  Heading,
  Filter,
  other,
  Empty,
  Dialog,
  Actions,
  data,
} from "./common";
import {
  today,
  dateLabel,
  timeLabel,
  offset,
  openSlots,
  active,
  safeLink,
  now,
} from "../domain.mjs";

const sortDate = (a, b) => (a.date + a.time).localeCompare(b.date + b.time);
const titleDay = (d) =>
  dateLabel(d, { weekday: "long", day: "numeric", month: "long" });
function Calendar({ selected, pick, visits }) {
  const first = selected.slice(0, 7) + "-01";
  const start = offset(-new Date(first).getUTCDay(), first);
  const end = offset(-1, offset(32, first).slice(0, 7) + "-01");
  const count =
    Math.round((Date.parse(end) - Date.parse(start)) / 86400000) + 1;
  return (
    <section className="card calendar">
      <div className="between">
        <h2>{dateLabel(first, { month: "long", year: "numeric" })}</h2>
        <div className="row">
          <button
            className="icon"
            aria-label="Previous month"
            onClick={() => pick(offset(-1, first))}
          >
            <ChevronLeft />
          </button>
          <button
            className="icon"
            aria-label="Next month"
            onClick={() => pick(offset(1, end))}
          >
            <ChevronRight />
          </button>
        </div>
      </div>
      <div className="dates">
        {"SMTWTFS".split("").map((d, i) => (
          <b key={i}>{d}</b>
        ))}
        {Array.from({ length: Math.ceil(count / 7) * 7 }, (_, i) => {
          const d = offset(i, start);
          return (
            <button
              key={d}
              className={
                (d < first || d > end ? "out " : "") +
                (visits.some((v) => v.date === d && active(v)) ? "marked" : "")
              }
              aria-label={dateLabel(d)}
              aria-pressed={selected === d}
              onClick={() => pick(d)}
            >
              {+d.slice(8)}
            </button>
          );
        })}
      </div>
      <button className="link" onClick={() => pick(today())}>
        Go to today
      </button>
    </section>
  );
}
function VisitRow({ v, ctx, short = false }) {
  const { state, open, role } = ctx;
  const p = other(state, v);
  return (
    <div className="visit">
      <div className="visit-time">
        <b>{timeLabel(v.time)}</b>
        {!short && <small>{dateLabel(v.date)}</small>}
      </div>
      <button className="person" onClick={() => open({ kind: "details", v })}>
        <Avatar name={p.name} />
        <span>
          {p.name}
          <small>{v.reason}</small>
        </span>
      </button>
      <span className={"badge " + v.status}>{v.status}</span>
      <button
        className="outline small"
        onClick={() => open({ kind: "details", v })}
      >
        {role === "doctor" && v.status === "Pending" ? "Review" : "View"}
      </button>
    </div>
  );
}
export function Dashboard(ctx) {
  const { state: s, role, go, open } = ctx;
  const [date, pick] = useState(today());
  const doc = role === "doctor";
  const pending = s.visits.filter((v) => v.status === "Pending").sort(sortDate);
  const onDay = s.visits
    .filter((v) => v.date === date && v.status !== "Cancelled")
    .sort(sortDate);
  const upcoming = s.visits
    .filter((v) => v.status === "Confirmed" && v.date + "T" + v.time > now())
    .sort(sortDate);
  const stats = [
    doc
      ? [
          "Today’s visits",
          s.visits.filter((v) => v.date === today() && v.status !== "Cancelled")
            .length,
          CalendarDays,
        ]
      : ["Upcoming visits", upcoming.length, CalendarCheck2],
    ["Pending requests", pending.length, Clock3],
    doc
      ? ["Total patients", s.patients.length, UsersRound]
      : ["Reports", s.reports.length, Files],
    ["Prescriptions", s.prescriptions.length, Pill],
  ];
  return (
    <>
      <Heading
        title={"Welcome, " + (doc ? s.me.name : s.me.name.split(" ")[0])}
        subtitle={
          dateLabel(today(), {
            weekday: "long",
            month: "long",
            day: "numeric",
            year: "numeric",
          }) + " · India Standard Time"
        }
      >
        <button onClick={() => (doc ? go("appointments") : go("doctors"))}>
          {doc ? <CalendarDays /> : <Plus />}
          {doc ? "Manage visits" : "Book appointment"}
        </button>
      </Heading>
      {doc && ctx.demo && (
        <label className="row demo-doctor">
          Demo doctor
          <select
            value={s.me.id}
            onChange={(e) => {
              ctx.demo.selectDoctor(e.target.value);
              ctx.setChatId("");
              ctx.refresh();
            }}
          >
            {s.doctors
              .filter((d) => d.status === "Approved")
              .map((d) => (
                <option value={d.id} key={d.id}>
                  {d.name}
                </option>
              ))}
          </select>
        </label>
      )}
      <div className="stats">
        {stats.map(([label, n, Icon], i) => (
          <section key={label} className={"card stat color" + i}>
            <i>
              <Icon />
            </i>
            <div>
              <small>{label}</small>
              <strong>{n}</strong>
            </div>
          </section>
        ))}
      </div>
      <div className="dash">
        <div className="stack">
          <section className="card">
            <div className="between card-title">
              <div>
                <h2>
                  {date === today() ? "Today’s schedule" : titleDay(date)}
                </h2>
                <small>
                  {onDay.length}{" "}
                  {onDay.length === 1 ? "appointment" : "appointments"}
                </small>
              </div>
              <button className="link" onClick={() => go("appointments")}>
                View all
              </button>
            </div>
            {onDay.length ? (
              onDay.map((v) => <VisitRow key={v.id} ctx={ctx} short v={v} />)
            ) : (
              <Empty>No visits on this day</Empty>
            )}
          </section>
          <section className="card">
            <div className="between card-title">
              <h2>{doc ? "Appointment requests" : "Upcoming visits"}</h2>
              <CalendarCheck2 />
            </div>
            {(doc ? pending : upcoming).length ? (
              (doc ? pending : upcoming)
                .slice(0, 4)
                .map((v) => <VisitRow key={v.id} ctx={ctx} v={v} />)
            ) : (
              <Empty>
                {doc ? "No requests awaiting review" : "No upcoming visits"}
              </Empty>
            )}
          </section>
        </div>
        <div className="stack">
          <Calendar visits={s.visits} selected={date} pick={pick} />
          <section className="quick card">
            <h2>Quick actions</h2>
            {(doc
              ? [
                  [Pill, "New prescription", () => open({ kind: "rx" })],
                  [Clock3, "Edit availability", () => go("hours")],
                ]
              : [
                  [Files, "Upload report", () => open({ kind: "upload" })],
                  [MessageCircle, "Ask care assistant", () => go("chatbot")],
                ]
            ).map(([I, label, fn]) => (
              <button key={label} onClick={fn}>
                <I />
                {label}
                <ChevronRight />
              </button>
            ))}
          </section>
        </div>
      </div>
    </>
  );
}
export function Appointments(ctx) {
  const { state, role, go } = ctx;
  const [filter, set] = useState("All"),
    [q, search] = useState("");
  const filtered = state.visits
    .filter(
      (v) =>
        (filter === "All" || filter === v.status) &&
        [other(state, v).name, v.reason, v.date]
          .join(" ")
          .toLowerCase()
          .includes(q.trim().toLowerCase()),
    )
    .sort(
      (a, b) =>
        Number(active(b)) - Number(active(a)) ||
        (active(a) ? sortDate(a, b) : sortDate(b, a)),
    );
  return (
    <>
      <Heading
        title="Appointments"
        subtitle="Review visit details, messages and meeting links. All times are IST."
      >
        {role === "patient" && (
          <button onClick={() => go("doctors")}>
            <Plus />
            Book appointment
          </button>
        )}
      </Heading>
      <div className="toolbar">
        <div className="tabs">
          {["All", "Pending", "Confirmed", "Completed", "Cancelled"].map(
            (label) => (
              <button
                key={label}
                aria-pressed={filter === label}
                onClick={() => set(label)}
              >
                {label}
              </button>
            ),
          )}
        </div>
        <Filter value={q} set={search} placeholder="Search visits" />
      </div>
      <section className="card">
        {filtered.length ? (
          filtered.map((v) => <VisitRow key={v.id} v={v} ctx={ctx} />)
        ) : (
          <Empty>No matching visits</Empty>
        )}
      </section>
    </>
  );
}
export function Doctors({ state, open }) {
  const [q, search] = useState(""),
    [spec, set] = useState("");
  const doctors = state.doctors.filter((d) => d.status === "Approved");
  const filtered = doctors.filter(
    (d) =>
      (!spec || d.specialty === spec) &&
      [d.name, d.specialty, d.address]
        .join(" ")
        .toLowerCase()
        .includes(q.trim().toLowerCase()),
  );
  return (
    <>
      <Heading
        title="Find a doctor"
        subtitle="Choose a specialist and request a 30-minute visit."
      />
      <div className="toolbar">
        <Filter
          value={q}
          set={search}
          placeholder="Search by name or specialty"
        />
        <select
          aria-label="Specialty"
          value={spec}
          onChange={(e) => set(e.target.value)}
        >
          <option value="">All specialties</option>
          {[...new Set(doctors.map((d) => d.specialty))].map((x) => (
            <option key={x}>{x}</option>
          ))}
        </select>
      </div>
      <div className="grid">
        {filtered.map((d) => (
          <section key={d.id} className="card pad doc">
            <div className="row">
              <Avatar name={d.name} />
              <div>
                <h2>{d.name}</h2>
                <small>{d.specialty}</small>
              </div>
            </div>
            <strong>{d.qualifications}</strong>
            <p>{d.bio}</p>
            <p className="row">
              <MapPin />
              {d.address}
            </p>
            <button onClick={() => open({ kind: "book", d })}>
              <CalendarDays />
              Book visit
            </button>
          </section>
        ))}
      </div>
      {!filtered.length && <Empty>No doctors match this search</Empty>}
    </>
  );
}
export function VisitDialog(ctx) {
  const { modal, open, submit, state: s, role, busy, error, demo, chat } = ctx;
  const { kind, v } = modal,
    doc = role === "doctor",
    close = () => open(null);
  const d =
    s.doctors.find((item) => item.id === modal.d?.id) || modal.d || s.me;
  const [date, pick] = useState(
    () =>
      v?.date ||
      Array.from({ length: 181 }, (_, i) => offset(i)).find(
        (x) => openSlots(s, d, x).length,
      ) ||
      today(),
  );
  const [time, setTime] = useState(v?.time || "");
  const available = openSlots(s, d, date, v?.id);
  if (kind === "admin")
    return (
      <Dialog title={modal.title} close={close}>
        <form
          onSubmit={(e) => {
            e.preventDefault();
            submit(
              { action: "review", id: modal.id, status: modal.status },
              "Account updated",
            );
          }}
        >
          <p>{modal.message}</p>
          <Actions busy={busy} error={error} label="Confirm change" />
        </form>
      </Dialog>
    );
  if (kind === "cancel")
    return (
      <Dialog title="Cancel appointment?" close={close}>
        <form
          onSubmit={(e) => {
            e.preventDefault();
            submit({ action: "cancel", id: v.id }, "Visit cancelled");
          }}
        >
          <p>
            This releases the slot on {dateLabel(v.date)} at {timeLabel(v.time)}
            .
          </p>
          <Actions busy={busy} error={error} label="Yes, cancel visit" />
        </form>
      </Dialog>
    );
  if (kind === "complete")
    return (
      <Dialog title="Complete visit" close={close}>
        <form
          onSubmit={(e) =>
            submit(
              { action: "complete", id: v.id, ...data(e) },
              "Visit completed",
            )
          }
        >
          <label>
            Consultation notes shared with patient
            <textarea name="notes" maxLength={2000} />
          </label>
          <Actions busy={busy} error={error} label="Save and complete" />
        </form>
      </Dialog>
    );
  if (kind === "call")
    return (
      <Dialog title="Demo consultation" close={close}>
        <div className="empty">
          <Video size={42} />
          <p>
            In the connected app, this opens your doctor’s secure meeting link.
            Demo calls are simulated. No camera or microphone is used.
          </p>
          <button onClick={() => chat(v)}>Open visit messages</button>
        </div>
      </Dialog>
    );
  if (kind === "details") {
    const p = other(s, v),
      allowed = ["Confirmed", "Completed"].includes(v.status);
    return (
      <Dialog title="Appointment details" close={close}>
        <div className="stack">
          <div className="row">
            <Avatar name={p.name} />
            <div>
              <h2>{p.name}</h2>
              <small>{doc ? [p.gender, p.dob].join(" · ") : p.specialty}</small>
            </div>
            <span className={"badge " + v.status}>{v.status}</span>
          </div>
          <div className="info">
            <b>
              {titleDay(v.date)} · {timeLabel(v.time)} IST
            </b>
            <p>{v.reason}</p>
            {v.notes && <p>Consultation notes · {v.notes}</p>}
          </div>
          {doc && (
            <div>
              <h3>Consultation history</h3>
              {s.visits
                .filter(
                  (a) =>
                    a.patient === p.id &&
                    a.status === "Completed" &&
                    a.id !== v.id,
                )
                .map((a) => (
                  <p key={a.id}>
                    {dateLabel(a.date)} · {a.reason} {a.notes}
                  </p>
                ))}
              <small>
                Prescriptions ·{" "}
                {s.prescriptions.filter((a) => a.patient === p.id).length} /
                Reports · {s.reports.filter((a) => a.patient === p.id).length}
              </small>
            </div>
          )}
          <div className="row wrap">
            {v.status === "Pending" && doc && (
              <button onClick={() => open({ kind: "confirm", v })}>
                <Check />
                Approve request
              </button>
            )}
            {v.status === "Confirmed" &&
              v.link &&
              (demo ? (
                <button onClick={() => open({ kind: "call", v })}>
                  <Video />
                  Join call
                </button>
              ) : (
                <a
                  className="btn"
                  target="_blank"
                  rel="noopener noreferrer"
                  href={safeLink(v.link)}
                >
                  <Video />
                  Join call
                </a>
              ))}
            {allowed && (
              <button className="outline" onClick={() => chat(v)}>
                Messages
              </button>
            )}
            {allowed && doc && (
              <button
                className="outline"
                onClick={() => open({ kind: "rx", v })}
              >
                Prescribe
              </button>
            )}
            {doc && v.status === "Confirmed" && (
              <>
                <button
                  className="outline"
                  onClick={() => open({ kind: "reschedule", v })}
                >
                  Reschedule / edit link
                </button>
                <button
                  className="outline"
                  onClick={() => open({ kind: "complete", v })}
                >
                  Complete visit
                </button>
              </>
            )}
            {active(v) && (
              <button
                className="danger"
                onClick={() => open({ kind: "cancel", v })}
              >
                {doc && v.status === "Pending"
                  ? "Decline request"
                  : "Cancel visit"}
              </button>
            )}
          </div>
        </div>
      </Dialog>
    );
  }
  const book = kind === "book";
  return (
    <Dialog
      title={
        book
          ? "Request appointment"
          : kind === "confirm"
            ? "Confirm appointment"
            : "Reschedule visit"
      }
      close={close}
    >
      <form
        onSubmit={(e) =>
          submit(
            {
              ...data(e),
              action: kind,
              id: v?.id,
              doctor: d.id,
              date,
              time,
              ...(demo && !book ? { link: "https://example.com/demo" } : {}),
            },
            book ? "Request sent" : "Appointment confirmed",
            () => ctx.go("appointments"),
          )
        }
      >
        <p>{book ? d.name : other(s, v).name} · 30 minutes · IST</p>
        <label>
          Visit date
          <input
            type="date"
            value={date}
            required
            min={today()}
            max={offset(180)}
            onChange={(e) => {
              pick(e.target.value);
              setTime("");
            }}
          />
        </label>
        <div className="slots">
          {available.map((t) => (
            <button
              type="button"
              aria-pressed={t === time}
              key={t}
              onClick={() => setTime(t)}
            >
              {timeLabel(t)}
            </button>
          ))}
        </div>
        {!available.length && (
          <p>No open slots on this date. Please choose another day.</p>
        )}
        {book ? (
          <label>
            Reason for visit
            <textarea name="reason" maxLength={500} required />
          </label>
        ) : demo ? (
          <p>Demo meeting link will be added automatically.</p>
        ) : (
          <label>
            Video meeting link (optional)
            <input
              name="link"
              type="url"
              placeholder="https://meet.google.com/…"
              defaultValue={v?.link}
              maxLength={500}
            />
          </label>
        )}
        <Actions
          busy={busy || !available.includes(time)}
          error={error}
          label={book ? "Send request" : "Save appointment"}
        />
      </form>
    </Dialog>
  );
}
