import { relativeTime } from "../../utils/relativeTime";
import { useCallback, useEffect, useMemo, useState } from "react";
import { Link, useNavigate, useSearchParams } from "react-router-dom";
import {
  Eye,
  Check,
  X,
  Search,
  Bell,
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
import { ComposeDialog, OwnerEmailDialog, SuspendDialog } from "./AdminTools";

const fmtStatus = (s) =>
  ({
    pending: "Pending",
    approved: "Approved",
    rejected: "Rejected",
    suspended: "Suspended",
  })[s] || s;

/** Loads a list from the admin API; `reload` fetches it again. */
function useAdminList(path) {
  const [rows, setRows] = useState(null);
  const reload = useCallback(
    () =>
      api
        .get(path)
        .then(({ data }) => setRows(data))
        .catch(() => setRows((r) => r || [])),
    [path],
  );
  useEffect(() => {
    reload();
  }, [reload]);
  return [rows, reload];
}
const money = (n) => `₹${Number(n || 0)}`;
const when = (v) => (v ? new Date(v).toLocaleString("en-IN", { dateStyle: "medium", timeStyle: "short" }) : "-");
const Loading = () => <p className="text-sm text-coffee/60">Loading...</p>;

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
  const { shops } = useOwner();
  const [stats] = useAdminList("/admin/overview");
  const [payments] = useAdminList("/admin/payments");
  const cards = [
    ["Total shops", stats?.shops ?? "…"],
    ["Pending approvals", stats?.pending ?? "…"],
    ["Active shops", stats?.active ?? "…"],
    ["Suspended shops", stats?.suspended ?? "…"],
    ["Customers", stats?.customers ?? "…"],
    ["Open complaints", stats?.openComplaints ?? "…"],
    ["Owners", stats?.owners ?? "…"],
    ["Revenue (accepted)", stats ? money(stats.revenue) : "…"],
  ];
  const pendingShops = shops.filter((s) => s.status === "pending");
  return (
    <>
      <PageHead title="Dashboard" sub="Platform health, approvals and recent activity." />
      <dl className="grid grid-cols-2 md:grid-cols-4 border-y border-khaki divide-x divide-khaki">
        {cards.map(([k, v]) => (
          <div className="p-5 border-b border-khaki" key={k}>
            <dt className="label">{k}</dt>
            <dd className="font-serif text-4xl mt-1">{v}</dd>
          </div>
        ))}
      </dl>
      <div className="grid md:grid-cols-2 gap-8 mt-10">
        <section className="border border-khaki p-5">
          <h2 className="text-2xl mb-3">Approval queue</h2>
          {pendingShops.slice(0, 4).map((s) => (
            <div key={s.id} className="py-3 border-b border-khaki flex justify-between">
              <span>{s.name}<br /><small>{s.address}</small></span>
              <StatusBadge s="Pending" />
            </div>
          ))}
          {!pendingShops.length && <p className="text-sm text-coffee/60">No shops awaiting review.</p>}
          <Link to="/admin/approvals" className="underline text-sm mt-4 inline-block">Review submissions</Link>
        </section>
        <section className="border border-khaki p-5">
          <h2 className="text-2xl mb-3">Recent payments</h2>
          {!payments ? <Loading /> : !payments.length ? (
            <p className="text-sm text-coffee/60">No payments yet.</p>
          ) : (
            payments.slice(0, 5).map((p) => (
              <div key={p.id} className="py-2 border-b border-khaki flex justify-between text-sm">
                <span>{p.customer}<br /><small>{p.shop}</small></span>
                <span>{money(p.amount)}<br /><StatusBadge s={p.status.replace("_", " ")} /></span>
              </div>
            ))
          )}
        </section>
      </div>
    </>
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
    <>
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
        <div className="space-y-3">
          {pending.map((s) => (
            <div
              key={s.id}
              className="border border-khaki p-5 flex flex-wrap justify-between gap-4"
            >
              <div>
                <div className="flex gap-2 items-center">
                  <h2 className="text-2xl">{s.name}</h2>
                  <StatusBadge s="Pending" />
                </div>
                <p className="text-sm text-coffee/60 mt-1">
                  {s.address} · {s.contact}
                </p>
                <p className="text-sm mt-2">{s.description}</p>
              </div>
              <button className="btn" onClick={() => setSelected(s)}>
                <Eye size={16} />
                View complete submission
              </button>
            </div>
          ))}
        </div>
      )}
      {selected && (
        <Modal
          title={selected.name}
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
          <div className="space-y-5 text-sm">
            <div className="grid md:grid-cols-2 gap-3">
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
                <span className="label">Contact</span>
                <p>{selected.contact}</p>
              </div>
              <div>
                <span className="label">Shop login email</span>
                <p>{selected.loginEmail || "Not configured"}</p>
              </div>
              <div>
                <span className="label">Address</span>
                <p>{selected.address}</p>
              </div>
              <div>
                <span className="label">Hours</span>
                <p>
                  {selected.hours?.open} – {selected.hours?.close}
                </p>
              </div>
            </div>
            <div>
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
            {selected.photos?.length > 0 && (
              <div>
                <span className="label">Shop photos</span>
                <div className="grid grid-cols-2 gap-2 mt-2">
                  {selected.photos.map((p) => (
                    <img
                      key={p.id}
                      src={p.url}
                      className="w-full aspect-[4/3] object-cover border border-khaki"
                      alt="Shop"
                    />
                  ))}
                </div>
              </div>
            )}
            <div>
              <span className="label">Services, pricing & duration</span>
              {(selected.services || []).map((x, i) => (
                <p
                  key={i}
                  className="flex justify-between border-b border-khaki py-2"
                >
                  <span>
                    {x.name} {x.enabled === false ? "(Disabled)" : ""}
                  </span>
                  <span>
                    ₹{x.price} · {x.duration} min
                  </span>
                </p>
              ))}
            </div>
            <div>
              <span className="label">Barbers</span>
              {(selected.barbers || selected.barbersList || []).map((b, i) => (
                <div
                  key={b.id || i}
                  className="border border-khaki p-3 mt-2 flex items-center gap-3"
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
                <textarea name="explainWhatTheOwnerMustFixBeforeResubmitting" aria-label="Explain what the Owner must fix before resubmitting."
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
    </>
  );
}

export function AllShops() {
  const { shops, adminUpdateShop, serverUsers } = useOwner();
  const [q, setQ] = useState("");
  const [busy, setBusy] = useState("");
  const [suspending, setSuspending] = useState(null);
  const rows = shops.filter((s) => `${s.name} ${s.address}`.toLowerCase().includes(q.toLowerCase()));
  const reload = () => window.location.reload();
  const lift = async (s) => {
    setBusy(s.id);
    try {
      await api.post(`/admin/shops/${s.id}/unsuspend`);
      notifySuccess(`${s.name} is active again.`);
      reload();
    } catch {
      setBusy("");
    }
  };
  return (
    <>
      <PageHead title="All Shops" sub="Every shop on the platform. Suspend a shop for 5 days, 10 days or permanently." />
      <div className="relative mb-5">
        <Search size={17} className="absolute left-4 top-3.5 text-coffee/50" />
        <label htmlFor="admin-shop-search" className="sr-only">Search shops</label>
        <input id="admin-shop-search" name="search" className="input pl-11" placeholder="Search shops" value={q} onChange={(e) => setQ(e.target.value)} />
      </div>
      <Table>
        <thead>
          <tr><Th>Shop</Th><Th>Owner</Th><Th>Status</Th><Th>Address</Th><Th>Action</Th></tr>
        </thead>
        <tbody>
          {rows.map((s) => {
            const owner = serverUsers.find((u) => u.id === s.ownerId);
            return (
              <tr key={s.id}>
                <Td><b>{s.name}</b><br /><small>{s.id}</small></Td>
                <Td>{owner?.email || owner?.name || "-"}</Td>
                <Td>
                  <StatusBadge s={fmtStatus(s.status)} />
                  {s.suspension && (
                    <p className="text-xs text-coffee/60 mt-1">
                      {s.suspension.permanent ? "Permanent" : `Until ${when(s.suspension.until)}`}
                      {s.suspension.reason ? ` · ${s.suspension.reason}` : ""}
                    </p>
                  )}
                </Td>
                <Td>{s.address || "-"}</Td>
                <Td>
                  {s.status === "suspended" ? (
                    <button className="underline" disabled={busy === s.id} onClick={() => lift(s)}>
                      {busy === s.id ? "Updating..." : "Lift suspension"}
                    </button>
                  ) : s.status === "approved" ? (
                    <button className="underline text-rose" onClick={() => setSuspending(s)}>Suspend…</button>
                  ) : (
                    <Link className="underline" to={`/admin/approvals?shopId=${s.id}`}>Review</Link>
                  )}
                </Td>
              </tr>
            );
          })}
        </tbody>
      </Table>
      {suspending && <SuspendDialog shop={suspending} onClose={() => setSuspending(null)} onDone={reload} />}
    </>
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
  const [rows] = useAdminList("/admin/customers");
  const [composeTo, setComposeTo] = useState(null);
  return (
    <>
      <PageHead title="Customers" sub="Customer accounts and how many bookings each has." />
      {!rows ? <Loading /> : !rows.length ? (
        <Empty title="No customers" text="Customer accounts will appear here after registration." />
      ) : (
        <Table>
          <thead>
            <tr><Th>Customer</Th><Th>Email</Th><Th>Phone</Th><Th>Bookings</Th><Th>Status</Th><Th>Message</Th></tr>
          </thead>
          <tbody>
            {rows.map((a) => (
              <tr key={a.id}>
                <Td>{a.name}</Td><Td>{a.email}</Td><Td>{a.phone || "-"}</Td><Td>{a.bookings}</Td>
                <Td><StatusBadge s={a.status === "active" ? "Active" : "Blocked"} /></Td>
                <Td><button className="underline" onClick={() => setComposeTo(a.id)}>Write</button></Td>
              </tr>
            ))}
          </tbody>
        </Table>
      )}
      {composeTo && <ComposeDialog recipientId={composeTo} onClose={() => setComposeTo(null)} />}
    </>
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
  return (
    <>
      <PageHead title={title} sub={sub} />
      <Table>
        <thead>
          <tr>
            {headers.map((h) => (
              <Th key={h}>{h}</Th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((r, i) => (
            <tr key={i}>
              {r.map((x, j) => (
                <Td key={j}>
                  {j === r.length - 1 ? <StatusBadge s={x} /> : x}
                </Td>
              ))}
            </tr>
          ))}
        </tbody>
      </Table>
    </>
  );
}

export function Payments() {
  const [payments] = useAdminList("/admin/payments");
  return (
    <>
      <PageHead title="Payments" sub="Latest 200 booking payments across the platform." />
      {!payments ? <Loading /> : !payments.length ? (
        <Empty title="No payments yet" text="Payments appear after a customer submits a booking payment." />
      ) : (
        <Table>
          <thead>
            <tr>{["Token", "Customer", "Shop", "Amount", "Date", "Status"].map((h) => <Th key={h}>{h}</Th>)}</tr>
          </thead>
          <tbody>
            {payments.map((p) => (
              <tr key={p.id}>
                <Td>{p.token || "-"}</Td><Td>{p.customer}</Td><Td>{p.shop}</Td><Td>{money(p.amount)}</Td><Td>{when(p.createdAt)}</Td>
                <Td><StatusBadge s={p.status.replace("_", " ")} />{p.refundStatus && <p className="text-xs mt-1">refund {p.refundStatus}</p>}</Td>
              </tr>
            ))}
          </tbody>
        </Table>
      )}
    </>
  );
}
export function Refunds() {
  const [rows] = useAdminList("/admin/refunds");
  return (
    <>
      <PageHead title="Refunds" sub="Refund requests after shop closures, and where each refund should be sent." />
      {!rows ? <Loading /> : !rows.length ? (
        <Empty title="No refunds yet" text="Refunds appear when a customer asks for their money back after a closure." />
      ) : (
        <Table>
          <thead>
            <tr>{["Customer", "Shop", "Amount", "Send to phone", "Reason", "Status"].map((h) => <Th key={h}>{h}</Th>)}</tr>
          </thead>
          <tbody>
            {rows.map((r) => (
              <tr key={r.id}>
                <Td>{r.customer}</Td><Td>{r.shop}</Td><Td>{money(r.amount)}</Td><Td>{r.refundPhone || "-"}</Td><Td>{r.reason || "-"}</Td>
                <Td><StatusBadge s={r.refundStatus === "completed" ? "Refunded" : "Requested"} /></Td>
              </tr>
            ))}
          </tbody>
        </Table>
      )}
    </>
  );
}
export function Complaints() {
  const { shops } = useOwner();
  const [rows, setRows] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [busyId, setBusyId] = useState("");
  const [emailing, setEmailing] = useState(null);
  const [suspending, setSuspending] = useState(null);
  const updateStatus = async (complaint, status) => {
    setBusyId(complaint.id);
    setError("");
    try {
      const { data } = await api.patch(`/complaints/admin/${complaint.id}/status`, { status });
      setRows((items) =>
        items.map((item) =>
          item.id === complaint.id
            ? { ...item, status: data.status, resolvedAt: data.status === "Resolved" ? item.resolvedAt || new Date().toISOString() : null }
            : item,
        ),
      );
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
    <>
      <PageHead title="Complaints" sub="Customer complaints. Email the shop owner (AI drafts it, you review it) or suspend the shop." />
      {error && <p className="text-sm text-rose mb-4" role="alert">{error}</p>}
      {loading ? (
        <Loading />
      ) : !rows.length ? (
        <Empty title="No complaints yet" text="Customer complaints will appear here after submission." />
      ) : (
        <Table>
          <thead>
            <tr>
              {["Customer", "Shop", "Target", "Issue", "Subject", "Status", "Created", "Actions"].map((h) => <Th key={h}>{h}</Th>)}
            </tr>
          </thead>
          <tbody>
            {rows.map((c) => {
              const shop = shops.find((x) => x.id === c.shopId);
              return (
                <tr key={c.id}>
                  <Td>{c.customerName || c.customerId}</Td>
                  <Td>{c.shop}</Td>
                  <Td>{c.targetType === "staff" ? `Staff: ${c.targetName || "Deleted staff member"}` : "Shop owner"}</Td>
                  <Td>{c.issueType}</Td>
                  <Td>
                    <details>
                      <summary className="cursor-pointer">{c.subject || c.issueType}</summary>
                      <p className="text-xs text-coffee/70 mt-1 whitespace-pre-wrap">{c.description}</p>
                    </details>
                  </Td>
                  <Td>
                    <div className="flex items-center gap-2">
                      <StatusBadge s={c.status} />
                      {c.targetType === "owner" && !["Resolved", "Closed"].includes(c.status) && (
                        <button className="btn-ghost" disabled={busyId === c.id} onClick={() => updateStatus(c, c.status === "In Progress" ? "resolved" : "investigating")}>
                          {busyId === c.id ? "Saving..." : c.status === "In Progress" ? "Resolve" : "Investigate"}
                        </button>
                      )}
                    </div>
                  </Td>
                  <Td>{relativeTime(c.createdAt)}</Td>
                  <Td>
                    <div className="flex flex-col items-start gap-1">
                      <button className="underline" onClick={() => setEmailing(c)}>Email owner (AI draft)</button>
                      {shop?.status === "approved" && (
                        <button className="underline text-rose" onClick={() => setSuspending(shop)}>Suspend shop…</button>
                      )}
                    </div>
                  </Td>
                </tr>
              );
            })}
          </tbody>
        </Table>
      )}
      {emailing && (
        <OwnerEmailDialog
          complaint={emailing}
          onClose={() => setEmailing(null)}
          onDone={() => setRows((items) => items.map((i) => (i.id === emailing.id && i.status === "Open" ? { ...i, status: "In Progress" } : i)))}
        />
      )}
      {suspending && <SuspendDialog shop={suspending} onClose={() => setSuspending(null)} onDone={() => window.location.reload()} />}
    </>
  );
}

export function Reviews() {
  const [rows] = useAdminList("/admin/reviews");
  return (
    <>
      <PageHead title="Reviews" sub="Reviews submitted by customers after completed services." />
      {!rows ? <Loading /> : !rows.length ? (
        <Empty title="No reviews yet" text="Reviews appear after customers complete a service and submit one." />
      ) : (
        <Table>
          <thead>
            <tr>{["Customer", "Shop", "Rating", "Review", "Date"].map((h) => <Th key={h}>{h}</Th>)}</tr>
          </thead>
          <tbody>
            {rows.map((r) => (
              <tr key={r.id}>
                <Td>{r.customer}</Td><Td>{r.shop}</Td><Td>{r.rating}/5</Td><Td>{r.text || "-"}</Td><Td>{when(r.createdAt)}</Td>
              </tr>
            ))}
          </tbody>
        </Table>
      )}
    </>
  );
}

/** Messages: write to a customer, an owner or a whole group, and see what was sent. */
export function AdminNotifications() {
  const [history, reload] = useAdminList("/admin/messages");
  const [composing, setComposing] = useState(false);
  return (
    <>
      <PageHead
        title="Messages"
        sub="Send an in-app message and/or an email to a customer, a shop owner, or everyone in a group."
        action={<button className="btn" onClick={() => setComposing(true)}><Bell size={16} /> Write message</button>}
      />
      {!history ? <Loading /> : !history.length ? (
        <Empty title="No messages sent" text="Messages you send will be listed here." />
      ) : (
        history.map((m) => (
          <div key={m.id} className="py-4 border-b border-khaki">
            <div className="flex justify-between gap-3">
              <b>{m.subject}</b>
              <span className="text-xs text-coffee/60">{m.audience} · {relativeTime(m.createdAt)}{m.aiGenerated ? " · AI-assisted" : ""}</span>
            </div>
            <p className="text-sm text-coffee/80 mt-1 whitespace-pre-wrap">{m.body}</p>
          </div>
        ))
      )}
      {composing && <ComposeDialog onClose={() => setComposing(false)} onDone={reload} />}
    </>
  );
}

export function Security() {
  const [events] = useAdminList("/admin/audit-logs");
  return (
    <>
      <PageHead title="Security" sub="The 50 most recent audit events recorded by the system." />
      {!events ? <Loading /> : !events.length ? (
        <Empty title="No security events yet" text="Audit events appear as people use the platform." />
      ) : (
        <Table>
          <thead>
            <tr>{["When", "Action", "Entity"].map((h) => <Th key={h}>{h}</Th>)}</tr>
          </thead>
          <tbody>
            {events.map((e) => (
              <tr key={e.id}>
                <Td>{when(e.createdAt)}</Td><Td>{e.action.replaceAll("_", " ")}</Td><Td>{e.entityType || "-"}</Td>
              </tr>
            ))}
          </tbody>
        </Table>
      )}
    </>
  );
}

export function AdminSettings() {
  return (
    <>
      <PageHead title="Settings" sub="Platform configuration lives in backend/.env." />
      <div className="max-w-xl space-y-3 text-sm">
        {[
          ["EMAIL_*", "SMTP account used for OTP, closure and admin emails."],
          ["GROQ_API_KEY / GROQ_MODEL", "Enables AI-drafted complaint emails. Without a key a plain template is used."],
          ["ADMIN_EMAIL", "The only address allowed to sign in as admin."],
          ["OTP_TTL_MINUTES", "How long a sign-in code stays valid."],
        ].map(([k, v]) => (
          <div key={k} className="border border-khaki p-4"><b>{k}</b><p className="text-coffee/70 mt-1">{v}</p></div>
        ))}
        <p className="text-coffee/60">Restart the backend after changing the file.</p>
      </div>
    </>
  );
}
