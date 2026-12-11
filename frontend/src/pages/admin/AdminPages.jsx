import { relativeTime } from "../../utils/relativeTime";
import { useEffect, useMemo, useState } from "react";
import { Link, useNavigate, useSearchParams } from "react-router-dom";
import {
  AlertCircle,
  Building2,
  CalendarDays,
  ChevronLeft,
  ChevronRight,
  CircleCheck,
  Clock3,
  CreditCard,
  Eye,
  Check,
  X,
  Ban,
  RotateCcw,
  Search,
  Bell,
  Mail,
  MapPin,
  Phone,
  ShieldCheck,
  Save,
  Scissors,
  Star,
  Store,
  Trash2,
  UserRound,
  Users,
  ExternalLink,
} from "lucide-react";
import { useOwner } from "../../hooks/useOwnerStore";
import { api } from "../../services/api";
import {
  PageHead,
  StatusBadge,
  Badge,
  Modal,
  Empty,
} from "../../components/common/ui";
import { notifyError, notifySuccess } from "../../utils/toast";

const fmtStatus = (s) =>
  ({
    pending: "Pending",
    approved: "Approved",
    rejected: "Rejected",
    suspended: "Suspended",
  })[s] || s;
const ADMIN_SHOPS_PAGE_SIZE = 10;

function Table({ children }) {
  return (
    <div className="overflow-x-auto border-y border-khaki">
      <table className="w-full text-sm">{children}</table>
    </div>
  );
}
function Th({ children }) {
  return (
    <th className="text-left label py-3 px-3 whitespace-nowrap">{children}</th>
  );
}
function Td({ children }) {
  return (
    <td className="py-3 px-3 border-t border-khaki align-top">{children}</td>
  );
}

export function AdminDashboard() {
  const { shops, adminData, removeNotification, serverUsers } = useOwner();
  const payments = shops.flatMap((s) => s.payments || []);
  const pending = shops.filter((s) => s.status === "pending").length;
  const active = shops.filter(
    (s) => s.status === "approved" && s.active,
  ).length;
  const successful = payments
    .filter((p) => p.status === "Successful")
    .reduce((n, p) => n + p.amount, 0);
  const stats = [
    { label: "Total shops", value: shops.length, Icon: Store, tone: "gold" },
    {
      label: "Pending approvals",
      value: pending,
      Icon: Clock3,
      tone: "amber",
    },
    { label: "Active shops", value: active, Icon: CircleCheck, tone: "green" },
    {
      label: "Successful payments",
      value: "₹" + successful,
      Icon: CreditCard,
      tone: "brown",
    },
  ];
  return (
    <div className="admin-dashboard-page">
      <header className="admin-dashboard-hero">
        <div>
          <p className="label">ADMIN CONTROL CENTER</p>
          <h1>Platform overview</h1>
          <p>Monitor shop activity, review submissions and track payments.</p>
        </div>
        <span className="admin-dashboard-hero-mark">
          <Building2 size={26} />
        </span>
      </header>
      <dl className="admin-kpi-grid">
        {stats.map(({ label, value, Icon, tone }) => (
          <div className={`admin-kpi-card tone-${tone}`} key={label}>
            <dt>
              <span className="admin-kpi-icon"><Icon size={19} /></span>
              {label}
            </dt>
            <dd>{value}</dd>
          </div>
        ))}
      </dl>
      <div className="admin-dashboard-grid">
        <section className="admin-dashboard-panel admin-approval-panel">
          <div className="admin-panel-heading">
            <div>
              <p className="label">Requires attention</p>
              <h2>Approval queue</h2>
            </div>
            {pending > 0 && <span className="admin-panel-count">{pending}</span>}
          </div>
          {shops
            .filter((s) => s.status === "pending")
            .slice(0, 4)
            .map((s) => {
              const owner = serverUsers.find((user) => user.id === s.ownerId);
              return (
                <Link
                  key={s.id}
                  to={`/admin/approvals?shopId=${encodeURIComponent(s.id)}`}
                  className="admin-pending-card"
                >
                  <span className="admin-pending-icon"><Store size={17} /></span>
                  <span className="admin-pending-copy">
                    <strong>{s.name}</strong>
                    <span>{owner?.name || "Owner submission"}</span>
                    <small>{s.address}</small>
                  </span>
                  <StatusBadge s="Pending" />
                </Link>
              );
            })}
          {!pending && (
            <div className="admin-empty-state">
              <span><CircleCheck size={20} /></span>
              <strong>Queue is clear</strong>
              <p>No shops are awaiting review.</p>
            </div>
          )}
          <Link
            to="/admin/approvals"
            className="admin-panel-link"
          >
            Review submissions <ChevronRight size={16} />
          </Link>
        </section>
        <section className="admin-dashboard-panel">
          <div className="admin-panel-heading">
            <div>
              <p className="label">Latest activity</p>
              <h2>Recent payments</h2>
            </div>
            <span className="admin-panel-heading-icon"><CreditCard size={18} /></span>
          </div>
          {payments.slice(0, 5).map((p) => (
            <div
              key={p.id}
              className="admin-payment-row"
            >
              <span className="admin-payment-avatar"><UserRound size={16} /></span>
              <span className="admin-payment-copy">
                <strong>{p.customer || "Customer"}</strong>
                <small>{p.id}</small>
              </span>
              <span className="admin-payment-meta">
                <strong>₹{p.amount}</strong>
                <StatusBadge s={p.status} />
              </span>
            </div>
          ))}
          {!payments.length && (
            <div className="admin-empty-state">
              <span><CreditCard size={20} /></span>
              <strong>No payments yet</strong>
              <p>Completed transactions will appear here.</p>
            </div>
          )}
        </section>
        <section className="admin-dashboard-panel">
          <div className="admin-panel-heading">
            <div>
              <p className="label">System updates</p>
              <h2>Platform alerts</h2>
            </div>
            <span className="admin-panel-heading-icon"><Bell size={18} /></span>
          </div>
          {!adminData.notifications.length ? (
            <div className="admin-empty-state">
              <span><Bell size={20} /></span>
              <strong>All quiet</strong>
              <p>There are no platform alerts right now.</p>
            </div>
          ) : (
            adminData.notifications.map((n) => (
              <div
                key={n.id}
                className="admin-alert-row"
              >
                <span className="admin-alert-icon"><AlertCircle size={16} /></span>
                <span className="admin-alert-copy">
                  <span>{n.text}</span>
                  <small>{relativeTime(n.createdAt || n.time)}</small>
                </span>
                <button
                  type="button"
                  className="admin-icon-action"
                  title="Delete notification"
                  aria-label="Delete notification"
                  onClick={() => removeNotification(n.id)}
                >
                  <Trash2 size={15} />
                </button>
              </div>
            ))
          )}
        </section>
      </div>
    </div>
  );
}

