"use client";

import { useCallback, useEffect, useState, type FormEvent } from "react";
import { GuestEventChoices, GuestRecipientPicker, type Family, type Guest, type GuestEventOption, type RecipientSelection } from "./guest-recipient";
import { workspaceApi } from "../workspace-api";
import styles from "../styles/dashboard.module.css";

type InvitationStatus = "PENDING_APPROVAL" | "APPROVED" | "SENT" | "REJECTED" | "REVOKED" | "EXPIRED";
type Invitation = { _id: string; recipientType: RecipientSelection["type"]; recipientId: string; guestIds: string[];
  guestAllowances?: { headcount: number }[]; eventIds: string[]; status: InvitationStatus; expiresAt?: string };
type Action = "approve" | "share-link" | "send" | "reject" | "revoke";
type ApprovalReview = { review: string; recipients: { name: string; email: string }[]; replacesLink: boolean };
const statusLabels: Record<InvitationStatus, string> = {
  PENDING_APPROVAL: "Awaiting Admin approval", APPROVED: "Ready to share", SENT: "Email accepted for delivery",
  REJECTED: "Rejected", REVOKED: "Revoked", EXPIRED: "Expired",
};
const confirmations: Partial<Record<Action, string>> = {
  "share-link": "Replace this invitation link? The old link will stop working.",
  reject: "Reject this prepared invitation?",
  revoke: "Revoke this invitation link? Guests will lose access.",
};

