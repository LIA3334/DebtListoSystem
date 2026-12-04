import React, { useEffect, useState, useRef } from "react";
import { Store } from "lucide-react";
import api from "../services/api";
import { Photo, productPhoto } from "./Images";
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
function Borrow({ data, admin, busy, save, initialProduct }) {
  const [kind, setKind] = useState(initialProduct ? "product" : "cash"),
    [amount, setAmount] = useState(""),
    [customer, setCustomer] = useState(""),
    [items, setItems] = useState(() => initialProduct ? { [initialProduct.id]: 1 } : {}),
    [months, setMonths] = useState(1),
    [description, setDescription] = useState(""),
    [q, setQ] = useState(null),
    [err, setErr] = useState(""),
    [previewing, setPreviewing] = useState(false);
  const s = data.settings;
  const principal =
    kind === "cash"
      ? Math.round(Number(amount) * 100)
      : data.products.reduce(
          (v, p) => v + number(items[p.id]) * number(p.price_cents),
          0,
        );
  const eligible = principal > number(s?.threshold_cents ?? 100000);
  useEffect(() => {
    setQ(null);
    if (!eligible) setMonths(1);
  }, [kind, amount, items, months, eligible, customer]);
  const requestKey = useRef(uid());
  const body = {
    kind,
    amount,
    customer_id: customer,
    items: Object.entries(items)
      .filter(([, v]) => Number(v) > 0)
      .map(([product_id, quantity]) => ({
        product_id: Number(product_id),
        quantity: Number(quantity),
      })),
    months,
    description,
  };
  async function preview() {
    requestKey.current = uid();
    setPreviewing(true);
    setErr("");
    try {
      setQ((await api.post("/debts/quote", body)).data);
    } catch (e) {
      setErr(errorOf(e));
    } finally {
      setPreviewing(false);
    }
  }
  return (
    <>
      {err && <div className="alert error">{err}</div>}
      <Form
        onSubmit={preview}
        busy={previewing || busy || !s}
        label="Preview repayment schedule"
      >
        {admin && (
          <Select
            label="Customer"
            required
            value={customer}
            onChange={(e) => setCustomer(e.target.value)}
          >
            <option value="">Select customer</option>
            {data.customers.map((c) => (
              <option value={c.id} key={c.id}>
                {c.full_name} · {money(c.balance_cents)} outstanding
              </option>
            ))}
          </Select>
        )}
        <Select
          label="Borrowing type"
          value={kind}
          onChange={(e) => setKind(e.target.value)}
        >
          <option value="cash">Cash borrowing</option>
          <option value="product">Product / item credit</option>
        </Select>
        {kind === "cash" ? (
          <Field
            label="Principal amount (PHP)"
            type="number"
            min="0.01"
            step="0.01"
            required
            value={amount}
            onChange={(e) => setAmount(e.target.value)}
          />
        ) : (
          <div className="product-picker">
            {data.products
              .filter((p) => p.available && p.eligible && p.stock > 0)
              .map((p) => (
                <div key={p.id}>
                  <span className="product-name">
                    <Photo src={productPhoto(p)} alt={p.name} />
                    <span>
                      {p.name} · {money(p.price_cents)} · {p.stock} available
                    </span>
                  </span>
                  <Field
                    label={"Quantity for " + p.name}
                    type="number"
                    min="0"
                    max={p.stock}
                    step="1"
                    value={items[p.id] || ""}
                    onChange={(e) =>
                      setItems({ ...items, [p.id]: e.target.value })
                    }
                  />
                </div>
              ))}
            {!data.products.some(
              (p) => p.available && p.eligible && p.stock > 0,
            ) && <p>No eligible products in stock.</p>}
          </div>
        )}
        <p>
          <b>Combined principal: {money(principal)}</b>
        </p>
        {!eligible && (
          <p className="hint">
            Borrowing of {money(s?.threshold_cents ?? 100000)} and below is
            eligible only for a 1-month term.
          </p>
        )}
        <Select
          label="Repayment term"
          value={months}
          onChange={(e) => setMonths(Number(e.target.value))}
        >
          {terms.map((m) => (
            <option key={m} value={m} disabled={m !== 1 && !eligible}>
              {m} month{m === 1 ? "" : "s"} ·{" "}
              {number(s?.rates.find((r) => r.months === m)?.rate_bps) / 100}%
              flat interest
            </option>
          ))}
        </Select>
        <Field
          label="Purpose / description"
          value={description}
          maxLength={500}
          onChange={(e) => setDescription(e.target.value)}
        />
      </Form>
      {q && (
        <div className="quote">
          <h3>Repayment breakdown</h3>
          <div className="stats">
            <Stat label="Principal" value={money(q.principal_cents)} />
            <Stat label="Total interest" value={money(q.interest_cents)} />
            <Stat label="Total payable" value={money(q.total_cents)} />
            <Stat
              label="First monthly installment"
              value={money(
                q.schedule[0].principal_cents + q.schedule[0].interest_cents,
              )}
            />
          </div>
          <p>
            Flat interest: {q.rate_bps / 100}%. Dates shown assume release
            today; actual dates are calculated at release. Rounding may vary by
            a cent.
          </p>
          <Schedule rows={q.schedule} />
          <Button
            disabled={busy || previewing}
            onClick={() => {
              if (
                confirm("Submit this borrowing request with the quoted terms?")
              )
                save({
                  ...body,
                  quote_key: q.quote_key,
                  request_key: requestKey.current,
                  confirm: true,
                });
            }}
          >
            Confirm & submit request
          </Button>
        </div>
      )}
    </>
  );
}
function Schedule({ rows }) {
  return (
    <Table
      rows={rows}
      columns={[
        ["number", "No."],
        ["due_date", "Due date"],
        ["principal_cents", "Principal", (r) => money(r.principal_cents)],
        ["interest_cents", "Interest", (r) => money(r.interest_cents)],
        [
          "total",
          "Installment",
          (r) => money(number(r.principal_cents) + number(r.interest_cents)),
        ],
        ...(rows.some((r) => r.status)
          ? [
              ["balance_cents", "Remaining", (r) => money(r.balance_cents)],
              ["status", "Status", (r) => <Status value={r.status} />],
            ]
          : []),
      ]}
    />
  );
}
function DebtDetail({ record: r, installments, customer, admin, busy, act }) {
  const [note, setNote] = useState("");
  const decision = (status) => {
    if (status === "rejected" && !note.trim()) return;
    if (
      confirm(`${status === "approved" ? "Approve" : "Reject"} debt #${r.id}?`)
    )
      act(() =>
        api.post("/debts/" + r.id + "/decision", {
          status,
          note,
          confirm: true,
        }),
      );
  };
  return (
    <>
      <div className="detail-heading">
        <h3>
          Debt #{r.id} · {r.full_name}
        </h3>
        <Status value={r.status} />
      </div>
      <p>
        {r.description} · {r.kind} · {r.months} month(s) · {r.rate_bps / 100}%
        flat rate
      </p>
      <div className="stats">
        <Stat label="Principal" value={money(r.principal_cents)} />
        <Stat label="Interest" value={money(r.interest_cents)} />
        <Stat
          label="Agreement total"
          value={money(number(r.principal_cents) + number(r.interest_cents))}
        />
        <Stat label="Outstanding" value={money(r.balance_cents)} />
      </div>
      {customer && (
        <p>
          Customer outstanding: {money(customer.balance_cents)} · Credit limit:{" "}
          {customer.limit_cents == null
            ? "Unlimited"
            : money(customer.limit_cents)}{" "}
          · {customer.overdue_count} overdue installment(s)
        </p>
      )}
      {r.items?.length > 0 && (
        <Table
          rows={r.items}
          columns={[
            ["product_name", "Product"],
            ["quantity", "Quantity"],
            ["unit_cents", "Agreed unit price", (i) => money(i.unit_cents)],
          ]}
        />
      )}
      <p>
        Release date: {r.released_date || "Not released"} ·{" "}
        {r.decision_note || "No decision note"}
      </p>
      {installments.length > 0 && <Schedule rows={installments} />}
      <p className="hint">
        Penalty policy:{" "}
        {r.penalty_mode === "fixed"
          ? money(r.penalty_value)
          : r.penalty_value / 100 + "%"}{" "}
        once after {r.grace_days} grace day(s), capped at{" "}
        {money(r.penalty_cap_cents)}.
      </p>
      {admin && ["requested", "approved"].includes(r.status) && (
        <>
          <Field
            label="Decision note (required for rejection)"
            value={note}
            onChange={(e) => setNote(e.target.value)}
          />
          <div className="actions">
            {r.status === "requested" && (
              <Button disabled={busy} onClick={() => decision("approved")}>
                Approve request
              </Button>
            )}
            <Button
              danger
              disabled={busy || !note.trim()}
              onClick={() => decision("rejected")}
            >
              Reject request
            </Button>
            {r.status === "approved" && (
              <Button
                disabled={busy}
                onClick={() => {
                  if (
                    confirm(
                      "Confirm cash / products have been released? Installments will start from today.",
                    )
                  )
                    act(() =>
                      api.post("/debts/" + r.id + "/release", {
                        confirm: true,
                      }),
                    );
                }}
              >
                Release & generate schedule
              </Button>
            )}
          </div>
        </>
      )}
    </>
  );
}
export { Borrow, DebtDetail };