export function ShopApprovals() {
  const { shops, adminUpdateShop, serverUsers } = useOwner();
  const [selected, setSelected] = useState(null);
  const [reason, setReason] = useState("");
  const [busy, setBusy] = useState(false);
  const [searchParams] = useSearchParams();
  const navigate = useNavigate();
  const pending = shops.filter((s) => s.status === "pending");
  const reviewId = searchParams.get("shopId");
  const reviewShop = reviewId ? shops.find((s) => s.id === reviewId) : null;
  useEffect(() => {
    if (reviewShop) setSelected(reviewShop);
  }, [reviewShop]);
  const closeModal = (force = false) => {
    if (busy && !force) return;
    setSelected(null);
    setReason("");
    if (reviewId) navigate("/admin/approvals", { replace: true });
  };
  const decide = async (status) => {
    if (status === "rejected" && !reason.trim()) return;
    setBusy(true);
    try {
      await adminUpdateShop(selected.id, {
        status,
        rejection: status === "rejected" ? reason.trim() : "",
        approved: status === "approved",
        active: status === "approved",
      });
      notifySuccess(
        status === "approved"
          ? `${selected.name} approved.`
          : `${selected.name} rejected.`,
      );
      closeModal(true);
    } catch (e) {
      if (!e?.response) notifyError(e.message);
    } finally {
      setBusy(false);
    }
  };
  return (
    <div className="admin-approvals-page">
      <PageHead
        title="Shop Approvals"
        sub="Review the complete Owner submission before changing its platform status."
      />
      {!pending.length ? (
        <Empty
          title="Approval queue is clear"
          text="New Owner submissions will appear here."
        />
      ) : (
        <div className="admin-approval-list">
          {pending.map((s) => {
            const owner = serverUsers.find((user) => user.id === s.ownerId);
            return (
              <article key={s.id} className="admin-approval-card">
                <div className="admin-approval-card-main">
                  <div className="admin-approval-title">
                    <span className="admin-approval-shop-icon"><Store size={20} /></span>
                    <div>
                      <div className="admin-approval-name-line">
                        <h2>{s.name}</h2>
                        <StatusBadge s="Pending" />
                      </div>
                      <p className="admin-approval-id">Submission · {s.id}</p>
                    </div>
                  </div>
                  <div className="admin-approval-details">
                    <span><UserRound size={15} /> {owner?.name || "Owner details unavailable"}</span>
                    {owner?.email && <span><Mail size={15} /> {owner.email}</span>}
                    {s.contact && <span><Phone size={15} /> {s.contact}</span>}
                    {s.address && <span><MapPin size={15} /> {s.address}</span>}
                  </div>
                  {s.description && (
                    <p className="admin-approval-description">{s.description}</p>
                  )}
                </div>
                <button
                  type="button"
                  className="btn admin-approval-view"
                  onClick={() => setSelected(s)}
                >
                  <Eye size={16} />
                  View complete submission
                </button>
              </article>
            );
          })}
        </div>
      )}
      {selected && (
        <Modal
          title={selected.name}
          subtitle="Review the shop details and approval status."
          size="large"
          onClose={closeModal}
          actions={
            <>
              {selected.status === "pending" && (
                <button
                  className="btn-ghost"
                  disabled={busy}
                  onClick={() => decide("rejected")}
                >
                  <X size={15} />
                  Reject
                </button>
              )}
              {selected.status !== "approved" && (
                <button
                  className="btn"
                  disabled={busy}
                  onClick={() => decide("approved")}
                >
                  <Check size={15} />
                  {busy
                    ? "Saving..."
                    : selected.status === "suspended"
                      ? "Reactivate"
                      : "Approve"}
                </button>
              )}
            </>
          }
        >
          <div className="admin-review-content text-sm">
            <section className="admin-review-section">
              <h3><UserRound size={17} /> Owner & account</h3>
              <div className="admin-review-detail-grid">
                <div>
                  <span className="label">Owner</span>
                  <p>
                    {serverUsers.find((u) => u.id === selected.ownerId)?.name ||
                      selected.ownerId ||
                      "-"}
                  </p>
                </div>
                <div>
                  <span className="label">Owner email</span>
                  <p>
                    {serverUsers.find((u) => u.id === selected.ownerId)?.email ||
                      "-"}
                  </p>
                </div>
                <div>
                  <span className="label">Shop contact</span>
                  <p>{selected.contact || "-"}</p>
                </div>
                <div>
                  <span className="label">Shop login email</span>
                  <p>{selected.loginEmail || "Not configured"}</p>
                </div>
              </div>
            </section>
            <section className="admin-review-section">
              <h3><MapPin size={17} /> Shop location & hours</h3>
              <div className="admin-review-detail-grid">
                <div>
                  <span className="label">Address</span>
                  <p>{selected.address || "-"}</p>
                </div>
                <div>
                  <span className="label">Hours</span>
                  <p>
                    {selected.hours?.open} – {selected.hours?.close}
                  </p>
                </div>
              </div>
              <div className="admin-review-location">
                <span className="label">Exact location</span>
              {selected.location?.lat != null &&
              selected.location?.lng != null ? (
                <a
                  className="btn-ghost mt-1"
                  href={`https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(`${selected.location.lat},${selected.location.lng}`)}`}
                  target="_blank"
                  rel="noreferrer"
                >
                  <ExternalLink size={15} />
                  Open exact location in Google Maps
                </a>
              ) : (
                <p>Not configured</p>
              )}
              </div>
            </section>
            {selected.photos?.length > 0 && (
              <section className="admin-review-section">
                <h3><Building2 size={17} /> Shop photos</h3>
                <div className="admin-review-photos">
                  {selected.photos.map((p) => (
                    <img
                      key={p.id}
                      src={p.url}
                      className="w-full aspect-[4/3] object-cover border border-khaki"
                      alt="Shop"
                    />
                  ))}
                </div>
              </section>
            )}
            <section className="admin-review-section">
              <h3><Scissors size={17} /> Services & pricing</h3>
              {(selected.services || []).map((x, i) => (
                <div
                  key={i}
                  className="admin-review-service-row"
                >
                  <span>
                    {x.name} {x.enabled === false ? "(Disabled)" : ""}
                  </span>
                  <span>₹{x.price} · {x.duration} min</span>
                </div>
              ))}
            </section>
            <section className="admin-review-section">
              <h3><Users size={17} /> Barbers</h3>
              <div className="admin-review-barbers">
              {(selected.barbers || selected.barbersList || []).map((b, i) => (
                <div
                  key={b.id || i}
                  className="admin-review-barber"
                >
                  <img
                    src={b.photo || ""}
                    alt=""
                    className="w-12 h-12 rounded-full object-cover bg-khaki"
                  />
                  <div>
                    <b>{b.name}</b>
                    <p className="text-xs text-coffee/60">
                      {b.gender || ""} · {b.experience || 0} yrs ·{" "}
                      {b.specialization || ""}
                    </p>
                    <p className="text-xs mt-1">
                      Services:{" "}
                      {(b.services || [])
                        .map(
                          (id) =>
                            (selected.services || []).find((s) => s.id === id)
                              ?.name,
                        )
                        .filter(Boolean)
                        .join(", ") || "-"}
                    </p>
                  </div>
                </div>
              ))}
              </div>
            </section>
            <section className="admin-review-section">
              <h3><CalendarDays size={17} /> Availability & policies</h3>
              <div className="admin-review-detail-grid">
                <div>
                  <span className="label">Availability</span>
              <p>
                {selected.availability?.mode || "Queue"} ·{" "}
                {(selected.availability?.days || []).join(", ")}
              </p>
              <p>{selected.availability?.note || ""}</p>
                </div>
                <div>
                  <span className="label">Policies</span>
                  {Object.entries(selected.policy || {}).map(([k, v]) => (
                    <p key={k} className="mt-1">
                      <b>{k}:</b> {v}
                    </p>
                  ))}
                </div>
              </div>
            </section>
            {selected.status === "rejected" && selected.rejection && (
              <div className="border border-rose/30 bg-rose/10 p-4 text-rose">
                <span className="label !text-rose">
                  Current rejection reason
                </span>
                <p className="mt-1 whitespace-pre-wrap">{selected.rejection}</p>
              </div>
            )}
            {selected.status === "pending" && (
              <div className="pt-3 border-t border-khaki">
                <label className="label">
                  Rejection reason (required to reject)
                </label>
                <textarea
                  className="input mt-1"
                  rows={2}
                  value={reason}
                  onChange={(e) => setReason(e.target.value)}
                  placeholder="Explain what the Owner must fix before resubmitting."
                />
              </div>
            )}
          </div>
        </Modal>
      )}
    </div>
  );
}

