import { useEffect, useRef, useState } from "react";
import { bloodGroups, today } from "../domain.mjs";
import { X, Eye, EyeOff, HeartPulse, Search, FolderOpen } from "lucide-react";
export function Avatar({ name = "" }) {
  const parts = name
    .replace(/^Dr\.? /, "")
    .trim()
    .split(" ");
  return (
    <i aria-hidden className={"avatar tone" + (name.charCodeAt(4) % 5 || 0)}>
      {(parts[0][0] || "") + (parts.length > 1 ? parts.at(-1)[0] : "")}
    </i>
  );
}
export function RoleTabs({ role, select }) {
  return (
    <div className="tabs" aria-label="Portal switcher">
      {["doctor", "patient", "admin"].map((r) => (
        <button key={r} aria-pressed={r === role} onClick={() => select(r)}>
          {r[0].toUpperCase() + r.slice(1)}
        </button>
      ))}
    </div>
  );
}
export function Dialog({ title, close, children }) {
  const ref = useRef();
  useEffect(() => {
    const el = ref.current;
    el.showModal();
    return () => el.close();
  }, []);
  return (
    <dialog
      ref={ref}
      aria-label={title}
      onCancel={close}
      onClick={(e) => {
        if (e.target === ref.current) close();
      }}
    >
      <div className="dialog-inner">
        <div className="between dialog-head">
          <h2>{title}</h2>
          <button className="icon" aria-label="Close" onClick={close}>
            <X />
          </button>
        </div>
        {children}
      </div>
    </dialog>
  );
}
export function Input({
  label,
  name,
  value,
  optional,
  type = "text",
  ...props
}) {
  return (
    <label>
      {label}
      <input
        name={name}
        defaultValue={value}
        type={type}
        required={!optional}
        maxLength={120}
        {...props}
      />
    </label>
  );
}
export function PersonFields({ role, me = {} }) {
  return (
    <>
      <Input
        label="Full name"
        name="name"
        value={me.name}
        maxLength={80}
        placeholder={role === "doctor" ? "Dr. Full name" : "Full name"}
      />
      <Input
        label="Phone"
        name="phone"
        type="tel"
        value={me.phone}
        maxLength={22}
      />
      {role === "doctor" ? (
        <>
          <Input
            label="Specialty"
            name="specialty"
            value={me.specialty}
            maxLength={60}
          />
          <Input
            label="Qualifications"
            name="qualifications"
            value={me.qualifications}
          />
          <Input
            label="Office address"
            name="address"
            value={me.address}
            maxLength={200}
          />
          <label>
            Bio (optional)
            <textarea name="bio" maxLength={600} defaultValue={me.bio} />
          </label>
        </>
      ) : (
        <>
          <Input
            label="Date of birth"
            name="dob"
            type="date"
            min="1900-01-01"
            max={today()}
            value={me.dob}
          />
          <label>
            Blood group (optional)
            <select name="bloodGroup" defaultValue={me.bloodGroup || ""}>
              <option value="">Unknown</option>
              {bloodGroups.map((g) => (
                <option key={g}>{g}</option>
              ))}
            </select>
          </label>
          <label>
            Gender
            <select name="gender" defaultValue={me.gender || ""} required>
              <option disabled value="">
                Select gender
              </option>
              {["Female", "Male", "Other", "Prefer not to say"].map((g) => (
                <option key={g}>{g}</option>
              ))}
            </select>
          </label>
        </>
      )}
    </>
  );
}
export function data(e) {
  e.preventDefault();
  return Object.fromEntries(new FormData(e.currentTarget));
}
export function Auth({ role, page, go, routeTo, error, busy, submit }) {
  const signup = page === "signup";
  const [show, set] = useState(false);
  return (
    <div className="auth">
      <div className="auth-box" key={role + page}>
        <div className="brand">
          <i>
            <HeartPulse />
          </i>
          CareBridge
        </div>
        <RoleTabs role={role} select={(r) => routeTo(r, "login")} />
        <h1>{signup ? "Create your account" : "Welcome back"}</h1>
        <p>
          {signup
            ? role === "doctor"
              ? "Your clinic administrator will review your application."
              : "Register to book a visit and access your records."
            : "Sign in to the " + role + " portal."}
        </p>
        <form onSubmit={(e) => submit({ action: page, ...data(e) })}>
          {signup && (
            <div className="fields">
              <PersonFields role={role} />
            </div>
          )}
          <Input
            label="Email"
            name="email"
            type="email"
            autoComplete="email"
            maxLength={254}
          />
          <div className="password">
            <Input
              label="Password"
              name="password"
              type={show ? "text" : "password"}
              minLength={signup ? 8 : 1}
              maxLength={72}
              autoComplete={signup ? "new-password" : "current-password"}
            />
            <button
              className="icon"
              type="button"
              aria-label="Toggle password"
              onClick={() => set(!show)}
            >
              {show ? <EyeOff /> : <Eye />}
            </button>
          </div>
          {error && (
            <p className="error" role="alert">
              {error}
            </p>
          )}
          <button disabled={busy}>
            {busy ? "Please wait…" : signup ? "Create account" : "Sign in"}
          </button>
        </form>
        {role !== "admin" && (
          <button
            className="link"
            onClick={() => go(signup ? "login" : "signup")}
          >
            {signup ? "Already registered? Sign in" : "Create an account"}
          </button>
        )}
      </div>
    </div>
  );
}
export function Heading({ title, subtitle, children }) {
  return (
    <div className="heading between">
      <div>
        <h1>{title}</h1>
        <p>{subtitle}</p>
      </div>
      {children}
    </div>
  );
}
export function Filter({ value, set, placeholder }) {
  return (
    <div className="filter">
      <Search />
      <input
        type="search"
        aria-label={placeholder}
        placeholder={placeholder}
        value={value}
        onChange={(e) => set(e.target.value)}
      />
    </div>
  );
}
export function Empty({ children }) {
  return (
    <div className="empty">
      <FolderOpen size={29} />
      {children}
    </div>
  );
}
export function person(s, id) {
  return (
    [...s.doctors, ...s.patients].find((x) => x.id === id) || {
      name: "Former member",
    }
  );
}
export function other(s, v) {
  return person(s, s.me.role === "doctor" ? v.patient : v.doctor);
}
export function Actions({ error, busy, label }) {
  return (
    <>
      {error && (
        <p className="error" role="alert">
          {error}
        </p>
      )}
      <button type="submit" disabled={busy}>
        {label}
      </button>
    </>
  );
}
