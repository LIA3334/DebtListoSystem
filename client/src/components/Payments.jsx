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
function Payment({ data, customer, target, busy, save }) {
  const [cid, setCid] = useState(String(customer || "")),
    [selected, setSelected] = useState([]),
    [partial, setPartial] = useState(""),
    [method, setMethod] = useState("Cash"),
    [ref, setRef] = useState(""),
    [day, setDay] = useState(now()),
    [notes, setNotes] = useState(""),
    [mode, setMode] = useState("full");
  const key = useRef(uid());
  const all = data.installments.filter(
    (i) => String(i.customer_id) === cid && number(i.balance_cents) > 0,
  );
  useEffect(() => {
    const i = all.findIndex((x) => x.id === target);
    setSelected(i >= 0 ? all.slice(0, i + 1).map((x) => x.id) : []);
    setPartial("");
  }, [cid, target]);
  const sum = total(
    all.filter((i) => selected.includes(i.id)),
    "balance_cents",
  );
  const selectedLast = all.filter((i) => selected.includes(i.id)).at(-1);
  function choose(i, checked) {
    const idx = all.findIndex((x) => x.id === i.id);
    setSelected(all.slice(0, checked ? idx + 1 : idx).map((x) => x.id));
    setPartial("");
    key.current = uid();
  }
  const amount = mode === "full" ? peso(sum) : partial;
  function submit() {
    const cents = Math.round(Number(amount) * 100);
    if (
      !selected.length ||
      !Number.isSafeInteger(cents) ||
      cents <= 0 ||
      cents > sum ||
      (mode === "partial" && cents <= sum - number(selectedLast?.balance_cents))
    )
      return;
    if (
      confirm(
        `Confirm manually received ${money(Math.round(Number(amount) * 100))} via ${method}?`,
      )
    )
      save({
        customer_id: cid,
        amount,
        payment_date: day,
        method,
        external_ref: ref,
        notes,
        installment_ids: selected,
        request_key: key.current,
        expected_balance_cents: sum,
        mode,
        confirm: true,
      });
  }
  return (
    <Form
      onSubmit={submit}
      busy={busy || !selected.length}
      label="Confirm verified payment"
    >
      <Select
        label="Customer"
        required
        disabled={!!customer || busy}
        value={cid}
        onChange={(e) => {
          setCid(e.target.value);
          key.current = uid();
        }}
      >
        <option value="">Select customer</option>
        {data.customers.map((c) => (
          <option key={c.id} value={c.id}>
            {c.full_name} · {money(c.balance_cents)}
          </option>
        ))}
      </Select>
      <p className="hint">
        Select installments in chronological order. Selecting a later
        installment automatically includes earlier unpaid installments. Only
        verified payments should be confirmed. If an earlier receipt was
        recorded late, review any assessed penalty and waive it when justified
        before confirming.
      </p>
      <div className="actions">
        <Button
          secondary
          onClick={() => {
            setSelected(all.map((x) => x.id));
            setMode("full");
            key.current = uid();
          }}
        >
          Full settlement
        </Button>
        <Button
          secondary
          onClick={() => {
            setSelected([]);
            setPartial("");
            key.current = uid();
          }}
        >
          Clear selection
        </Button>
      </div>
      <Table
        rows={all}
        columns={[
          [
            "select",
            "Select",
            (r) => (
              <input
                type="checkbox"
                aria-label={"Select installment " + r.id}
                checked={selected.includes(r.id)}
                onChange={(e) => choose(r, e.target.checked)}
              />
            ),
          ],
          ["debt_id", "Debt"],
          ["number", "No."],
          ["due_date", "Due"],
          ["balance_cents", "Remaining", (r) => money(r.balance_cents)],
          ["status", "Status", (r) => <Status value={r.status} />],
        ]}
      />
      <h3>Combined amount: {money(sum)}</h3>
      <Select
        label="Payment amount"
        value={mode}
        onChange={(e) => {
          setMode(e.target.value);
          key.current = uid();
        }}
      >
        <option value="full">Pay selected installments in full</option>
        <option value="partial">
          Partial payment (last selected installment)
        </option>
      </Select>
      {mode === "partial" && (
        <Field
          label={
            "Actual amount (must exceed " +
            money(sum - number(selectedLast?.balance_cents)) +
            ")"
          }
          type="number"
          min={peso(sum - number(selectedLast?.balance_cents) + 1)}
          max={peso(sum)}
          step="0.01"
          required
          value={partial}
          onChange={(e) => {
            setPartial(e.target.value);
            key.current = uid();
          }}
        />
      )}
      <div className="form-grid">
        <Select
          label="Verified method"
          value={method}
          onChange={(e) => {
            setMethod(e.target.value);
            key.current = uid();
          }}
        >
          {["Cash", "GCash", "Maya", "Bank transfer", "Other"].map((m) => (
            <option key={m}>{m}</option>
          ))}
        </Select>
        <Field
          label="Actual payment date"
          type="date"
          max={now()}
          required
          value={day}
          onChange={(e) => {
            setDay(e.target.value);
            key.current = uid();
          }}
        />
      </div>
      <Field
        label="External payment reference (required except cash)"
        required={method !== "Cash"}
        value={ref}
        onChange={(e) => {
          setRef(e.target.value);
          key.current = uid();
        }}
      />
      <Field
        label="Notes"
        value={notes}
        onChange={(e) => {
          setNotes(e.target.value);
          key.current = uid();
        }}
      />
    </Form>
  );
}
function Receipt({ record: r, admin, busy, act }) {
  const [reason, setReason] = useState("");
  return (
    <>
      <div className="receipt-print">
        <h2>DebtListo · Official payment record</h2>
        <p>Reference: {r.reference}</p>
        <p>
          Customer: {r.full_name} · Date: {r.payment_date}
        </p>
        <p>
          Method: {r.method} {r.external_ref && `· ${r.external_ref}`}
        </p>
        <h2>{money(r.amount_cents)}</h2>
        <Status value={r.reversed_at ? "Reversed" : "Confirmed"} />
        {r.reversed_at && <p>Reversal: {r.reversal_reason}</p>}
        <Table
          rows={r.allocations || []}
          columns={[
            ["debt_id", "Debt"],
            ["number", "Installment"],
            ["due_date", "Due"],
            ["principal_cents", "Principal", (x) => money(x.principal_cents)],
            ["interest_cents", "Interest", (x) => money(x.interest_cents)],
            ["penalty_cents", "Penalty", (x) => money(x.penalty_cents)],
          ]}
        />
        <p>{r.notes}</p>
      </div>
      <Button secondary onClick={() => window.print()}>
        Print / save as PDF
      </Button>
      {admin && !r.reversed_at && !r.legacy_payment_id && (
        <div className="reverse-box">
          <Field
            label="Reversal reason"
            value={reason}
            onChange={(e) => setReason(e.target.value)}
          />
          <Button
            danger
            disabled={!reason.trim() || busy}
            onClick={() => {
              if (
                confirm(
                  "Reverse this payment? Balances will be restored and the record retained.",
                )
              )
                act(
                  () =>
                    api.post("/payments/" + r.id + "/reverse", {
                      reason,
                      confirm: true,
                    }),
                  "Payment reversed.",
                );
            }}
          >
            Reverse payment
          </Button>
        </div>
      )}
    </>
  );
}
export { Payment, Receipt };