export function AllShops() {
  const { shops, adminUpdateShop, serverUsers } = useOwner();
  const [q, setQ] = useState("");
  const [statusFilter, setStatusFilter] = useState("all");
  const [busy, setBusy] = useState("");
  const [page, setPage] = useState(1);
  const normalizedQuery = q.trim().toLowerCase();
  const rows = shops.filter((shop) => {
    const matchesSearch = `${shop.name} ${shop.address}`
      .toLowerCase()
      .includes(normalizedQuery);
    const matchesStatus =
      statusFilter === "all" || shop.status === statusFilter;
    return matchesSearch && matchesStatus;
  });
  const totalPages = Math.ceil(rows.length / ADMIN_SHOPS_PAGE_SIZE);
  const currentPage = Math.min(page, Math.max(totalPages, 1));
  const pageStart = (currentPage - 1) * ADMIN_SHOPS_PAGE_SIZE;
  const pageRows = rows.slice(
    pageStart,
    pageStart + ADMIN_SHOPS_PAGE_SIZE,
  );
  const filterOptions = [
    { key: "all", label: "All" },
    { key: "pending", label: "Pending" },
    { key: "approved", label: "Approved" },
    { key: "suspended", label: "Suspended" },
  ];
  const pageWindowStart = Math.max(1, Math.min(currentPage - 2, totalPages - 4));
  const pageWindowEnd = Math.min(totalPages, pageWindowStart + 4);
  const pageNumbers = Array.from(
    { length: Math.max(0, pageWindowEnd - pageWindowStart + 1) },
    (_, index) => pageWindowStart + index,
  );
  const change = async (s, status) => {
    setBusy(s.id);
    try {
      await adminUpdateShop(s.id, {
        status,
        active: status === "approved",
        approved: status === "approved",
      });
      notifySuccess(`${s.name} is now ${status}.`);
    } catch (e) {
      if (!e?.response) notifyError(e.message);
    } finally {
      setBusy("");
    }
  };
  return (
    <div className="admin-shops-page">
      <PageHead
        title="All Shops"
        sub="The same shared shop registry used by Owner submissions."
      />
      <div className="admin-shop-toolbar">
        <div className="admin-shop-search">
          <Search size={18} />
        <input
            className="input"
            aria-label="Search shops"
          placeholder="Search shops by name or address..."
          value={q}
            onChange={(e) => {
              setQ(e.target.value);
              setPage(1);
            }}
        />
          {q && (
            <button
              type="button"
              onClick={() => {
                setQ("");
                setPage(1);
              }}
              aria-label="Clear shop search"
            >
              <X size={16} />
            </button>
          )}
        </div>
        <div className="admin-shop-status-filters" role="group" aria-label="Filter shops by status">
          {filterOptions.map(({ key, label }) => {
            const count =
              key === "all"
                ? shops.length
                : shops.filter((shop) => shop.status === key).length;
            return (
              <button
                type="button"
                key={key}
                className={statusFilter === key ? "is-active" : ""}
                aria-pressed={statusFilter === key}
                onClick={() => {
                  setStatusFilter(key);
                  setPage(1);
                }}
              >
                {label}<span>{count}</span>
              </button>
            );
          })}
        </div>
      </div>
      <div className="admin-shop-results">
        <p>
          {rows.length
            ? `Showing ${pageStart + 1}–${Math.min(pageStart + ADMIN_SHOPS_PAGE_SIZE, rows.length)} of ${rows.length} shops`
            : "No shops match your search"}
        </p>
        <span>{rows.length} result{rows.length === 1 ? "" : "s"}</span>
      </div>
      {!rows.length ? (
        <Empty
          title="No shops found"
          text="Try another search or choose a different status filter."
        />
      ) : (
        <div className="admin-shop-list">
          {pageRows.map((s) => {
            const owner = serverUsers.find((u) => u.id === s.ownerId);
            return (
              <article key={s.id} className="admin-shop-card">
                <div className="admin-shop-card-main">
                  <div className="admin-shop-identity">
                    <span className="admin-shop-icon"><Store size={19} /></span>
                    <div>
                      <h2>{s.name}</h2>
                      <p>Shop ID · {s.id}</p>
                    </div>
                  </div>
                  <div className="admin-shop-owner">
                    <span className="label">Owner</span>
                    <strong>{owner?.name || owner?.email || "-"}</strong>
                    {owner?.name && owner?.email && <span>{owner.email}</span>}
                  </div>
                  <div className="admin-shop-address">
                    <span className="label">Address</span>
                    <span><MapPin size={15} /> {s.address || "-"}</span>
                  </div>
                  <div className="admin-shop-status">
                    <span className="label">Status</span>
                  <StatusBadge s={fmtStatus(s.status)} />
                  </div>
                </div>
                <div className="admin-shop-actions">
                  {s.status === "suspended" ? (
                    <button
                      className="admin-shop-action"
                      disabled={busy === s.id}
                      onClick={() => change(s, "approved")}
                    >
                      <RotateCcw size={15} />
                      {busy === s.id ? "Updating..." : "Reactivate"}
                    </button>
                  ) : s.status === "approved" ? (
                    <button
                      className="admin-shop-action is-danger"
                      disabled={busy === s.id}
                      onClick={() => change(s, "suspended")}
                    >
                      <Ban size={15} />
                      {busy === s.id ? "Suspending..." : "Suspend"}
                    </button>
                  ) : (
                    <Link
                      className="admin-shop-action is-primary"
                      to={`/admin/approvals?shopId=${encodeURIComponent(s.id)}`}
                    >
                      <Eye size={15} />
                      Review
                    </Link>
                  )}
                </div>
              </article>
            );
          })}
        </div>
      )}
      {totalPages > 1 && (
        <nav className="admin-shop-pagination" aria-label="Shop pages">
          <button
            type="button"
            onClick={() => setPage(currentPage - 1)}
            disabled={currentPage === 1}
          >
            <ChevronLeft size={16} /> Previous
          </button>
          {pageWindowStart > 1 && (
            <>
              <button type="button" onClick={() => setPage(1)}>1</button>
              {pageWindowStart > 2 && <span aria-hidden="true">…</span>}
            </>
          )}
          {pageNumbers.map((pageNumber) => (
            <button
              type="button"
              key={pageNumber}
              onClick={() => setPage(pageNumber)}
              aria-current={currentPage === pageNumber ? "page" : undefined}
              className={currentPage === pageNumber ? "is-current" : ""}
            >
              {pageNumber}
            </button>
          ))}
          {pageWindowEnd < totalPages && (
            <>
              {pageWindowEnd < totalPages - 1 && <span aria-hidden="true">…</span>}
              <button type="button" onClick={() => setPage(totalPages)}>
                {totalPages}
              </button>
            </>
          )}
          <button
            type="button"
            onClick={() => setPage(currentPage + 1)}
            disabled={currentPage === totalPages}
          >
            Next <ChevronRight size={16} />
          </button>
        </nav>
      )}
    </div>
  );
}

