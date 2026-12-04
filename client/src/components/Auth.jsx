import React, { useRef, useState } from "react";
import { UserRound, LockKeyhole, Eye, EyeOff, ArrowRight, LoaderCircle, Phone, MapPin } from "lucide-react";
import brandLogo from "../assets/debtlisto-logo.webp";
import api from "../services/api";
import { errorOf } from "./shared";
import "./AuthGlass.css";

function Auth({ onLogin }) {
  const [register, setRegister] = useState(false);
  const [b, setB] = useState({ username: "", password: "", full_name: "", contact_number: "", address: "" });
  const [err, setErr] = useState("");
  const [notice, setNotice] = useState("");
  const [busy, setBusy] = useState(false);
  const [showPassword, setShowPassword] = useState(false);
  const pending = useRef(false);

  function field(key, label, Icon, placeholder, type = "text", required = true, autoComplete) {
    const password = key === "password";
    return (
      <div className="glass-field" key={key}>
        <label htmlFor={`auth-${key}`}>{label}{!required && <span> (optional)</span>}</label>
        <div className="glass-input">
          <Icon size={18} aria-hidden="true" />
          <input id={`auth-${key}`} name={key} type={password && showPassword ? "text" : type}
            placeholder={placeholder} required={required} value={b[key]} disabled={busy}
            autoComplete={autoComplete} onChange={e => setB(old => ({ ...old, [key]: e.target.value }))} />
          {password && <button className="glass-eye" type="button" disabled={busy}
            aria-label={showPassword ? "Hide password" : "Show password"}
            aria-pressed={showPassword} onClick={() => setShowPassword(v => !v)}>
            {showPassword ? <EyeOff size={19} /> : <Eye size={19} />}
          </button>}
        </div>
      </div>
    );
  }

  async function submit(e) {
    e.preventDefault();
    if (pending.current) return;
    pending.current = true;
    setBusy(true); setErr(""); setNotice("");
    try {
      const r = await api.post("/auth/" + (register ? "register" : "login"), b);
      if (register) {
        setNotice(r.data.message);
        setRegister(false);
        setB(old => ({ ...old, password: "" }));
        setShowPassword(false);
      } else onLogin(r.data.user);
    } catch (e) { setErr(errorOf(e)); }
    finally { pending.current = false; setBusy(false); }
  }

  function switchMode() {
    if (pending.current) return;
    setRegister(v => !v); setErr(""); setNotice(""); setShowPassword(false);
    setB(old => ({ ...old, password: "" }));
  }

  return (
    <main className={`debt-auth-glass${register ? " is-register" : ""}`}>
      <section className="glass-card" aria-labelledby="glass-title">
        <header className="glass-brand">
          <img src={brandLogo} alt="DebtListo - Debt & Installment Management System" />
        </header>
        <div className="glass-copy">
          <div className="glass-kicker">{register ? "Customer registration" : "Account access"}</div>
          <h1 id="glass-title">{register ? "Create your account" : "Welcome back"}</h1>
          <p>{register ? "Your account will be activated by an administrator." : "Sign in to manage your account."}</p>
        </div>
        {err && <div role="alert" className="glass-message glass-error">{err}</div>}
        {notice && <div role="status" className="glass-message">{notice}</div>}
        <form onSubmit={submit} aria-busy={busy}>
          {register && <>
            {field("full_name", "Full name", UserRound, "Enter your full name", "text", true, "name")}
            {field("contact_number", "Contact number", Phone, "Enter your contact number", "tel", false, "tel")}
            {field("address", "Address", MapPin, "Enter your address", "text", false, "street-address")}
          </>}
          {field("username", "Username", UserRound, "Enter your username", "text", true, "username")}
          {field("password", "Password", LockKeyhole, "Enter your password", "password", true, register ? "new-password" : "current-password")}
          <button type="submit" className="glass-submit" disabled={busy}>
            {busy ? <><LoaderCircle className="glass-spin" size={18} aria-hidden="true" />{register ? "Creating account..." : "Signing in..."}</> : <>{register ? "Create account" : "Sign in"}<ArrowRight size={18} aria-hidden="true" /></>}
          </button>
        </form>
        <footer className="glass-footer">
          <span>{register ? "Already have an account?" : "New to DebtListo?"}</span>
          <button type="button" disabled={busy} onClick={switchMode}>{register ? "Back to sign in" : "Create a customer account"}</button>
        </footer>
      </section>
    </main>
  );
}
export { Auth };
