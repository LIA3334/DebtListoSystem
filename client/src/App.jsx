import React, { useEffect, useState, useRef } from "react";
import {
  LayoutDashboard,
  Users,
  Wallet,
  Package,
  ClipboardList,
  Settings,
  History,
  Bell,
  LogOut,
  Menu,
  Store,
  RefreshCw,
  ShieldCheck,
  FileBarChart,
  UserRound,
} from "lucide-react";
import api from "./services/api";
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
} from "./components/shared";
import { Auth } from "./components/Auth";
import { Dashboard } from "./components/Dashboard";
import { Borrow, DebtDetail } from "./components/Borrowing";
import { Payment, Receipt } from "./components/Payments";
import {
  CustomerForm,
  ProductForm,
  ReasonForm,
  SettingsForm,
  Profile,
} from "./components/Management";
import { Reports } from "./components/Reports";
import {
  Photo,
  profilePhoto,
  productPhoto,
  customerPhoto,
} from "./components/Images";
import {
  activeCustomers,
  customerSchedules,
} from "./services/installmentGroups.mjs";
const initial = {
  debts: [],
  installments: [],
  payments: [],
  customers: [],
  products: [],
  users: [],
  notifications: [],
  settings: null,
  inventory: [],
  audit: [],
};
const adminNav = [
  ["dashboard", "Overview", LayoutDashboard],
  ["debts", "Borrowing requests", ClipboardList],
  ["installments", "Installments", Wallet],
  ["customers", "Customers", Users],
  ["products", "Products & stock", Package],
  ["payments", "Payment history", History],
  ["reports", "Reports", FileBarChart],
  ["notifications", "Notifications", Bell],
  ["users", "Accounts", ShieldCheck],
  ["settings", "Settings", Settings],
  ["audit", "Audit log", History],
  ["profile", "My account", UserRound],
];
const customerNav = [
  ["dashboard", "Overview", LayoutDashboard],
  ["debts", "My borrowing", ClipboardList],
  ["installments", "My installments", Wallet],
  ["products", "Products", Package],
  ["payments", "Payment history", History],
  ["notifications", "Notifications", Bell],
  ["profile", "My account", UserRound],
];
function App() {
  const [user, setUser] = useState(null),
    [checking, setChecking] = useState(true),
    [data, setData] = useState(initial),
    [page, setPage] = useState("dashboard"),
    [busy, setBusy] = useState(false),
    [loading, setLoading] = useState(false),
    [error, setError] = useState(""),
    [notice, setNotice] = useState(""),
    [modal, setModal] = useState(null),
    [search, setSearch] = useState(""),
    [filter, setFilter] = useState("all"),
    [customerFilter, setCustomerFilter] = useState("all"),
    [mobile, setMobile] = useState(false);
  const [scheduleCustomer, setScheduleCustomer] = useState(null);
  const admin = user?.role === "admin";
  const session = useRef(0);
  const mutation = useRef(false);
  useEffect(() => {
    localStorage.removeItem("debtlisto_token");
    localStorage.removeItem("debtlisto_user");
    api
      .get("/auth/me")
      .then((r) => setUser(r.data))
      .catch(() => {})
      .finally(() => setChecking(false));
  }, []);
  async function load(u = user) {
    if (!u) return;
    const gen = ++session.current;
    setLoading(true);
    setError("");
    try {
      const names = [
        "debts",
        "installments",
        "payments",
        "products",
        "notifications",
        "settings",
        ...(u.role === "admin"
          ? ["customers", "users", "inventory", "audit"]
          : []),
      ];
      const result = { ...initial };
      for (const name of names) {
        result[name] = (await api.get("/" + name)).data;
        if (gen !== session.current) return;
      }
      setData(result);
    } catch (e) {
      if (gen !== session.current) return;
      if (e.response?.status === 401) {
        setUser(null);
        setData(initial);
      }
      setError(errorOf(e));
    } finally {
      if (gen === session.current) setLoading(false);
    }
  }
  useEffect(() => {
    if (user) load(user);
  }, [user?.id]);
  useEffect(() => {
    setSearch("");
    setFilter("all");
    setCustomerFilter("all");
    setScheduleCustomer(null);
    setMobile(false);
  }, [page]);
  async function act(fn, message = "Changes saved.", close = true) {
    if (mutation.current) return false;
    mutation.current = true;
    setBusy(true);
    setError("");
    setNotice("");
    try {
      await fn();
      if (close) setModal(null);
      setNotice(message);
      await load();
      return true;
    } catch (e) {
      setError(errorOf(e));
      if (e.response?.status === 401) {
        setModal(null);
        setUser(null);
        setData(initial);
      }
      return false;
    } finally {
      mutation.current = false;
      setBusy(false);
    }
  }
  async function logout() {
    try {
      await api.post("/auth/logout", {});
      session.current++;
      setLoading(false);
      setModal(null);
      setData(initial);
      setUser(null);
      setPage("dashboard");
      setNotice("");
      setError("");
    } catch (e) {
      setError(errorOf(e));
    }
  }
  const go = (p) => {
    setPage(p);
    setModal(null);
  };
  const matches = (x) =>
    !search || JSON.stringify(x).toLowerCase().includes(search.toLowerCase());
  const customerMatches = (x) =>
    customerFilter === "all" || String(x.customer_id) === customerFilter;
  const filtered = (a) =>
    a.filter(
      (x) =>
        matches(x) &&
        customerMatches(x) &&
        (filter === "all" || x.status === filter || x.kind === filter),
    );
  const openReceipt = async (id) => {
    try {
      setError("");
      const r = await api.get("/payments/" + id);
      setModal({ type: "receipt", record: r.data });
    } catch (e) {
      setError(errorOf(e));
    }
  };
  if (checking) return <div className="center">Connecting to DebtListo…</div>;
  if (!user)
    return (
      <Auth
        onLogin={(u) => {
          setError("");
          setNotice("");
          setUser(u);
          setPage("dashboard");
        }}
      />
    );
  const nav = admin ? adminNav : customerNav;
  const activeList = admin
    ? activeCustomers(data.customers, data.debts, data.installments)
    : [];
  const selectedCustomer = data.customers.find(
    (c) => String(c.id) === String(scheduleCustomer),
  );
  const schedules =
    scheduleCustomer !== null
      ? customerSchedules(scheduleCustomer, data.debts, data.installments)
      : [];
  const openSchedule = (cid) => {
    setScheduleCustomer(cid);
    setSearch("");
    setFilter("all");
    setCustomerFilter("all");
  };
  const changePhoto = (photo) =>
    act(
      async () => {
        const { data: result } = await api.put("/profile/photo", { photo });
        setUser((u) => ({ ...u, photo_version: result.photo_version }));
      },
      "Profile picture updated.",
      false,
    );
  const toolbar = (statuses = [], withCustomer = true) => (
    <div className="toolbar">
      <Field
        label="Search"
        value={search}
        onChange={(e) => setSearch(e.target.value)}
        placeholder="Search records…"
      />
      {statuses.length > 0 && (
        <Select
          label="Filter"
          value={filter}
          onChange={(e) => setFilter(e.target.value)}
        >
          <option value="all">All</option>
          {statuses.map((s) => (
            <option key={s}>{s}</option>
          ))}
        </Select>
      )}
      {admin && withCustomer && (
        <Select
          label="Customer"
          value={customerFilter}
          onChange={(e) => setCustomerFilter(e.target.value)}
        >
          <option value="all">All customers</option>
          {data.customers.map((c) => (
            <option key={c.id} value={c.id}>
              {c.full_name}
            </option>
          ))}
        </Select>
      )}
    </div>
  );
  const debtCols = [
    ["id", "Debt", (r) => `#${r.id}`],
    ["full_name", "Customer"],
    [
      "description",
      "Description",
      (r) => (
        <>
          {r.description}
          {r.items?.map((i) => (
            <small className="block" key={i.product_id}>
              {i.quantity} × {i.product_name} ({money(i.unit_cents)})
            </small>
          ))}
        </>
      ),
    ],
    ["kind", "Type"],
    ["principal_cents", "Principal", (r) => money(r.principal_cents)],
    ["rate_bps", "Interest", (r) => `${r.rate_bps / 100}%`],
    ["months", "Term", (r) => `${r.months} mo`],
    [
      "total",
      "Total",
      (r) => money(number(r.principal_cents) + number(r.interest_cents)),
    ],
    ["balance_cents", "Outstanding", (r) => money(r.balance_cents)],
    ["status", "Status", (r) => <Status value={r.status} />],
    [
      "actions",
      "Details",
      (r) => (
        <Button secondary onClick={() => setModal({ type: "debt", record: r })}>
          View
        </Button>
      ),
    ],
  ];
  const installmentCols = [
    ["debt_id", "Debt", (r) => `#${r.debt_id}`],
    ["full_name", "Customer"],
    ["number", "No."],
    ["due_date", "Due date"],
    [
      "base",
      "Installment",
      (r) => money(number(r.principal_cents) + number(r.interest_cents)),
    ],
    ["penalty_cents", "Penalty", (r) => money(r.penalty_cents)],
    [
      "total",
      "Total due",
      (r) =>
        money(
          number(r.principal_cents) +
            number(r.interest_cents) +
            number(r.penalty_cents),
        ),
    ],
    [
      "paid",
      "Paid",
      (r) =>
        money(
          number(r.principal_paid) +
            number(r.interest_paid) +
            number(r.penalty_paid),
        ),
    ],
    ["last_paid_date", "Payment date"],
    ["balance_cents", "Remaining", (r) => money(r.balance_cents)],
    ["status", "Status", (r) => <Status value={r.status} />],
    ...(admin
      ? [
          [
            "actions",
            "Action",
            (r) => (
              <div className="inline-actions">
                {r.balance_cents > 0 && (
                  <Button
                    secondary
                    onClick={() =>
                      setModal({
                        type: "payment",
                        customer: r.customer_id,
                        target: r.id,
                      })
                    }
                  >
                    Mark as paid
                  </Button>
                )}
                {r.penalty_assessed && r.penalty_cents > r.penalty_paid && (
                  <Button
                    secondary
                    onClick={() => setModal({ type: "penalty", record: r })}
                  >
                    Adjust penalty
                  </Button>
                )}
              </div>
            ),
          ],
        ]
      : []),
  ];
  const paymentCols = [
    ["reference", "Reference"],
    ["full_name", "Customer"],
    ["payment_date", "Date"],
    ["method", "Method"],
    ["amount_cents", "Amount", (r) => money(r.amount_cents)],
    [
      "reversed_at",
      "Status",
      (r) => <Status value={r.reversed_at ? "Reversed" : "Confirmed"} />,
    ],
    [
      "actions",
      "Receipt",
      (r) => (
        <Button secondary onClick={() => openReceipt(r.id)}>
          View receipt
        </Button>
      ),
    ],
  ];
  return (
    <div className="layout">
      {/* Sidebar navigation */}
      <aside className={mobile ? "sidebar open" : "sidebar"}>
        <div className="brand">
          <Store size={29} />
          <div>
            <b>DebtListo</b>
            <small>Debt & installment system</small>
          </div>
        </div>
        <nav>
          {nav.map(([p, l, Icon]) => (
            <button
              key={p}
              className={page === p ? "nav active" : "nav"}
              onClick={() => go(p)}
            >
              <Icon size={19} />
              {l}
              {p === "notifications" &&
                !admin &&
                data.notifications.some((n) => !n.read_at) && (
                  <span className="dot" />
                )}
            </button>
          ))}
        </nav>
        <div className="side-bottom">
          <small>{admin ? "Administrator" : "Customer portal"}</small>
          <button
            type="button"
            className="account-identity"
            onClick={() => go("profile")}
          >
            {!admin && (
              <Photo
                src={profilePhoto(user)}
                avatar
                alt="Your profile picture"
              />
            )}
            <b>{user.full_name || user.username}</b>
          </button>
          <button className="nav" onClick={logout}>
            <LogOut size={18} /> Sign out
          </button>
        </div>
      </aside>

      {/* Main content area */}
      <main>
        <header className="topbar">
          <button
            className="mobile-menu"
            aria-label="Open navigation"
            onClick={() => setMobile(!mobile)}
          >
            <Menu />
          </button>
          <div>
            <div className="eyebrow">
              {admin ? "ADMIN WORKSPACE" : "CUSTOMER PORTAL"}
            </div>
            <h1>{nav.find((n) => n[0] === page)?.[1]}</h1>
          </div>
          <Button secondary disabled={loading || busy} onClick={() => load()}>
            <RefreshCw size={16} /> {loading ? "Refreshing…" : "Refresh"}
          </Button>
        </header>

        {/* Alerts, loading indicator, and page content */}
        <div className="content">
          {error && (
            <div role="alert" className="alert error">
              {error}
              <button aria-label="Dismiss error" onClick={() => setError("")}>
                ×
              </button>
            </div>
          )}

          {notice && (
            <div role="status" className="alert success">
              {notice}
              <button aria-label="Dismiss notice" onClick={() => setNotice("")}>
                ×
              </button>
            </div>
          )}

          {loading && (
            <p className="loading" role="status">
              Loading latest records…
            </p>
          )}

          {page === "dashboard" && (
            <Dashboard
              data={data}
              admin={admin}
              go={go}
              start={() => setModal({ type: "borrow" })}
              openReceipt={openReceipt}
            />
          )}

          {page === "debts" && (
            <Section
              title={admin ? "Borrowing ledger" : "My borrowing agreements"}
              subtitle="Review requests, approvals, releases, and completed debts."
              action={
                <Button onClick={() => setModal({ type: "borrow" })}>
                  + New borrowing
                </Button>
              }
            >
              {toolbar([
                "requested",
                "approved",
                "rejected",
                "active",
                "completed",
                "cash",
                "product",
                "legacy",
              ])}
              <Table columns={debtCols} rows={filtered(data.debts)} />
            </Section>
          )}

          {/* Installments page with conditional rendering for admin and customer views */}
          {page === "installments" &&
            (admin ? (
              scheduleCustomer === null ? (
                <Section
                  title="Customers with active installment plans"
                  subtitle="Select a customer to view their individual schedules and record verified payments."
                >
                  {toolbar([], false)}
                  <Table
                    rows={activeList.filter(matches)}
                    empty="No customers with active installment plans."
                    columns={[
                      ["full_name", "Customer"],
                      ["contact_number", "Contact"],
                      ["plan_count", "Active plans"],
                      ["unpaid_count", "Unpaid installments"],
                      ["overdue_count", "Overdue"],
                      ["next_due", "Earliest unpaid due date"],
                      [
                        "balance_cents",
                        "Outstanding",
                        (r) => money(r.balance_cents),
                      ],
                      [
                        "actions",
                        "Action",
                        (r) => (
                          <Button onClick={() => openSchedule(r.id)}>
                            View installments
                          </Button>
                        ),
                      ],
                    ]}
                  />
                </Section>
              ) : (
                <>
                  <Section
                    title={
                      selectedCustomer?.full_name ||
                      "Customer installment schedules"
                    }
                    subtitle="Each agreement has its own schedule. Earlier unpaid installments must be settled first."
                    action={
                      <Button secondary onClick={() => openSchedule(null)}>
                        ← All active customers
                      </Button>
                    }
                  >
                    <div className="stats">
                      <Stat
                        label="Active plans"
                        value={
                          schedules.filter((d) => d.status === "active").length
                        }
                      />
                      <Stat
                        label="Outstanding"
                        value={money(total(schedules, "balance_cents"))}
                      />
                      <Stat
                        label="Overdue installments"
                        value={
                          schedules
                            .flatMap((d) => d.schedule)
                            .filter((i) => i.status === "Overdue").length
                        }
                      />
                    </div>
                    <div className="actions">
                      <Button
                        disabled={
                          busy || !schedules.some((d) => d.status === "active")
                        }
                        onClick={() =>
                          setModal({
                            type: "payment",
                            customer: scheduleCustomer,
                          })
                        }
                      >
                        Record / advance payment
                      </Button>
                    </div>
                    {toolbar(
                      [
                        "Upcoming",
                        "Pending",
                        "Partially Paid",
                        "Paid",
                        "Overdue",
                        "Paid in Advance",
                      ],
                      false,
                    )}
                    <p className="hint">
                      Mark as paid opens the verified payment form. When an
                      earlier installment remains unpaid, it is included
                      automatically; review the selected amount before
                      confirmation.
                    </p>
                  </Section>
                  {schedules.map((d) => (
                    <Section
                      key={d.id}
                      title={`Debt #${d.id} · ${d.description || d.kind}`}
                      subtitle={`${d.months} month(s) · ${money(d.balance_cents)} outstanding`}
                      action={<Status value={d.status} />}
                    >
                      <Table
                        columns={installmentCols.filter(
                          (c) => !["debt_id", "full_name"].includes(c[0]),
                        )}
                        rows={filtered(d.schedule)}
                      />
                    </Section>
                  ))}
                  {!schedules.length && (
                    <p className="empty">No installment schedules found.</p>
                  )}
                </>
              )
            ) : (
              <Section
                title="My monthly payment schedules"
                subtitle="View your installment status and remaining balances. Only an administrator can confirm payments."
              >
                {toolbar([
                  "Upcoming",
                  "Pending",
                  "Partially Paid",
                  "Paid",
                  "Overdue",
                  "Paid in Advance",
                ])}
                <Table
                  columns={installmentCols}
                  rows={filtered(data.installments)}
                />
              </Section>
            ))}

          {/* Customers page with conditional rendering for admin view */}
          {page === "customers" && admin && (
            <Section
              title="Customer directory"
              subtitle="Review credit limits, open obligations and customer profiles."
              action={
                <Button onClick={() => setModal({ type: "customer" })}>
                  + Add customer
                </Button>
              }
            >
              {toolbar([], false)}
              <Table
                rows={data.customers.filter(matches)}
                columns={[
                  [
                    "full_name",
                    "Name",
                    (r) => (
                      <span className="detail-heading">
                        <Photo
                          src={customerPhoto(r)}
                          avatar
                          alt={`Profile picture of ${r.full_name}`}
                        />
                        <span>{r.full_name}</span>
                      </span>
                    ),
                  ],
                  ["contact_number", "Contact"],
                  ["address", "Address"],
                  [
                    "limit_cents",
                    "Credit limit",
                    (r) =>
                      r.limit_cents == null
                        ? "Unlimited"
                        : money(r.limit_cents),
                  ],
                  [
                    "balance_cents",
                    "Outstanding",
                    (r) => money(r.balance_cents),
                  ],
                  ["active_count", "Active"],
                  ["completed_count", "Completed"],
                  ["overdue_count", "Overdue"],
                  [
                    "account_status",
                    "Account",
                    (r) => <Status value={r.account_status || "No login"} />,
                  ],
                  [
                    "actions",
                    "Actions",
                    (r) => (
                      <div className="inline-actions">
                        <Button
                          secondary
                          onClick={() =>
                            setModal({ type: "customerDetail", record: r })
                          }
                        >
                          Profile
                        </Button>
                        <Button
                          secondary
                          onClick={() =>
                            setModal({ type: "customer", record: r })
                          }
                        >
                          Edit
                        </Button>
                      </div>
                    ),
                  ],
                ]}
              />
            </Section>
          )}

          {/* Products page with conditional rendering for admin view */}
          {page === "products" && (
            <>
              <Section
                title="Product catalog"
                subtitle="Product prices are captured in borrowing agreements; stock is deducted at release."
                action={
                  admin && (
                    <Button onClick={() => setModal({ type: "product" })}>
                      + Add product
                    </Button>
                  )
                }
              >
                {toolbar([], false)}
                <Table
                  rows={data.products.filter(matches)}
                  columns={[
                    [
                      "name",
                      "Product",
                      (r) => (
                        <span className="product-name">
                          <Photo src={productPhoto(r)} alt={r.name} />
                          <span>{r.name}</span>
                        </span>
                      ),
                    ],
                    ["category", "Category"],
                    ["description", "Description"],
                    ["price_cents", "Price", (r) => money(r.price_cents)],
                    ["stock", "Stock"],
                    [
                      "available",
                      "Availability",
                      (r) => (
                        <Status
                          value={r.available ? "Available" : "Unavailable"}
                        />
                      ),
                    ],
                    [
                      "eligible",
                      "Credit eligible",
                      (r) => (r.eligible ? "Yes" : "No"),
                    ],
                    ...(admin
                      ? [
                          [
                            "actions",
                            "Actions",
                            (r) => (
                              <div className="inline-actions">
                                <Button
                                  secondary
                                  onClick={() =>
                                    setModal({ type: "product", record: r })
                                  }
                                >
                                  Edit
                                </Button>
                                <Button
                                  secondary
                                  onClick={() =>
                                    setModal({ type: "stock", record: r })
                                  }
                                >
                                  Adjust stock
                                </Button>
                              </div>
                            ),
                          ],
                        ]
                      : []),
                  ]}
                />
              </Section>
              {admin && (
                <Section title="Inventory history">
                  <Table
                    rows={data.inventory}
                    columns={[
                      ["created_at", "Date"],
                      ["name", "Product"],
                      ["delta", "Quantity change"],
                      ["debt_id", "Debt ID"],
                      ["reason", "Reason"],
                    ]}
                  />
                </Section>
              )}
            </>
          )}

          {/* Payments page with conditional rendering for admin view */}
          {page === "payments" && (
            <Section
              title="Payment transactions"
              subtitle="Confirmed payments are permanent records. Reversals retain their audit trail."
              action={
                admin && (
                  <Button onClick={() => setModal({ type: "payment" })}>
                    Record payment
                  </Button>
                )
              }
            >
              {toolbar()}
              <Table rows={filtered(data.payments)} columns={paymentCols} />
            </Section>
          )}
          {page === "reports" && admin && <Reports data={data} />}
          {page === "notifications" && (
            <Section
              title="Notifications"
              subtitle="Payment reminders and borrowing updates."
            >
              <div className="notification-list">
                {data.notifications.length === 0 && (
                  <p className="empty">No notifications.</p>
                )}
                {data.notifications.map((n) => (
                  <div className="notification" key={n.id}>
                    <Bell size={19} />
                    <div>
                      <b>
                        {admin
                          ? n.full_name
                          : n.read_at
                            ? "Read"
                            : "New notification"}
                      </b>
                      <p>{n.message}</p>
                      <small>{n.created_at}</small>
                    </div>
                    {!admin && !n.read_at && (
                      <Button
                        secondary
                        disabled={busy}
                        onClick={() =>
                          act(
                            () =>
                              api.post("/notifications/" + n.id + "/read", {}),
                            "Notification marked as read.",
                            false,
                          )
                        }
                      >
                        Mark read
                      </Button>
                    )}
                  </div>
                ))}
              </div>
            </Section>
          )}

          {/* Users page with conditional rendering for admin view */}
          {page === "users" && admin && (
            <Section
              title="Account management"
              subtitle="Activate registered customers or revoke their access."
            >
              {toolbar([], false)}
              <Table
                rows={data.users.filter(matches)}
                columns={[
                  ["username", "Username"],
                  ["full_name", "Customer"],
                  ["role", "Role"],
                  ["status", "Status", (r) => <Status value={r.status} />],
                  ["created_at", "Created"],
                  [
                    "actions",
                    "Change status",
                    (r) =>
                      r.role === "customer" && (
                        <select
                          aria-label={"Status for " + r.username}
                          value={r.status}
                          disabled={busy}
                          onChange={(e) => {
                            const value = e.target.value;
                            if (
                              confirm("Change account status to " + value + "?")
                            )
                              act(() =>
                                api.put("/users/" + r.id + "/status", {
                                  status: value,
                                }),
                              );
                          }}
                        >
                          {["pending", "active", "inactive"].map((s) => (
                            <option key={s}>{s}</option>
                          ))}
                        </select>
                      ),
                  ],
                ]}
              />
            </Section>
          )}

          {/* Settings page with conditional rendering for admin view */}
          {page === "settings" && admin && data.settings && (
            <SettingsForm
              key={data.settings.version}
              settings={data.settings}
              busy={busy}
              save={(b) =>
                act(
                  () => api.put("/settings", b),
                  "Settings saved. Existing agreements are unchanged.",
                  false,
                )
              }
            />
          )}

          {/* Audit trail page with conditional rendering for admin view */}
          {page === "audit" && admin && (
            <Section
              title="Audit trail"
              subtitle="Latest 1,000 recorded events."
            >
              {toolbar([], false)}
              <Table
                rows={data.audit.filter(matches)}
                columns={[
                  ["created_at", "Time"],
                  ["username", "Actor", (r) => r.username || "System"],
                  ["action", "Event"],
                  ["entity_id", "Entity"],
                  [
                    "details",
                    "Details",
                    (r) => (
                      <details>
                        <summary>View details</summary>
                        <pre>
                          {JSON.stringify(
                            typeof r.details === "string"
                              ? JSON.parse(r.details)
                              : r.details,
                            null,
                            2,
                          )}
                        </pre>
                      </details>
                    ),
                  ],
                ]}
              />
            </Section>
          )}

          {/* Profile page with conditional rendering for admin and customer views */}
          {page === "profile" && (
            <Profile
              user={user}
              busy={busy}
              savePhoto={changePhoto}
              save={(b) =>
                act(async () => {
                  await api.post("/auth/password", b);
                  session.current++;
                  setUser(null);
                  setData(initial);
                }, "Password changed.")
              }
            />
          )}
        </div>
      </main>

      {/* Modal dialogs for various actions */}
      {modal && (
        <Modal
          title={
            {
              borrow: "New borrowing request",
              debt: "Borrowing agreement",
              payment: "Confirm manual payment",
              receipt: "Payment receipt",
              customer: "Customer profile",
              customerDetail: "Customer overview",
              product: "Product details",
              stock: "Adjust stock",
              penalty: "Penalty adjustment",
            }[modal.type]
          }
          close={() => !busy && setModal(null)}
          wide={[
            "borrow",
            "payment",
            "debt",
            "receipt",
            "customerDetail",
          ].includes(modal.type)}
        >
          {error && (
            <div role="alert" className="alert error">
              {error}
            </div>
          )}
          {modal.type === "borrow" && (
            <Borrow
              data={data}
              admin={admin}
              busy={busy}
              save={(b) =>
                act(() => api.post("/debts", b), "Borrowing request submitted.")
              }
            />
          )}
          {modal.type === "debt" && (
            <DebtDetail
              record={modal.record}
              installments={data.installments.filter(
                (i) => i.debt_id === modal.record.id,
              )}
              customer={data.customers.find(
                (c) => c.id === modal.record.customer_id,
              )}
              admin={admin}
              busy={busy}
              act={act}
            />
          )}
          {modal.type === "payment" && (
            <Payment
              data={data}
              customer={modal.customer}
              target={modal.target}
              busy={busy}
              save={(b) =>
                act(
                  () => api.post("/payments", b),
                  "Payment confirmed. Receipt available in Payment history.",
                )
              }
            />
          )}
          {modal.type === "receipt" && (
            <Receipt
              record={modal.record}
              admin={admin}
              busy={busy}
              act={act}
            />
          )}
          {modal.type === "customer" && (
            <CustomerForm
              record={modal.record}
              busy={busy}
              save={(b) =>
                act(() =>
                  modal.record
                    ? api.put("/customers/" + modal.record.id, b)
                    : api.post("/customers", b),
                )
              }
            />
          )}
          {modal.type === "customerDetail" && (
            <>
              <div className="stats">
                <Stat
                  label="Outstanding"
                  value={money(modal.record.balance_cents)}
                />
                <Stat
                  label="Credit limit"
                  value={
                    modal.record.limit_cents == null
                      ? "Unlimited"
                      : money(modal.record.limit_cents)
                  }
                />
                <Stat
                  label="Overdue installments"
                  value={modal.record.overdue_count}
                />
              </div>
              <div className="detail-heading">
                <Photo
                  src={customerPhoto(modal.record)}
                  avatar
                  large
                  alt={`Profile picture of ${modal.record.full_name}`}
                />
                <div>
                  <h3>{modal.record.full_name}</h3>
                  <p>{modal.record.contact_number || "No contact"}</p>
                  <p>{modal.record.address || "No address"}</p>
                </div>
              </div>
              <h3>Borrowing history</h3>
              <Table
                columns={debtCols.filter((c) => c[0] !== "actions")}
                rows={data.debts.filter(
                  (r) => r.customer_id === modal.record.id,
                )}
              />
              <h3>Installments</h3>
              <Table
                columns={installmentCols.filter((c) => c[0] !== "actions")}
                rows={data.installments.filter(
                  (r) => r.customer_id === modal.record.id,
                )}
              />
              <h3>Payments</h3>
              <Table
                columns={paymentCols.filter((c) => c[0] !== "actions")}
                rows={data.payments.filter(
                  (r) => r.customer_id === modal.record.id,
                )}
              />
            </>
          )}
          {modal.type === "product" && (
            <ProductForm
              record={modal.record}
              busy={busy}
              save={(b) =>
                act(() =>
                  modal.record
                    ? api.put("/products/" + modal.record.id, b)
                    : api.post("/products", b),
                )
              }
            />
          )}
          {modal.type === "stock" && (
            <ReasonForm
              label="Quantity change (negative to deduct)"
              initial=""
              numeric="integer"
              busy={busy}
              save={(delta, reason) =>
                act(() =>
                  api.post("/products/" + modal.record.id + "/stock", {
                    delta,
                    reason,
                    confirm: true,
                  }),
                )
              }
            />
          )}
          {modal.type === "penalty" && (
            <ReasonForm
              label="New penalty amount (PHP)"
              initial={peso(modal.record.penalty_cents)}
              numeric="money"
              busy={busy}
              save={(amount, reason) =>
                act(() =>
                  api.post("/installments/" + modal.record.id + "/penalty", {
                    amount,
                    reason,
                    confirm: true,
                  }),
                )
              }
            />
          )}
        </Modal>
      )}
    </div>
  );
}
export default App;