export function Owners() {
  const { shops, serverUsers } = useOwner();
  const accounts = serverUsers.filter((a) => a.role === "owner");
  const rows = accounts.map((a) => [
    a.id,
    a.name,
    a.email,
    shops
      .filter((s) => s.ownerId === a.id)
      .map((s) => s.name)
      .join(", ") || "No shop",
    "Active",
  ]);
  return (
    <SimplePeople
      title="Owners"
      sub="Owner accounts and their current shop association."
      rows={rows}
      headers={["ID", "Owner", "Email", "Shop", "Status"]}
    />
  );
}
export function Customers() {
  const { shops, serverUsers } = useOwner();
  const [selected, setSelected] = useState(null);
  const accounts = serverUsers.filter((a) => a.role === "customer");
  const bookings = shops.flatMap((shop) =>
    (shop.payments || []).map((p) => ({ ...p, shopName: shop.name })),
  );
  return (
    <div className="admin-customers-page">
      <PageHead
        title="Customers"
        sub="Customer accounts, booking count, shops and services."
      />
      {!accounts.length ? (
        <Empty
          title="No customers"
          text="Customer accounts will appear here after registration."
        />
      ) : (
        <div className="admin-customer-grid">
            {accounts.map((a) => {
              const mine = bookings.filter((p) => p.customerId === a.id);
              return (
                <article key={a.id} className="admin-customer-card">
                  <header className="admin-customer-card-heading">
                    <span className="admin-directory-icon"><UserRound size={19} /></span>
                    <div>
                      <h2>{a.name}</h2>
                      <p>Customer ID · {a.id}</p>
                    </div>
                    <StatusBadge s="Active" />
                  </header>
                  <div className="admin-customer-email">
                    <span className="label">Email address</span>
                    <strong>{a.email}</strong>
                  </div>
                  <div className="admin-customer-booking-summary">
                    <span>
                      <strong>{mine.length}</strong>
                      {mine.length === 1 ? " booking" : " bookings"}
                    </span>
                    {mine.length ? (
                      <button
                        type="button"
                        className="admin-record-action"
                        onClick={() =>
                          setSelected({ customer: a, bookings: mine })
                        }
                      >
                        View shops & services <Eye size={15} />
                      </button>
                    ) : (
                      <span className="admin-no-bookings">No booking history</span>
                    )}
                  </div>
                </article>
              );
            })}
        </div>
      )}
      {selected && (
        <Modal
          title={`${selected.customer.name}'s bookings`}
          subtitle="Booking history and service details."
          size="standard"
          onClose={() => setSelected(null)}
        >
          <div className="admin-customer-bookings">
            {selected.bookings.map((p) => (
              <article key={p.id} className="admin-customer-booking">
                <div className="admin-customer-booking-heading">
                  <div>
                    <h3>{p.shopName}</h3>
                    <p>{p.service}</p>
                  </div>
                  <strong>₹{p.amount}</strong>
                </div>
                <div className="admin-customer-booking-meta">
                  <span>{p.barber}</span>
                  <span>{p.date} {p.time}</span>
                  <StatusBadge s={p.status} />
                </div>
              </article>
            ))}
          </div>
        </Modal>
      )}
    </div>
  );
}
export function Barbers() {
  const { shops } = useOwner();
  const rows = shops.flatMap((s) =>
    (s.barbersList || []).map((b) => [
      b.id,
      b.name,
      s.name,
      b.status || "Available",
    ]),
  );
  return (
    <SimplePeople
      title="Barbers"
      sub="Barbers associated with platform shops."
      rows={rows}
      headers={["ID", "Barber", "Shop", "Status"]}
    />
  );
}

