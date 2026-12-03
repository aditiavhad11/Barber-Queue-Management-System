import { useEffect, useState } from "react";
import { api } from "../../services/api";
import { Modal } from "../../components/common/ui";
import { useOwner } from "../../hooks/useOwnerStore";
import { notifyError, notifySuccess } from "../../utils/toast";

const SUBJECT_MIN = 3;
const BODY_MIN = 5;

/** Suspend a shop for 5 days, 10 days or permanently. */
export function SuspendDialog({ shop, onClose, onDone }) {
  const [mode, setMode] = useState("temp5");
  const [reason, setReason] = useState("");
  const [busy, setBusy] = useState(false);
  const submit = async (event) => {
    event.preventDefault();
    if (reason.trim().length < 5) return notifyError("Give a reason of at least 5 characters.");
    setBusy(true);
    try {
      const { data } = await api.post(`/admin/shops/${shop.id}/suspend`, { mode, reason: reason.trim() });
      notifySuccess(`${shop.name} suspended. ${data.bookingsOnHold} booking(s) put on hold and customers emailed.`);
      onDone?.();
      onClose();
    } catch {
      setBusy(false);
    }
  };
  return (
    <Modal title={`Suspend ${shop.name}`} onClose={onClose}>
      <form onSubmit={submit} className="space-y-4">
        <fieldset>
          <legend className="label mb-2">How long?</legend>
          {[["temp5", "Close for 5 days"], ["temp10", "Close for 10 days"], ["permanent", "Suspend permanently (only an admin can lift it)"]].map(([value, label]) => (
            <label key={value} htmlFor={`suspend-${value}`} className="flex items-center gap-2 py-1">
              <input id={`suspend-${value}`} type="radio" name="suspendMode" value={value} checked={mode === value} onChange={() => setMode(value)} />
              {label}
            </label>
          ))}
        </fieldset>
        <div>
          <label htmlFor="suspend-reason" className="label block mb-1">Reason (shared with the owner)</label>
          <textarea id="suspend-reason" name="reason" className="input" rows={3} required minLength={5} maxLength={255}
            value={reason} onChange={(e) => setReason(e.target.value)} />
        </div>
        <p className="text-xs text-coffee/60">
          Customers with live bookings are put on hold and emailed so they can wait or ask for a refund. The owner is notified by email.
        </p>
        <div className="flex justify-end gap-3">
          <button type="button" className="btn-ghost" onClick={onClose}>Cancel</button>
          <button className="btn" disabled={busy}>{busy ? "Suspending..." : "Suspend shop"}</button>
        </div>
      </form>
    </Modal>
  );
}

