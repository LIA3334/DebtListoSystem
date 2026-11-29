import React, { useEffect, useState, useRef } from "react";
import { Store } from "lucide-react";
import api from "../services/api";
import {
  money,
  peso,
  now,
  number,
  total,
  errorOf,
  uid,
  terms,
  Field,
  Select,
  Button,
  Status,
  Section,
  Table,
  Modal,
  Form,
  Stat,
  csv,
} from "./shared";
function Auth({ onLogin }) {
  const [register, setRegister] = useState(false),
    [b, setB] = useState({
      username: "",
      password: "",
      full_name: "",
      contact_number: "",
      address: "",
    }),
    [err, setErr] = useState(""),
    [notice, setNotice] = useState(""),
    [busy, setBusy] = useState(false);
  const field = (k, l, type = "text", required = true) => (
    <Field
      key={k}
      label={l}
      type={type}
      required={required}
      value={b[k]}
      onChange={(e) => setB({ ...b, [k]: e.target.value })}
      autoComplete={
        k === "password"
          ? register
            ? "new-password"
            : "current-password"
          : k === "username"
            ? "username"
            : undefined
      }
    />
  );
  async function submit() {
    if (busy) return;
    setBusy(true);
    setErr("");
    setNotice("");
    try {
      const r = await api.post("/auth/" + (register ? "register" : "login"), b);
      if (register) {
        setNotice(r.data.message);
        setRegister(false);
        setB({ ...b, password: "" });
      } else onLogin(r.data.user);
    } catch (e) {
      setErr(errorOf(e));
    } finally {
      setBusy(false);
    }
  }
  return (
    <div className="auth-layout">
      <div className="auth-intro">
        <Store size={48} />
        <h1>DebtListo</h1>
        <p>Clear balances. Reliable collections.</p>
        <p>Manage borrowing, installments and payment records in one place.</p>
      </div>
      <div className="auth-form">
        <div className="eyebrow">DEBT & INSTALLMENT MANAGEMENT</div>
        <h1>{register ? "Create your account" : "Welcome back"}</h1>
        <p>
          {register
            ? "Your account will be activated by an administrator."
            : "Sign in to your account."}
        </p>
        {err && (
          <div role="alert" className="alert error">
            {err}
          </div>
        )}
        {notice && <div className="alert success">{notice}</div>}
        <Form
          onSubmit={submit}
          busy={busy}
          label={register ? "Create account" : "Sign in"}
        >
          {register && (
            <>
              {field("full_name", "Full name")}
              {field("contact_number", "Contact number", "tel", false)}
              {field("address", "Address", "text", false)}
            </>
          )}
          {field("username", "Username")}
          {field("password", "Password", "password")}
        </Form>
        <Button
          secondary
          onClick={() => {
            setRegister(!register);
            setErr("");
          }}
        >
          {register ? "Back to sign in" : "Create a customer account"}
        </Button>
      </div>
    </div>
  );
}
export { Auth };