function SimplePeople({ title, sub, rows, headers }) {
  const isOwnerDirectory = title === "Owners";
  const Icon = isOwnerDirectory ? Store : Scissors;
  return (
    <div className={`admin-directory-page ${isOwnerDirectory ? "admin-owners-page" : "admin-barbers-page"}`}>
      <PageHead title={title} sub={sub} />
      {!rows.length ? (
        <Empty
          title={`No ${title.toLowerCase()} yet`}
          text={`${title} associated with the platform will appear here.`}
        />
      ) : (
        <div className="admin-directory-table">
          <Table>
            <thead>
              <tr>
                {headers.map((header) => (
                  <Th key={header}>{header}</Th>
                ))}
              </tr>
            </thead>
            <tbody>
              {rows.map((row, index) => (
                <tr key={index}>
                  {row.map((value, cellIndex) => (
                    <Td key={cellIndex}>
                      {cellIndex === row.length - 1 ? (
                        <StatusBadge s={value} />
                      ) : cellIndex === 1 ? (
                        <span className="admin-directory-name">
                          <span className="admin-directory-icon">
                            <Icon size={16} />
                          </span>
                          <strong>{value}</strong>
                        </span>
                      ) : (
                        value
                      )}
                    </Td>
                  ))}
                </tr>
              ))}
            </tbody>
          </Table>
        </div>
      )}
    </div>
  );
}

