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
function Reports({ data }) {
  const [type, setType] = useState("collections"),
    [start, setStart] = useState(""),
    [end, setEnd] = useState(""),
    [group, setGroup] = useState("monthly"),
    [customer, setCustomer] = useState("all"),
    [search, setSearch] = useState(""),
    [sort, setSort] = useState("newest");
  const within = (d) => d && (!start || d >= start) && (!end || d <= end);
  const common = (x) =>
    (customer === "all" || String(x.customer_id) === customer) &&
    JSON.stringify(x).toLowerCase().includes(search.toLowerCase());
  const paid = data.payments.filter(
    (p) => !p.reversed_at && within(p.payment_date) && common(p),
  );
  let rows, columns;
  const groupKey = (d) => {
    if (group === "daily") return d;
    if (group === "yearly") return d.slice(0, 4);
    if (group === "monthly") return d.slice(0, 7);
    const x = new Date(d + "T00:00:00Z");
    x.setUTCDate(x.getUTCDate() - ((x.getUTCDay() + 6) % 7));
    return x.toISOString().slice(0, 10);
  };
  if (type === "collections" || type === "interest" || type === "penalties") {
    const map = {};
    for (const p of paid) {
      const k = groupKey(p.payment_date);
      const r =
        map[k] ||
        (map[k] = {
          id: k,
          period: k,
          amount: 0,
          principal: 0,
          interest: 0,
          penalty: 0,
          count: 0,
        });
      r.amount += number(p.amount_cents);
      r.principal += number(p.principal_collected);
      r.interest += number(p.interest_collected);
      r.penalty += number(p.penalty_collected);
      r.count++;
    }
    rows = Object.values(map);
    columns = [
      ["period", "Period"],
      ["count", "Payments"],
      ["amount", "Total collected", (r) => money(r.amount)],
      ["principal", "Principal", (r) => money(r.principal)],
      ["interest", "Interest", (r) => money(r.interest)],
      ["penalty", "Penalties", (r) => money(r.penalty)],
    ];
  } else if (["outstanding", "overdue"].includes(type)) {
    rows = data.installments.filter(
      (i) =>
        i.balance_cents > 0 &&
        (type !== "overdue" || i.status === "Overdue") &&
        within(i.due_date) &&
        common(i),
    );
    columns = [
      ["due_date", "Due date"],
      ["full_name", "Customer"],
      ["debt_id", "Debt"],
      ["number", "Installment"],
      ["balance_cents", "Balance", (r) => money(r.balance_cents)],
      ["penalty_cents", "Penalty", (r) => money(r.penalty_cents)],
      ["status", "Status"],
    ];
  } else {
    rows = data.debts.filter(
      (d) =>
        within(d.released_date || d.proposed_date) &&
        common(d) &&
        (type === "completed"
          ? d.status === "completed"
          : type === "cash" || type === "product"
            ? d.kind === type
            : true),
    );
    columns = [
      ["proposed_date", "Request date"],
      ["id", "Debt"],
      ["full_name", "Customer"],
      ["kind", "Type"],
      ["principal_cents", "Principal", (r) => money(r.principal_cents)],
      ["interest_cents", "Interest", (r) => money(r.interest_cents)],
      ["balance_cents", "Balance", (r) => money(r.balance_cents)],
      ["status", "Status"],
    ];
  }
  rows = [...rows].sort(
    (a, b) =>
      String(a[columns[0][0]]).localeCompare(String(b[columns[0][0]])) *
      (sort === "newest" ? -1 : 1),
  );
  return (
    <Section
      title="Financial reports"
      subtitle="Filter by date, customer and report type. Reversed payments are excluded from collections."
      action={
        <div className="inline-actions">
          <Button
            secondary
            onClick={() => csv("debtlisto-" + type, columns, rows)}
          >
            Export CSV
          </Button>
          <Button secondary onClick={() => window.print()}>
            Print
          </Button>
        </div>
      }
    >
      <div className="toolbar">
        <Select
          label="Report"
          value={type}
          onChange={(e) => setType(e.target.value)}
        >
          {[
            ["collections", "Collections"],
            ["interest", "Interest earnings"],
            ["penalties", "Penalty earnings"],
            ["history", "Debt history"],
            ["outstanding", "Outstanding balances"],
            ["overdue", "Overdue payments"],
            ["completed", "Completed debts"],
            ["cash", "Cash borrowing"],
            ["product", "Product borrowing"],
          ].map(([v, l]) => (
            <option value={v} key={v}>
              {l}
            </option>
          ))}
        </Select>
        <Select
          label="Group collections"
          value={group}
          onChange={(e) => setGroup(e.target.value)}
        >
          {["daily", "weekly", "monthly", "yearly"].map((x) => (
            <option key={x}>{x}</option>
          ))}
        </Select>
        <Field
          label="From"
          type="date"
          value={start}
          onChange={(e) => setStart(e.target.value)}
        />
        <Field
          label="To"
          type="date"
          value={end}
          onChange={(e) => setEnd(e.target.value)}
        />
        <Select
          label="Customer"
          value={customer}
          onChange={(e) => setCustomer(e.target.value)}
        >
          <option value="all">All customers</option>
          {data.customers.map((c) => (
            <option key={c.id} value={c.id}>
              {c.full_name}
            </option>
          ))}
        </Select>
        <Field
          label="Search"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
        />
        <Select
          label="Sort"
          value={sort}
          onChange={(e) => setSort(e.target.value)}
        >
          <option value="newest">Newest first</option>
          <option value="oldest">Oldest first</option>
        </Select>
      </div>
      <p>
        {rows.length} result(s) ·{" "}
        {["collections", "interest", "penalties"].includes(type)
          ? `Collected: ${money(total(paid, "amount_cents"))}`
          : ""}
      </p>
      <Table columns={columns} rows={rows} />
    </Section>
  );
}
export { Reports };
