"use client";
import { useEffect, useState, useCallback, useRef } from "react";
import {
  LayoutDashboard,
  CalendarDays,
  Stethoscope,
  Pill,
  Files,
  MessagesSquare,
  UserRound,
  LogOut,
  Menu,
  X,
  RotateCcw,
  Clock3,
  Bot,
  RefreshCw,
  CheckCircle,
  AlertCircle,
  ShieldCheck,
  HeartPulse,
  ChevronDown,
} from "lucide-react";
import { Auth, Avatar, Dialog, RoleTabs } from "./common";
import { Dashboard, Appointments, Doctors, VisitDialog } from "./Visits";
import {
  Profile,
  Availability,
  Records,
  RecordDialog,
  Chat,
  Admin,
} from "./Records";

const pages = {
  dashboard: ["Overview", LayoutDashboard],
  appointments: ["Appointments", CalendarDays],
  doctors: ["Find a doctor", Stethoscope],
  hours: ["Availability", Clock3],
  prescriptions: ["Prescriptions", Pill],
  reports: ["Reports", Files],
  messages: ["Messages", MessagesSquare],
  chatbot: ["Care assistant", Bot],
  profile: ["My profile", UserRound],
  review: ["Doctor approvals", ShieldCheck],
};
const menu = {
  doctor: [
    "dashboard",
    "appointments",
    "hours",
    "prescriptions",
    "reports",
    "messages",
    "profile",
  ],
  patient: [
    "dashboard",
    "doctors",
    "appointments",
    "prescriptions",
    "reports",
    "messages",
    "chatbot",
    "profile",
  ],
  admin: ["review"],
};
async function api(role, b) {
  const r = await fetch("/api/portal", {
    method: b ? "POST" : "GET",
    headers: { "Content-Type": "application/json", "X-Portal-Role": role },
    body: b ? JSON.stringify(b) : undefined,
    cache: "no-store",
  });
  const result = await r.json();
  if (!r.ok)
    throw Object.assign(new Error(result.error || "Request failed"), {
      status: r.status,
    });
  return result;
}
function resolve(path, primary) {
  const [r, p] = path.replace(/^#?\/?/, "").split("/");
  const role = Object.hasOwn(menu, r) ? r : primary;
  const page = p === "uploadreport" ? "reports" : p;
  return {
    role,
    page:
      menu[role].includes(page) ||
      (["signup", "login"].includes(page) &&
        !(role === "admin" && page === "signup"))
        ? page
        : menu[role][0],
  };
}
export default function Portal({ primary, entry = "", demo }) {
  const [{ role, page }, setRoute] = useState(() =>
    resolve(demo ? location.hash : entry, primary),
  );
  const [state, setState] = useState(null),
    [error, setError] = useState(""),
    [notice, setNotice] = useState(""),
    [modal, setModal] = useState(null),
    [mobile, setMobile] = useState(false),
    [busy, setBusy] = useState(false),
    [chatId, setChatId] = useState("");
  const auth = !demo && ["signup", "login"].includes(page);
  const call = demo?.call || api;
  const sequence = useRef(0);
  function routeTo(nextRole, nextPage, replace = false) {
    const r = resolve(nextRole + "/" + nextPage, primary);
    if (demo && ["login", "signup"].includes(r.page)) r.page = menu[r.role][0];
    if (role !== r.role || auth || ["login", "signup"].includes(r.page)) {
      sequence.current++;
      setState(null);
      setChatId("");
    }
    setModal(null);
    setMobile(false);
    setError("");
    if (!replace && r.role === role && r.page === page) return;
    setRoute(r);
    history[replace ? "replaceState" : "pushState"](
      null,
      "",
      (demo ? "#/" : "/") + r.role + "/" + r.page,
    );
    window.scrollTo(0, 0);
  }
  function go(p) {
    routeTo(role, p);
  }
  const refresh = useCallback(async () => {
    const ticket = ++sequence.current;
    try {
      const data = await call(role);
      if (ticket === sequence.current) {
        setState(data);
        setError("");
      }
    } catch (e) {
      if (ticket !== sequence.current) return;
      if (e.status === 401) {
        setState(null);
        routeTo(role, "login", true);
      } else setError(e.message);
    }
  }, [role, call]);
  useEffect(() => {
    if (!auth) refresh();
    const back = () => {
      const r = resolve(demo ? location.hash : location.pathname, primary);
      setModal(null);
      setMobile(false);
      setError("");
      if (r.role === role && r.page === page) return;
      sequence.current++;
      setChatId("");
      setState(null);
      setRoute(r);
    };
    const timer =
      auth || demo
        ? null
        : setInterval(
            () => {
              if (!document.hidden) refresh();
            },
            page === "messages" ? 5000 : 45000,
          );
    window.addEventListener("popstate", back);
    if (demo) window.addEventListener("storage", refresh);
    return () => {
      clearInterval(timer);
      window.removeEventListener("popstate", back);
      window.removeEventListener("storage", refresh);
    };
  }, [role, page, auth, refresh]);
  useEffect(() => {
    if (notice) {
      const t = setTimeout(() => setNotice(""), 3700);
      return () => clearTimeout(t);
    }
  }, [notice]);
  useEffect(() => {
    const key = (e) => {
      if (e.key === "Escape") setMobile(false);
    };
    window.addEventListener("keydown", key);
    return () => window.removeEventListener("keydown", key);
  }, []);
  async function submit(b, message, after) {
    if (busy) return;
    const startPath = location.href;
    setBusy(true);
    setError("");
    try {
      const result = await call(role, b);
      if (location.href !== startPath) return;
      if (b.action === "logout") {
        routeTo(role, "login", true);
        return;
      }
      if (b.action === "signup") {
        routeTo(role, "login");
        setNotice(
          result.pending
            ? "Registration sent for administrator approval."
            : "Account created. Please sign in.",
        );
        return;
      }
      if (b.action === "login") {
        routeTo(role, menu[role][0], true);
        return;
      }
      await refresh();
      setModal(null);
      setNotice(message);
      after?.();
    } catch (e) {
      if (location.href !== startPath) return;
      if (e.status === 401 && !auth) routeTo(role, "login", true);
      setError(e.message);
    } finally {
      setBusy(false);
    }
  }
  const ctx = {
    role,
    page,
    go,
    state,
    submit,
    busy,
    demo,
    refresh,
    call: (b) => call(role, b),
    error,
    setError,
    modal,
    open: (m) => {
      setError("");
      setModal(m);
    },
    chatId,
    setChatId,
    chat: (v) => {
      setChatId(v.id);
      go("messages");
    },
  };
  const toast = notice ? (
    <div role="status" className="toast">
      <CheckCircle size={19} />
      {notice}
    </div>
  ) : null;
  if (auth)
    return (
      <>
        <Auth key={role + page} {...ctx} routeTo={routeTo} />
        {toast}
      </>
    );
  if (!state || state.me.role !== role)
    return (
      <div className="center">
        <Brand />
        {error ? (
          <>
            <p className="error">{error}</p>
            <button onClick={refresh}>Try again</button>
            <button className="outline" onClick={() => go("login")}>
              Sign in
            </button>
          </>
        ) : (
          <p>Opening your workspace…</p>
        )}
      </div>
    );
  const { me } = state;
  const content =
    {
      dashboard: Dashboard,
      appointments: Appointments,
      doctors: Doctors,
      hours: Availability,
      prescriptions: Records,
      reports: Records,
      messages: Chat,
      chatbot: Chat,
      profile: Profile,
      review: Admin,
    }[page] || Dashboard;
  const Screen = content;
  return (
    <div className="app">
      {mobile && (
        <button
          className="overlay"
          aria-label="Close navigation"
          onClick={() => setMobile(false)}
        />
      )}
      <aside className={mobile ? "open" : ""}>
        <div className="between">
          <Brand />
          <button
            className="icon mobile"
            aria-label="Close menu"
            onClick={() => setMobile(false)}
          >
            <X />
          </button>
        </div>
        <div className="rail-label">{role} portal</div>
        <nav>
          {menu[role].map((p) => {
            const [label, Icon] = pages[p];
            return (
              <button
                key={p}
                aria-current={page === p ? "page" : undefined}
                onClick={() => go(p)}
              >
                <Icon />
                {label}
                {p === "appointments" &&
                  role === "doctor" &&
                  state.visits.some((v) => v.status === "Pending") && (
                    <b className="counter">
                      {
                        state.visits.filter((v) => v.status === "Pending")
                          .length
                      }
                    </b>
                  )}
              </button>
            );
          })}
        </nav>
        <div className="rail-foot">
          {demo ? (
            <button onClick={() => ctx.open({ kind: "reset" })}>
              <RotateCcw /> Reset demo
            </button>
          ) : (
            <button onClick={() => submit({ action: "logout" })}>
              <LogOut /> Sign out
            </button>
          )}
        </div>
      </aside>
      <div className="shell">
        {demo && (
          <div className="banner">
            <ShieldCheck size={16} />
            <b>Demo only</b>
            <span>
              Use fictional data only · Edits stay here · Full app requires
              sign-in, JWT and MongoDB
            </span>
            <span className="compact">Sample data only · Edits stay here</span>
          </div>
        )}
        <header>
          <div className="row">
            <button
              className="icon mobile"
              aria-label="Open menu"
              onClick={() => setMobile(true)}
            >
              <Menu />
            </button>
            <strong className="crumb">{pages[page]?.[0] || "Overview"}</strong>
          </div>
          {demo && (
            <RoleTabs role={role} select={(r) => routeTo(r, menu[r][0])} />
          )}
          <div className="row">
            <button
              className="icon"
              title="Refresh records"
              aria-label="Refresh records"
              onClick={async () => {
                await refresh();
                setNotice("Refresh finished");
              }}
            >
              <RefreshCw />
            </button>
            <button
              className="identity"
              disabled={role === "admin"}
              onClick={() => go("profile")}
            >
              <Avatar name={me.name} />
              <span>
                {me.name}
                <small>{me.specialty || role}</small>
              </span>
              {role !== "admin" && <ChevronDown size={16} />}
            </button>
          </div>
        </header>
        <main>
          {error && !modal && (
            <p role="alert" className="error">
              <AlertCircle />
              {error}
            </p>
          )}
          <Screen key={me.id + page} {...ctx} />
        </main>
      </div>
      {modal &&
        (modal.kind === "reset" ? (
          <Dialog title="Reset this demo?" close={() => ctx.open(null)}>
            <p>
              All edits, messages and uploaded files in this browser will be
              cleared.
            </p>
            <button
              onClick={() => {
                demo.reset();
                location.reload();
              }}
            >
              Reset all sample data
            </button>
          </Dialog>
        ) : ["rx", "upload", "viewRx"].includes(modal.kind) ? (
          <RecordDialog {...ctx} />
        ) : (
          <VisitDialog key={modal.kind} {...ctx} />
        ))}
      {toast}
    </div>
  );
}
export function Brand() {
  return (
    <div className="brand">
      <i>
        <HeartPulse strokeWidth={2.2} size={25} />
      </i>
      CareBridge
    </div>
  );
}