export function Payments() {
  const { shops } = useOwner();
  const payments = shops.flatMap((s) => s.payments || []);
  return (
    <div className="admin-payments-page">
      <PageHead title="Payments" sub="Platform payment transactions." />
      {!payments.length ? (
        <Empty
          title="No payments yet"
          text="Payments will appear after a customer joins a queue through mock payment."
        />
      ) : (
        <div className="admin-payment-list">
            {payments.map((p) => (
              <article key={p.id} className="admin-payment-card">
                <span className="admin-payment-card-icon"><CreditCard size={18} /></span>
                <div className="admin-payment-card-main">
                  <div className="admin-payment-card-heading">
                    <h2>{p.customer || "Customer"}</h2>
                    <StatusBadge s={p.status} />
                  </div>
                  <p>{p.service || "Service"}</p>
                  <span className="admin-payment-reference">Transaction · {p.id}</span>
                </div>
                <div className="admin-payment-card-date">
                  <span className="label">Payment date</span>
                  <strong>{p.date || "Date unavailable"}</strong>
                  {p.time && <span>{p.time}</span>}
                </div>
                <div className="admin-payment-card-amount">
                  <span className="label">Amount</span>
                  <strong>₹{p.amount}</strong>
                </div>
              </article>
            ))}
        </div>
      )}
    </div>
  );
}
export function Refunds() {
  return (
    <div className="admin-refunds-page">
      <PageHead title="Refunds" sub="Review and track refund requests." />
      <section className="admin-refunds-empty">
        <span><RotateCcw size={23} /></span>
        <div>
          <p className="label">Refund processing</p>
          <h2>No refund requests</h2>
          <p>Refund records will appear here when an actual refund request is available.</p>
        </div>
      </section>
    </div>
  );
}
export function Complaints() {
  const [rows, setRows] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [busyId, setBusyId] = useState("");
  const updateStatus = async (complaint, status) => {
    setBusyId(complaint.id);
    setError("");
    try {
      const { data } = await api.patch(`/complaints/admin/${complaint.id}/status`, { status });
      setRows((items) => items.map((item) => item.id === complaint.id
        ? { ...item, status: data.status, resolvedAt: data.status === "Resolved" ? item.resolvedAt || new Date().toISOString() : null }
        : item));
    } catch (err) {
      setError(err.response?.data?.message || "Could not update complaint status.");
    } finally {
      setBusyId("");
    }
  };
  useEffect(() => {
    api
      .get("/complaints/admin")
      .then(({ data }) => setRows(data || []))
      .catch((err) => setError(err.response?.data?.message || "Could not load complaints."))
      .finally(() => setLoading(false));
  }, []);
  return (
    <div className="admin-complaints-page">
      <PageHead
        title="Complaints"
        sub="Customer complaints and resolution state."
      />
      {error && <p className="text-sm text-rose mb-4" role="alert">{error}</p>}
      {loading ? (
        <p className="admin-complaints-loading">Loading complaints...</p>
      ) : !rows.length ? (
        <Empty
          title="No complaints yet"
          text="Customer complaints will appear here after submission."
        />
      ) : (
        <div className="admin-complaint-list">
          {rows.map((c) => (
            <article key={c.id} className="admin-complaint-card">
              <div className="admin-complaint-main">
                <div className="admin-complaint-heading">
                  <div>
                    <p className="label">{c.issueType} complaint</p>
                    <h2>{c.subject || c.issueType}</h2>
                  </div>
                  <StatusBadge s={c.status} />
                </div>
                <div className="admin-complaint-facts">
                  <span><UserRound size={14} /> {c.customerName || c.customerId}</span>
                  <span><Store size={14} /> {c.shop}</span>
                  <span>
                    {c.targetType === "staff"
                      ? `Staff: ${c.targetName || "Deleted staff member"}`
                      : "Shop owner"}
                  </span>
                  <time>{relativeTime(c.createdAt)}</time>
                </div>
                <details className="admin-complaint-description">
                  <summary>View complaint details</summary>
                  <p>{c.description}</p>
                </details>
                {c.resolvedAt && (
                  <p className="admin-complaint-resolved">
                    Resolved {relativeTime(c.resolvedAt)}
                  </p>
                )}
              </div>
              {c.targetType === "owner" && !["Resolved", "Closed"].includes(c.status) && (
                <button
                  type="button"
                  className="admin-complaint-action"
                  disabled={busyId === c.id}
                  onClick={() =>
                    updateStatus(
                      c,
                      c.status === "In Progress" ? "resolved" : "investigating",
                    )
                  }
                >
                  {busyId === c.id
                    ? "Saving..."
                    : c.status === "In Progress"
                      ? "Resolve"
                      : "Investigate"}
                </button>
              )}
            </article>
          ))}
        </div>
      )}
    </div>
  );
}

