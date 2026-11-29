import React, { useEffect, useRef } from "react";
const money = (n) =>
  new Intl.NumberFormat("en-PH", { style: "currency", currency: "PHP" }).format(
    Number(n || 0) / 100,
  );
const peso = (n) => (Number(n || 0) / 100).toFixed(2);
const now = () =>
  new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Manila",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(new Date());
const number = (n) => Number(n || 0);
const total = (a, k) => a.reduce((s, x) => s + number(x[k]), 0);
const errorOf = (e) =>
  e.response?.data?.message || e.message || "Request failed.";
const uid = () => crypto.randomUUID();
const terms = [1, 3, 6, 9, 12];
function Field({ label, children, ...props }) {
  return (
    <label className="field-label">
      <span>{label}</span>
      {children || <input {...props} />}
    </label>
  );
}
function Select({ label, children, ...props }) {
  return (
    <Field label={label}>
      <select {...props}>{children}</select>
    </Field>
  );
}
function Button({ children, secondary = false, danger = false, ...props }) {
  return (
    <button
      type="button"
      className={danger ? "btn danger" : secondary ? "btn secondary" : "btn"}
      {...props}
    >
      {children}
    </button>
  );
}
function Status({ value }) {
  return (
    <span
      className={"pill " + String(value).toLowerCase().replaceAll(" ", "-")}
    >
      {value}
    </span>
  );
}
function Section({ title, subtitle, action, children }) {
  return (
    <section className="panel">
      <header className="panel-head">
        <div>
          <h2>{title}</h2>
          {subtitle && <p>{subtitle}</p>}
        </div>
        {action}
      </header>
      {children}
    </section>
  );
}
function Table({ columns, rows, empty = "No records found." }) {
  return (
    <div className="table-wrap">
      <table>
        <thead>
          <tr>
            {columns.map(([key, label]) => (
              <th key={key}>{label}</th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((r, i) => (
            <tr key={r.id ?? i}>
              {columns.map(([key, label, render]) => (
                <td key={key}>{render ? render(r) : (r[key] ?? "—")}</td>
              ))}
            </tr>
          ))}
          {!rows.length && (
            <tr>
              <td colSpan={columns.length} className="empty">
                {empty}
              </td>
            </tr>
          )}
        </tbody>
      </table>
    </div>
  );
}
function Modal({ title, close, children, wide = false }) {
  const ref = useRef(null);
  useEffect(() => {
    const el = ref.current;
    el.showModal();
    return () => {
      if (el.open) el.close();
    };
  }, []);
  return (
    <dialog
      ref={ref}
      className={wide ? "modal wide" : "modal"}
      onCancel={(e) => {
        e.preventDefault();
        close();
      }}
    >
      <header>
        <h2>{title}</h2>
        <button
          aria-label="Close dialog"
          type="button"
          onClick={close}
          className="close"
        >
          ×
        </button>
      </header>
      {children}
    </dialog>
  );
}
function Form({ children, onSubmit, busy, label = "Save" }) {
  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        onSubmit();
      }}
    >
      {children}
      <div className="actions">
        <button className="btn" disabled={busy} type="submit">
          {busy ? "Saving…" : label}
        </button>
      </div>
    </form>
  );
}
function Stat({ label, value, detail }) {
  return (
    <div className="stat">
      <span>{label}</span>
      <strong>{value}</strong>
      {detail && <small>{detail}</small>}
    </div>
  );
}
function csv(name, columns, rows) {
  const esc = (v) => {
    let s = String(v ?? "");
    if (/^[=+\-@\t\r]/.test(s)) s = "'" + s;
    return '"' + s.replaceAll('"', '""') + '"';
  };
  const a = [
    columns.map((x) => esc(x[1])).join(","),
    ...rows.map((r) =>
      columns.map(([k, l, fn]) => esc(fn ? fn(r) : r[k])).join(","),
    ),
  ];
  const url = URL.createObjectURL(
    new Blob(["\uFEFF" + a.join("\r\n")], { type: "text/csv;charset=utf-8" }),
  );
  const el = document.createElement("a");
  el.href = url;
  el.download = name + ".csv";
  el.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
export {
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
};
