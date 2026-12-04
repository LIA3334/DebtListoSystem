import React, { useEffect, useState, useRef } from "react";
import { Users, Wallet, Coins, Clock, CalendarDays, CheckCircle, ClipboardList, Banknote, Percent, AlertTriangle } from "lucide-react";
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
  csv,
} from "./shared";
const metricIcons = {
  "Registered customers": Users,
  "Active debts": Wallet,
  "Outstanding receivables": Coins,
  "Overdue installments": Clock,
  "This month's remaining due": CalendarDays,
  "Completed debts": CheckCircle,
  "Pending requests": ClipboardList,
  "Principal collected": Banknote,
  "Interest collected": Percent,
  "Penalties collected": AlertTriangle,
};
function Stat({ label, value, detail }) {
  const Icon = metricIcons[label];
  return (
    <div className="stat">
      {Icon && <Icon className="dashboard-stat-icon" aria-hidden="true" />}
      <span>{label}</span>
      <strong>{value}</strong>
      {detail && <small>{detail}</small>}
    </div>
  );
}
function Dashboard({ data, admin, go, start, openReceipt }) {
  const paid = data.payments.filter((p) => !p.reversed_at),
    active = data.debts.filter((d) => d.status === "active"),
    overdue = data.installments.filter((i) => i.status === "Overdue"),
    monthly = data.installments.filter(
      (i) => i.due_date.slice(0, 7) === now().slice(0, 7),
    );
  const last = Array.from({ length: 6 }, (_, j) => {
    const d = new Date(now() + "T00:00:00Z");
    d.setUTCDate(1);
    d.setUTCMonth(d.getUTCMonth() - 5 + j);
    const k = d.toISOString().slice(0, 7);
    return {
      key: k,
      value: total(
        paid.filter((p) => p.payment_date.startsWith(k)),
        "amount_cents",
      ),
    };
  });
  const max = Math.max(1, ...last.map((x) => x.value));
  return (
    <>
      <div className="welcome">
        <div>
          <div className="eyebrow">COLLECTIONS OVERVIEW</div>
          <h2>
            {admin
              ? "Manage your store with confidence."
              : "Stay on top of your payments."}
          </h2>
          <p>
            {admin
              ? "Track receivables, approvals, and installment performance."
              : "Review your borrowing agreements and upcoming due dates."}
          </p>
        </div>
        <Button onClick={start}>+ New borrowing</Button>
      </div>
      <div className="stats dashboard-stats">
        {admin && (
          <Stat label="Registered customers" value={data.customers.length} />
        )}
        <Stat label="Active debts" value={active.length} />
        <Stat
          label="Outstanding receivables"
          value={money(total(data.installments, "balance_cents"))}
        />
        <Stat
          label="Overdue installments"
          value={overdue.length}
          detail={money(total(overdue, "balance_cents")) + " overdue"}
        />
        <Stat
          label="This month's remaining due"
          value={money(total(monthly, "balance_cents"))}
        />
        <Stat
          label="Completed debts"
          value={data.debts.filter((d) => d.status === "completed").length}
        />
        <Stat
          label="Pending requests"
          value={data.debts.filter((d) => d.status === "requested").length}
        />
        <Stat
          label="Principal collected"
          value={money(total(paid, "principal_collected"))}
        />
        <Stat
          label="Interest collected"
          value={money(total(paid, "interest_collected"))}
        />
        <Stat
          label="Penalties collected"
          value={money(total(paid, "penalty_collected"))}
        />
      </div>
      <div className="two-col">
        <Section
          title="Collections by month"
          subtitle="Confirmed, non-reversed payments"
        >
          <div className="chart">
            {last.map((x) => (
              <div key={x.key} className="bar-col">
                <small>{money(x.value)}</small>
                <div className="bar-track">
                  <div style={{ height: (x.value / max) * 100 + "%" }} />
                </div>
                <small>{x.key}</small>
              </div>
            ))}
          </div>
        </Section>
        <Section
          title="Next payments"
          action={
            <Button secondary onClick={() => go("installments")}>
              View all
            </Button>
          }
        >
          <Table
            rows={data.installments
              .filter((i) => i.balance_cents > 0)
              .slice(0, 5)}
            columns={[
              ["full_name", "Customer"],
              ["due_date", "Due"],
              ["balance_cents", "Balance", (r) => money(r.balance_cents)],
              ["status", "Status", (r) => <Status value={r.status} />],
            ]}
          />
        </Section>
      </div>
      <Section
        title="Recent payment transactions"
        action={
          <Button secondary onClick={() => go("payments")}>
            View history
          </Button>
        }
      >
        <Table
          rows={paid.slice(0, 5)}
          columns={[
            ["full_name", "Customer"],
            ["payment_date", "Date"],
            ["amount_cents", "Amount", (r) => money(r.amount_cents)],
            ["method", "Method"],
            [
              "actions",
              "Receipt",
              (r) => (
                <Button secondary onClick={() => openReceipt(r.id)}>
                  View
                </Button>
              ),
            ],
          ]}
        />
      </Section>
    </>
  );
}
export { Dashboard };