export function Reviews() {
  const { shops } = useOwner();
  const rows = shops.flatMap((s) =>
    (s.reviewsList || []).map((r) => [
      r.id,
      r.customer,
      s.name,
      r.rating,
      r.text,
      r.date,
    ]),
  );
  return (
    <div className="admin-reviews-page">
      <PageHead
        title="Reviews"
        sub="Reviews submitted by real customers after completed services."
      />
      {!rows.length ? (
        <Empty
          title="No reviews yet"
          text="Reviews will appear after customers complete a service and submit one."
        />
      ) : (
        <div className="admin-review-list">
          {rows.map((review) => (
            <article key={review[0]} className="admin-review-card">
              <div className="admin-review-card-top">
                <span className="admin-review-avatar"><UserRound size={17} /></span>
                <div className="admin-review-person">
                  <h2>{review[1] || "Customer"}</h2>
                  <p>{review[2]}</p>
                </div>
                {review[5] && <time>{review[5]}</time>}
              </div>
              <div className="admin-review-rating">
                <span aria-label={`${review[3]} out of 5 stars`}>
                  {[1, 2, 3, 4, 5].map((star) => (
                    <Star
                      key={star}
                      size={16}
                      fill={star <= Number(review[3]) ? "currentColor" : "none"}
                    />
                  ))}
                </span>
                <strong>{review[3]}/5</strong>
              </div>
              <p className="admin-review-text">{review[4]}</p>
              <span className="admin-review-id">Review · {review[0]}</span>
            </article>
          ))}
        </div>
      )}
    </div>
  );
}
export function AdminNotifications() {
  const { adminData, sendAnnouncement, removeNotification } = useOwner();
  const [text, setText] = useState("");
  const send = () => {
    if (!text.trim()) return;
    sendAnnouncement(text);
    setText("");
  };
  const list = adminData.notifications || [];
  return (
    <div className="admin-notifications-page">
      <PageHead
        title="Notifications"
        sub="Platform-wide announcements and alerts."
      />
      <div className="admin-announcement-compose">
        <input
          className="input"
          placeholder="Write an announcement"
          value={text}
          onChange={(e) => setText(e.target.value)}
        />
        <button className="btn" onClick={send}>
          <Bell size={16} />
          Send
        </button>
      </div>
      {!list.length ? (
        <Empty
          title="No notifications"
          text="Platform notifications will appear here."
        />
      ) : (
        <div className="admin-notification-list">
        {list.map((n) => (
          <article key={n.id} className="admin-notification-card">
            <span className="admin-notification-icon"><Bell size={18} /></span>
            <div className="admin-notification-copy">
              <p>{n.text}</p>
              <time>{relativeTime(n.createdAt || n.time)}</time>
            </div>
            <button
              type="button"
              className="admin-notification-delete"
              title="Delete notification"
              aria-label="Delete notification"
              onClick={() => removeNotification(n.id)}
            >
              <Trash2 size={16} />
            </button>
          </article>
        ))}
        </div>
      )}
    </div>
  );
}
export function Security() {
  return (
    <>
      <PageHead
        title="Security"
        sub="Administrative access controls and security events."
      />
      <div className="grid md:grid-cols-2 gap-5">
        {[
          ["Admin 2FA", "Enabled"],
          ["Session timeout", "30 minutes"],
          ["Failed login alerts", "Enabled"],
          ["Audit logging", "Enabled"],
        ].map(([k, v]) => (
          <div className="border border-khaki p-5 flex justify-between" key={k}>
            <span>{k}</span>
            <Badge tone="ok">{v}</Badge>
          </div>
        ))}
      </div>
      <h2 className="text-2xl mt-10 mb-3">Recent security events</h2>
      <Empty
        title="No security events yet"
        text="Live audit events will appear after backend audit logging is connected."
      />
    </>
  );
}
export function AdminSettings() {
  const [saved, setSaved] = useState(false);
  const [s, setS] = useState({
    approval: true,
    autoSuspend: false,
    maintenance: false,
  });
  return (
    <>
      <PageHead
        title="Settings"
        sub="Platform configuration for administrators."
      />
      <div className="max-w-xl space-y-4">
        {Object.entries({
          approval: "Require approval for new shops",
          autoSuspend: "Auto-suspend shops after repeated complaints",
          maintenance: "Maintenance mode",
        }).map(([k, l]) => (
          <label
            className="border border-khaki p-4 flex justify-between gap-4"
            key={k}
          >
            <span>{l}</span>
            <input
              type="checkbox"
              checked={s[k]}
              onChange={(e) => setS({ ...s, [k]: e.target.checked })}
            />
          </label>
        ))}
        <button
          className="btn"
          onClick={() => {
            setSaved(true);
            setTimeout(() => setSaved(false), 1800);
          }}
        >
          <Save size={16} />
          Save settings
        </button>
        {saved && <span className="text-sm text-olive ml-3">Saved</span>}
      </div>
    </>
  );
}