export function GuestInvitationWorkflow({ weddingId, guests, families, events, selection, onSelectionChange, assignmentRevision, initialEventIds, canApprove, published }: {
  weddingId: string; guests: Guest[]; families: Family[]; events: GuestEventOption[];
  selection: RecipientSelection; onSelectionChange: (selection: RecipientSelection) => void; assignmentRevision: number;
  initialEventIds?: string[]; canApprove: boolean; published: boolean;
}) {
  const [invitations, setInvitations] = useState<Invitation[] | null>(null);
  const [links, setLinks] = useState<Record<string, string>>({});
  const [reusingLink, setReusingLink] = useState("");
  const [newLinkInvitation, setNewLinkInvitation] = useState("");
  const [approval, setApproval] = useState<(ApprovalReview & { invitationId: string }) | null>(null);
  const [eligible, setEligible] = useState<string[] | null>(null);
  const [selected, setSelected] = useState<string[]>([]);
  const [saving, setSaving] = useState(false);
  const [listError, setListError] = useState("");
  const [eligibilityError, setEligibilityError] = useState("");
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");
  const [retry, setRetry] = useState(0);
  const url = "/api/v1/weddings/" + weddingId + "/invitations";
  const { type, id } = selection;
  const validRecipient = (type === "GUEST" ? guests : families).some((entry) => entry._id === id);
  const eligibleEvents = events.filter((event) => eligible?.includes(event.id));
  const selectedEligible = selected.filter((eventId) => eligibleEvents.some((event) => event.id === eventId));
  const familyHasMembers = type !== "FAMILY" || guests.some((guest) => guest.familyGroupId === id);
  const eventTitles = new Map(events.map((event) => [event.id, event.title]));

  const loadInvitations = useCallback(async () => {
    setListError("");
    try {
      const data = await workspaceApi<{ invitations: Invitation[] }>(url, { cache: "no-store" });
      setInvitations(data.invitations);
    } catch (cause) { setListError(cause instanceof Error ? cause.message : "Could not load invitations."); }
  }, [url]);
  useEffect(() => { void loadInvitations(); }, [loadInvitations]);
  useEffect(() => {
    if (!newLinkInvitation || !invitations?.some(({ _id }) => _id === newLinkInvitation)) return;
    document.getElementById(`share-invitation-${newLinkInvitation}`)?.focus();
    setNewLinkInvitation("");
  }, [newLinkInvitation, invitations]);

  useEffect(() => {
    setEligible(null);
    setSelected([]);
    setEligibilityError("");
    if (!validRecipient || !familyHasMembers || !published || !events.length) return;
    const controller = new AbortController();
    const query = new URLSearchParams({ recipientType: type, recipientId: id });
    void workspaceApi<{ eligibleEventIds: string[] }>(url + "/eligibility?" + query, { signal: controller.signal, cache: "no-store" })
      .then((data) => {
        if (controller.signal.aborted) return;
        setEligible(data.eligibleEventIds);
        if (initialEventIds) setSelected(initialEventIds.filter((eventId) => data.eligibleEventIds.includes(eventId)));
      })
      .catch((cause: unknown) => {
        if (!controller.signal.aborted) setEligibilityError(cause instanceof Error ? cause.message : "Could not load eligible events.");
      });
    return () => controller.abort();
  }, [url, type, id, validRecipient, familyHasMembers, published, events, guests, assignmentRevision, retry, initialEventIds]);

  async function prepare(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (saving || !validRecipient || !published || !selectedEligible.length) return;
    setSaving(true);
    setError("");
    setMessage("");
    try {
      const { invitationId, shareUrl } = await workspaceApi<{ invitationId: string; shareUrl?: string }>(url, {
        method: "POST", body: JSON.stringify({ recipientType: type, recipientId: id, eventIds: selectedEligible }),
      });
      setSelected([]);
      if (shareUrl) {
        setLinks((current) => ({ ...current, [invitationId]: shareUrl }));
        setNewLinkInvitation(invitationId);
      }
      setMessage(shareUrl ? "Invitation ready. Send it by email, share on WhatsApp, or copy the secure link." : "Invitation prepared and awaiting Admin approval.");
      await loadInvitations();
    } catch (cause) { setError(cause instanceof Error ? cause.message : "Could not prepare the invitation."); }
    finally { setSaving(false); }
  }

  async function manage(invitation: Invitation, action: Action) {
    if (!canApprove || saving) return;
    const confirmation = confirmations[action];
    if (confirmation && !window.confirm(confirmation)) return;
    setSaving(true);
    setError("");
    setMessage("");
    try {
      const endpoint = url + "/" + invitation._id + "/" + action;
      if (action === "approve" || action === "share-link") {
        if (action === "approve" && approval?.invitationId !== invitation._id) return;
        const token = links[invitation._id] ? new URL(links[invitation._id]).pathname.split("/").at(-1) : undefined;
        const body = action === "approve" ? JSON.stringify({ review: approval?.review, token: approval?.replacesLink ? undefined : token }) : undefined;
        const { shareUrl } = await workspaceApi<{ shareUrl: string }>(endpoint, { method: "POST", body });
        setApproval(null);
        setLinks((current) => ({ ...current, [invitation._id]: shareUrl }));
        setMessage(action === "approve" ? "Invitation approved. Send an email, share on WhatsApp, or copy the secure link." : "New link created. The previous link is no longer valid.");
      } else if (action === "send") {
        const token = new URL(links[invitation._id]).pathname.split("/").at(-1);
        const result = await workspaceApi<{ sentCount: number }>(endpoint, { method: "POST", body: JSON.stringify({ token }) });
        setMessage(result.sentCount + (result.sentCount === 1 ? " email accepted for delivery." : " emails accepted for delivery."));
      } else {
        await workspaceApi(endpoint, { method: "POST" });
        if (approval?.invitationId === invitation._id) setApproval(null);
        setLinks((current) => {
          const next = { ...current };
          delete next[invitation._id];
          return next;
        });
        setMessage(action === "revoke" ? "Invitation revoked." : "Invitation rejected.");
      }
      await loadInvitations();
    } catch (cause) { setError(cause instanceof Error ? cause.message : "Could not update the invitation."); }
    finally { setSaving(false); }
  }

  async function reviewAddresses(invitation: Invitation) {
    setSaving(true);
    setApproval(null);
    setError("");
    setMessage("");
    try {
      const token = links[invitation._id] ? new URL(links[invitation._id]).pathname.split("/").at(-1) : undefined;
      const review = await workspaceApi<ApprovalReview>(url + "/" + invitation._id + "/approve", {
        cache: "no-store", headers: token ? { "X-Invitation-Link-Token": token } : undefined,
      });
      setApproval({ ...review, invitationId: invitation._id });
    } catch (cause) { setError(cause instanceof Error ? cause.message : "Could not load recipient addresses."); }
    finally { setSaving(false); }
  }

  async function copyLink(link: string) {
    setError("");
    setMessage("");
    try { await navigator.clipboard.writeText(link); setMessage("Invitation link copied."); }
    catch { setError("Clipboard access is unavailable. Select and copy the link manually."); }
  }

  async function reuseLink(event: FormEvent<HTMLFormElement>, invitationId: string) {
    event.preventDefault();
    if (!canApprove || saving) return;
    setError("");
    setMessage("");
    const urlInput = String(new FormData(event.currentTarget).get("invitationLink") ?? "").trim();
    let pasted: URL | null = null;
    try { pasted = new URL(urlInput); } catch { /* Show the validation message below. */ }
    const token = pasted && ["https:", "http:"].includes(pasted.protocol) && !pasted.username && !pasted.password
      ? /^\/wedding-invitation\/([A-Za-z0-9_-]{43})$/.exec(pasted.pathname)?.[1]
      : undefined;
    if (!token) {
      setError("Paste the original wedding invitation URL.");
      return;
    }
    setSaving(true);
    try {
      const { shareUrl } = await workspaceApi<{ shareUrl: string }>(url + "/" + invitationId + "/share-link", {
        method: "PUT", body: JSON.stringify({ token }),
      });
      setLinks((current) => ({ ...current, [invitationId]: shareUrl }));
      setReusingLink("");
      setMessage("Existing invitation link ready to share.");
    } catch (cause) { setError(cause instanceof Error ? cause.message : "Could not verify the invitation link."); }
    finally { setSaving(false); }
  }

  return <section id="invitations" className={`${styles.panel} ${styles.guestFlow}`} aria-labelledby="guest-invitations-title">
    <h2 id="guest-invitations-title">Send Invitations</h2>
    <p>{canApprove ? "Create a secure invitation for the selected guests and events, then choose how to share it." : "Choose the guests and events, then send the invitation to an Admin for approval."}</p>
    {error && <p className={styles.error} role="alert">{error}</p>}
    {message && <p className={styles.success} role="status">{message}</p>}
    <form className={styles.editorForm} onSubmit={(event) => void prepare(event)}>
      <GuestRecipientPicker selection={selection} guests={guests} families={families} disabled={saving} onChange={(recipient) => {
        setEligible(null);
        setSelected([]);
        setError("");
        setMessage("");
        onSelectionChange(recipient);
      }} />
      {!published || !events.length ? <p className={styles.notice}>{canApprove ? "Publish the website and at least one event before preparing invitations." : "Ask an Admin to publish the website and at least one event before preparing invitations."}</p>
        : validRecipient && (!familyHasMembers ? <p className={styles.notice}>Add at least one guest to this family before inviting it.</p>
          : eligibilityError ? <div role="alert"><p>{eligibilityError}</p><button className={styles.secondary} type="button" onClick={() => setRetry((current) => current + 1)}>Retry loading eligibility</button></div>
          : eligible === null ? <p role="status">Loading eligible events...</p>
          : !eligibleEvents.length ? <p className={styles.notice}>{type === "FAMILY" ? "No events are shared by every member of this family. Update event selections or invite members individually." : "This guest has no saved events. Assign events in Guests & Families first."}</p>
          : <>
            {type === "FAMILY" && <p className={styles.guestFieldHelp}>Only events shared by every family member appear here.</p>}
            <GuestEventChoices label="Eligible events" events={eligibleEvents} selected={selectedEligible} disabled={saving} onChange={(eventId, checked) => {
              setSelected((current) => checked ? [...current, eventId] : current.filter((entry) => entry !== eventId));
            }} />
          </>)}
      <div className={styles.actions}><button className={styles.primary} disabled={saving || !published || !validRecipient || !selectedEligible.length} type="submit">{canApprove ? "Create invitation" : "Prepare for Admin approval"}</button></div>
    </form>

    <hr className={styles.divider} />
    <h3>Invitation status</h3>
    {listError ? <div role="alert"><p>{listError}</p><button className={styles.secondary} type="button" onClick={() => void loadInvitations()}>Retry invitations</button></div>
      : !invitations ? <p role="status">Loading invitations...</p>
      : !invitations.length ? <p>No invitations yet.</p>
      : <ul className={styles.guestInvitationList}>{invitations.map((invitation) => {
        const name = invitation.recipientType === "FAMILY" ? families.find((entry) => entry._id === invitation.recipientId)?.familyName : guests.find((entry) => entry._id === invitation.recipientId)?.fullName;
        const titles = invitation.eventIds.map((eventId) => eventTitles.get(eventId) ?? "Unavailable event");
        const approved = invitation.status === "APPROVED" || invitation.status === "SENT";
        const expired = Boolean(approved && invitation.expiresAt && Date.parse(invitation.expiresAt) <= Date.now());
        const active = approved && !expired;
        const link = active ? links[invitation._id] : undefined;
        const whatsappUrl = link && "https://wa.me/?" + new URLSearchParams({
          text: `Hi${name ? ` ${name}` : ""}! We’d love for you to celebrate our wedding with us. Open your invitation for the details and to RSVP:\n${link}`,
        });
        const allowance = invitation.guestAllowances?.reduce((total, item) => total + BigInt(item.headcount), BigInt(0))
          ?? BigInt(invitation.guestIds.length);
        return <li key={invitation._id}>
          <div className={styles.guestInvitationHeading}>
            <div><strong>{name || (invitation.recipientType === "FAMILY" ? "Family group" : "Guest")}</strong>
              <p>Up to {allowance.toLocaleString("en-IN")} {allowance === BigInt(1) ? "person" : "people"} per event</p>
              <p>{titles.join(", ")}</p></div>
            <span className={styles.memberBadge}>{expired ? statusLabels.EXPIRED : statusLabels[invitation.status]}</span>
          </div>
          {canApprove && invitation.status === "PENDING_APPROVAL" && <div className={styles.actions}>
            <button className={styles.primary} disabled={saving} type="button" onClick={() => void reviewAddresses(invitation)}>Review recipients</button>
            <button className={styles.secondary} disabled={saving} type="button" onClick={() => void manage(invitation, "reject")}>Reject</button>
          </div>}
          {canApprove && active && <div className={styles.actions}>
            <button className={styles.secondary} disabled={saving} type="button" onClick={() => void reviewAddresses(invitation)}>Review changed email addresses</button>
            {!link && <button className={styles.secondary} disabled={saving} type="button" onClick={() => setReusingLink(invitation._id)}>Use existing link</button>}
            {!link && invitation.status === "APPROVED" && <button className={styles.secondary} disabled={saving} type="button" onClick={() => void manage(invitation, "share-link")}>Replace link</button>}
            <button className={styles.danger} disabled={saving} type="button" onClick={() => void manage(invitation, "revoke")}>Revoke</button>
          </div>}
          {canApprove && active && !link && reusingLink === invitation._id && <form className={styles.editorForm} onSubmit={(event) => void reuseLink(event, invitation._id)}>
            <label>Original invitation URL<input required name="invitationLink" type="url" maxLength={2048} /></label>
            <p>Paste the URL from the original invitation email or your saved copy.</p>
            <div className={styles.actions}>
              <button className={styles.primary} disabled={saving} type="submit">Verify link</button>
              <button className={styles.secondary} disabled={saving} type="button" onClick={() => setReusingLink("")}>Cancel</button>
            </div>
          </form>}
          {canApprove && approval?.invitationId === invitation._id && <div className={styles.recipientDetails}>
            <strong>Approve these email recipients</strong>
            {approval.recipients.length ? approval.recipients.map((recipient, index) => (
              <p key={index}>{recipient.name} · {recipient.email || "No email on file"}</p>
            )) : <p>No active guests remain on this invitation.</p>}
            {approval.replacesLink && <p>Approval creates a new link and invalidates the previous one.</p>}
            <div className={styles.actions}>
              <button className={styles.primary} disabled={saving || !approval.recipients.length} type="button" onClick={() => void manage(invitation, "approve")}>
                {approval.replacesLink ? "Approve and replace link" : "Approve invitation"}
              </button>
              <button className={styles.secondary} disabled={saving} type="button" onClick={() => setApproval(null)}>Cancel</button>
            </div>
          </div>}
          {canApprove && link && <div className={styles.editorForm + " " + styles.guestInvitationLink}>
            <label>Secure invitation link<input id={`share-invitation-${invitation._id}`} readOnly value={link} onFocus={(event) => event.currentTarget.select()} /></label>
            <div className={styles.actions}>
              <button className={styles.primary} disabled={saving} type="button" onClick={() => void manage(invitation, "send")}>Send Email</button>
              <button className={styles.secondary} type="button" onClick={() => void copyLink(link)}>Copy Link</button>
              {whatsappUrl && !saving && <a className={`${styles.secondary} ${styles.whatsappShare}`} href={whatsappUrl} target="_blank" rel="noopener noreferrer">Share on WhatsApp</a>}
            </div>
          </div>}
        </li>;
      })}</ul>}
  </section>;
}