/** AI drafts an email to the shop owner about a complaint; the admin must review it before it is sent. */
export function OwnerEmailDialog({ complaint, onClose, onDone }) {
  const [draft, setDraft] = useState(null);
  const [subject, setSubject] = useState("");
  const [body, setBody] = useState("");
  const [reviewed, setReviewed] = useState(false);
  const [busy, setBusy] = useState(false);

  const generate = async () => {
    setDraft(null);
    setReviewed(false);
    try {
      const { data } = await api.post(`/admin/complaints/${complaint.id}/draft-email`, {}, { timeout: 30000 });
      setDraft(data);
      setSubject(data.subject);
      setBody(data.body);
    } catch {
      onClose();
    }
  };
  useEffect(() => {
    generate();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const send = async () => {
    if (subject.trim().length < SUBJECT_MIN || body.trim().length < BODY_MIN) return notifyError("Subject and message cannot be empty.");
    setBusy(true);
    try {
      await api.post(`/admin/complaints/${complaint.id}/send-owner-email`, { subject: subject.trim(), body: body.trim(), aiGenerated: Boolean(draft?.aiGenerated) });
      notifySuccess("Email queued for the shop owner.");
      onDone?.();
      onClose();
    } catch {
      setBusy(false);
    }
  };

  return (
    <Modal title={`Email the owner of ${complaint.shop}`} onClose={onClose}>
      {!draft ? (
        <p className="text-sm text-coffee/70" role="status">Writing a draft...</p>
      ) : (
        <div className="space-y-3">
          <p className="text-sm text-coffee/70">
            To: <b>{draft.ownerName}</b> ({draft.to}) —{" "}
            {draft.aiGenerated ? "AI-written draft. Read it and edit anything before sending." : draft.notice || "Standard template."}
          </p>
          <div>
            <label htmlFor="owner-mail-subject" className="label block mb-1">Subject</label>
            <input id="owner-mail-subject" name="subject" className="input" maxLength={150} value={subject} onChange={(e) => setSubject(e.target.value)} />
          </div>
          <div>
            <label htmlFor="owner-mail-body" className="label block mb-1">Message</label>
            <textarea id="owner-mail-body" name="body" className="input" rows={10} maxLength={3000} value={body} onChange={(e) => setBody(e.target.value)} />
          </div>
          <label htmlFor="owner-mail-reviewed" className="flex items-center gap-2 text-sm">
            <input id="owner-mail-reviewed" name="reviewed" type="checkbox" checked={reviewed} onChange={(e) => setReviewed(e.target.checked)} />
            I have read this email and want to send it.
          </label>
          <div className="flex flex-wrap justify-between gap-3">
            <button type="button" className="btn-ghost" onClick={generate} disabled={busy}>Regenerate</button>
            <div className="flex gap-3">
              <button type="button" className="btn-ghost" onClick={onClose}>Cancel</button>
              <button type="button" className="btn" disabled={!reviewed || busy} onClick={send}>{busy ? "Sending..." : "Send to owner"}</button>
            </div>
          </div>
        </div>
      )}
    </Modal>
  );
}

/** Write a message to one customer/owner or to everyone in a group: in-app, email, or both. */
export function ComposeDialog({ recipientId = "", onClose, onDone }) {
  const { serverUsers } = useOwner();
  const [audience, setAudience] = useState(recipientId ? "user" : "all_customers");
  const [to, setTo] = useState(recipientId);
  const [subject, setSubject] = useState("");
  const [body, setBody] = useState("");
  const [inApp, setInApp] = useState(true);
  const [sendEmail, setSendEmail] = useState(true);
  const [busy, setBusy] = useState(false);

  const submit = async (event) => {
    event.preventDefault();
    if (audience === "user" && !to) return notifyError("Choose a recipient.");
    if (subject.trim().length < SUBJECT_MIN) return notifyError("Subject must be at least 3 characters.");
    if (body.trim().length < BODY_MIN) return notifyError("Message must be at least 5 characters.");
    if (!inApp && !sendEmail) return notifyError("Choose in-app message, email, or both.");
    if (audience !== "user" && !window.confirm("This goes to everyone in the group. Send it?")) return;
    setBusy(true);
    try {
      const { data } = await api.post("/admin/messages", {
        audience, ...(audience === "user" ? { recipientId: to } : {}),
        subject: subject.trim(), body: body.trim(), inApp, sendEmail,
      });
      notifySuccess(`Sent to ${data.recipients} recipient(s).`);
      onDone?.();
      onClose();
    } catch {
      setBusy(false);
    }
  };

  return (
    <Modal title="Write a message" onClose={onClose}>
      <form onSubmit={submit} className="space-y-3">
        <div>
          <label htmlFor="msg-audience" className="label block mb-1">Send to</label>
          <select id="msg-audience" name="audience" className="input" value={audience} onChange={(e) => setAudience(e.target.value)}>
            <option value="user">One person</option>
            <option value="all_customers">All customers</option>
            <option value="all_owners">All shop owners</option>
          </select>
        </div>
        {audience === "user" && (
          <div>
            <label htmlFor="msg-recipient" className="label block mb-1">Recipient</label>
            <select id="msg-recipient" name="recipientId" className="input" required value={to} onChange={(e) => setTo(e.target.value)}>
              <option value="">Choose a customer or owner</option>
              {serverUsers.map((u) => (
                <option key={u.id} value={u.id}>{u.name} ({u.role}) — {u.email}</option>
              ))}
            </select>
          </div>
        )}
        <div>
          <label htmlFor="msg-subject" className="label block mb-1">Subject</label>
          <input id="msg-subject" name="subject" className="input" required minLength={3} maxLength={150} value={subject} onChange={(e) => setSubject(e.target.value)} />
        </div>
        <div>
          <label htmlFor="msg-body" className="label block mb-1">Message</label>
          <textarea id="msg-body" name="body" className="input" rows={7} required minLength={5} maxLength={3000} value={body} onChange={(e) => setBody(e.target.value)} />
        </div>
        <div className="flex flex-wrap gap-5 text-sm">
          <label htmlFor="msg-inapp" className="flex items-center gap-2"><input id="msg-inapp" name="inApp" type="checkbox" checked={inApp} onChange={(e) => setInApp(e.target.checked)} />In-app notification</label>
          <label htmlFor="msg-email" className="flex items-center gap-2"><input id="msg-email" name="sendEmail" type="checkbox" checked={sendEmail} onChange={(e) => setSendEmail(e.target.checked)} />Email</label>
        </div>
        <div className="flex justify-end gap-3">
          <button type="button" className="btn-ghost" onClick={onClose}>Cancel</button>
          <button className="btn" disabled={busy}>{busy ? "Sending..." : "Send"}</button>
        </div>
      </form>
    </Modal>
  );
}
