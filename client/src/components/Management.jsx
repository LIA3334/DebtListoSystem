import React, { useEffect, useState, useRef } from "react";
import { Store } from "lucide-react";
import api from "../services/api";
import { PhotoInput, profilePhoto, productPhoto } from "./Images";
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
function CustomerForm({ record: r, busy, save }) {
  const [b, setB] = useState({
    full_name: r?.full_name || "",
    contact_number: r?.contact_number || "",
    address: r?.address || "",
    limit: r?.limit_cents == null ? "" : peso(r.limit_cents),
  });
  return (
    <Form busy={busy} onSubmit={() => save(b)}>
      {[
        ["full_name", "Full name"],
        ["contact_number", "Contact"],
        ["address", "Address"],
        ["limit", "Credit limit (PHP, blank = unlimited)"],
      ].map(([k, l]) => (
        <Field
          key={k}
          label={l}
          required={k === "full_name"}
          type={k === "limit" ? "number" : "text"}
          min={k === "limit" ? "0" : undefined}
          step={k === "limit" ? "0.01" : undefined}
          value={b[k]}
          onChange={(e) => setB({ ...b, [k]: e.target.value })}
        />
      ))}
    </Form>
  );
}
function ProductForm({ record: r, busy, save }) {
  const [b, setB] = useState({
    name: r?.name || "",
    category: r?.category || "",
    description: r?.description || "",
    price: r ? peso(r.price_cents) : "",
    stock: r?.stock ?? 0,
    available: r ? !!r.available : true,
    eligible: r ? !!r.eligible : true,
  });
  const [photo, setPhoto] = useState(undefined),
    [reading, setReading] = useState(false);
  return (
    <Form
      busy={busy || reading}
      onSubmit={() => {
        if (!busy && !reading)
          save({ ...b, ...(photo !== undefined ? { photo } : {}) });
      }}
    >
      <PhotoInput
        label="Product photo"
        existing={r ? productPhoto(r) : ""}
        value={photo}
        onChange={setPhoto}
        onPending={setReading}
        busy={busy}
      />
      {[
        ["name", "Product name"],
        ["category", "Category"],
        ["description", "Description"],
        ["price", "Price (PHP)"],
        ...(!r ? [["stock", "Initial stock"]] : []),
      ].map(([k, l]) => (
        <Field
          key={k}
          label={l}
          type={["price", "stock"].includes(k) ? "number" : "text"}
          min={k === "price" ? "0.01" : k === "stock" ? "0" : undefined}
          step={k === "price" ? "0.01" : "1"}
          required={k !== "description"}
          value={b[k]}
          onChange={(e) => setB({ ...b, [k]: e.target.value })}
        />
      ))}
      {[
        ["available", "Available"],
        ["eligible", "Installment eligible"],
      ].map(([k, l]) => (
        <label key={k} className="check">
          <input
            type="checkbox"
            checked={b[k]}
            onChange={(e) => setB({ ...b, [k]: e.target.checked })}
          />
          {l}
        </label>
      ))}
    </Form>
  );
}
function ReasonForm({ label, initial, numeric, busy, save }) {
  const [v, setV] = useState(initial),
    [reason, setReason] = useState("");
  return (
    <Form
      busy={busy}
      onSubmit={() => {
        if (confirm("Confirm this adjustment?")) save(v, reason);
      }}
    >
      <Field
        label={label}
        type="number"
        step={numeric === "money" ? "0.01" : "1"}
        min={numeric === "money" ? "0" : undefined}
        required
        value={v}
        onChange={(e) => setV(e.target.value)}
      />
      <Field
        label="Reason"
        required
        value={reason}
        onChange={(e) => setReason(e.target.value)}
      />
    </Form>
  );
}
function SettingsForm({ settings: s, busy, save }) {
  const [b, setB] = useState({
    threshold: peso(s.threshold_cents),
    penalty_mode: s.penalty_mode,
    penalty_value: peso(s.penalty_value),
    penalty_cap: peso(s.penalty_cap_cents),
    grace_days: s.grace_days,
    reminder_days: s.reminder_days,
    rates: Object.fromEntries(s.rates.map((r) => [r.months, peso(r.rate_bps)])),
  });
  const field = (k, l, step = "0.01") => (
    <Field
      label={l}
      type="number"
      min="0"
      step={step}
      required
      value={b[k]}
      onChange={(e) => setB({ ...b, [k]: e.target.value })}
    />
  );
  return (
    <Section
      title="Borrowing and penalty policy"
      subtitle="Rates and penalty rules are snapshotted when requests are submitted. Changes affect future requests only."
    >
      <Form
        busy={busy}
        onSubmit={() => {
          if (confirm("Save settings for future borrowing requests?"))
            save({
              ...b,
              reminder_days: b.reminder_days
                .split(",")
                .map((v) => v.trim())
                .filter(Boolean),
              confirm: true,
            });
        }}
        label="Save policy"
      >
        <h3>Repayment terms</h3>
        {field(
          "threshold",
          "Multi-month threshold (PHP; amount must be above this value)",
        )}
        <div className="form-grid">
          {terms.map((m) => (
            <Field
              key={m}
              label={`${m}-month flat interest (%)`}
              type="number"
              min="0"
              max="100"
              step="0.01"
              required
              value={b.rates[m]}
              onChange={(e) =>
                setB({ ...b, rates: { ...b.rates, [m]: e.target.value } })
              }
            />
          ))}
        </div>
        <h3>Late penalty</h3>
        <Select
          label="Penalty type"
          value={b.penalty_mode}
          onChange={(e) => setB({ ...b, penalty_mode: e.target.value })}
        >
          <option value="fixed">Fixed amount</option>
          <option value="percent">Percentage of scheduled installment</option>
        </Select>
        <div className="form-grid">
          {field(
            "penalty_value",
            b.penalty_mode === "fixed"
              ? "Fixed penalty (PHP)"
              : "Penalty rate (%)",
          )}
          {field(
            "penalty_cap",
            "Maximum penalty per installment (PHP; 0 disables)",
          )}
          {field("grace_days", "Grace days", "1")}
        </div>
        <Field
          label="Reminder days before due date (comma-separated)"
          value={b.reminder_days}
          onChange={(e) => setB({ ...b, reminder_days: e.target.value })}
        />
      </Form>
    </Section>
  );
}
function Profile({ user, busy, save, savePhoto }) {
  const [p, setP] = useState(null),
    [b, setB] = useState({ old_password: "", password: "" });
  const [photo, setPhoto] = useState(undefined),
    [reading, setReading] = useState(false);
  useEffect(() => {
    api
      .get("/profile")
      .then((r) => setP(r.data))
      .catch(() => {});
  }, []);
  return (
    <Section title="Account details">
      {user.role === "customer" && (
        <div className="profile-photo-section">
          <h3>Profile picture</h3>
          <PhotoInput
            label="Your profile picture"
            existing={profilePhoto(user)}
            value={photo}
            onChange={setPhoto}
            onPending={setReading}
            busy={busy}
            avatar
          />
          <Button
            disabled={busy || reading || photo === undefined}
            onClick={async () => {
              if (await savePhoto(photo)) setPhoto(undefined);
            }}
          >
            Save profile picture
          </Button>
        </div>
      )}
      <p>
        {user.username} · {user.role}
      </p>
      {p?.full_name && (
        <p>
          {p.full_name} · {p.contact_number} · {p.address} · Credit limit:{" "}
          {p.limit_cents == null ? "Unlimited" : money(p.limit_cents)}
        </p>
      )}
      <h3>Change password</h3>
      <Form
        busy={busy}
        label="Change password & sign out"
        onSubmit={() => save(b)}
      >
        <Field
          label="Current password"
          type="password"
          required
          value={b.old_password}
          onChange={(e) => setB({ ...b, old_password: e.target.value })}
        />
        <Field
          label="New password"
          type="password"
          required
          minLength={8}
          value={b.password}
          onChange={(e) => setB({ ...b, password: e.target.value })}
        />
      </Form>
    </Section>
  );
}
export { CustomerForm, ProductForm, ReasonForm, SettingsForm, Profile };
