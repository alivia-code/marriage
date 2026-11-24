import "server-only";
import { createHash } from "node:crypto";
import { setTimeout as wait } from "node:timers/promises";
import { z } from "zod";
import { env } from "@/config/env";
import { ApiError } from "@/server/errors/api-error";

type Email = { to: string; subject: string; html: string; text: string };
const emailReceipt = z.object({ id: z.string().min(1) });

function escapeHtml(value: string) {
  return value.replace(/[&<>"']/g, (character) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[character] ?? character);
}

export class EmailDeliveryError extends ApiError {
  readonly definitelyRejected: boolean;
  constructor(definitelyRejected = false) {
    super({ code: "EMAIL_DELIVERY_FAILED", message: "Email delivery could not be confirmed. Please try again later.", status: 502 });
    this.definitelyRejected = definitelyRejected;
  }
}

function retryDelay(response: Response) {
  const header = response.headers.get("retry-after");
  if (!header) return response.status === 429 ? 1_000 : 250;
  const seconds = Number(header);
  const ms = Number.isFinite(seconds) ? seconds * 1_000 : Date.parse(header) - Date.now();
  return Number.isFinite(ms) ? Math.max(0, ms) : 1_000;
}

async function send(path: "/emails" | "/emails/batch", emails: Email[], idempotencyKey?: string) {
  if (!env.RESEND_API_KEY || !env.RESEND_FROM_EMAIL) {
    throw new ApiError({ code: "EMAIL_NOT_CONFIGURED", message: "Email delivery is not configured.", status: 503 });
  }
  const payload = emails.map(({ to, subject, ...email }) => ({
    ...email, subject: subject.replace(/[\r\n]+/g, " "), from: env.RESEND_FROM_EMAIL, to: [to],
  }));
  const body = JSON.stringify(path === "/emails" ? payload[0] : payload);
  // Identical payloads reuse the same provider key without putting addresses or links in the header.
  const key = idempotencyKey ?? createHash("sha256").update(path).update(body).digest("hex");
  let uncertain = false;
  for (let attempt = 0; attempt < 2; attempt++) {
    let response: Response;
    try {
      response = await fetch(`https://api.resend.com${path}`, {
        method: "POST",
        headers: { Authorization: `Bearer ${env.RESEND_API_KEY}`, "Content-Type": "application/json", "Idempotency-Key": key },
        body,
        signal: AbortSignal.timeout(8_000),
        redirect: "error",
      });
    } catch {
      uncertain = true;
      if (attempt === 1) throw new EmailDeliveryError();
      await wait(250);
      continue;
    }

    if (response.ok) {
      const result: unknown = await response.json().catch(() => null);
      const valid = path === "/emails"
        ? emailReceipt.safeParse(result).success
        : z.object({ data: z.array(emailReceipt).length(emails.length) }).safeParse(result).success;
      if (valid) return;
      uncertain = true;
      if (attempt === 1) throw new EmailDeliveryError();
      await wait(250);
      continue;
    }

    await response.body?.cancel().catch(() => undefined);
    // A timeout or conflict can be returned after an earlier request was accepted.
    if (response.status < 400 || response.status >= 500 || [408, 409].includes(response.status)) uncertain = true;
    const delay = retryDelay(response);
    if (attempt === 0 && delay <= 2_000 && (response.status === 409 || response.status === 429 || response.status >= 500)) {
      await wait(delay);
      continue;
    }
    console.warn("Resend rejected the email request", { status: response.status });
    throw new EmailDeliveryError(!uncertain);
  }
}

export function sendEmail(input: Email) {
  return send("/emails", [input]);
}

export function sendTaskReminderEmail(input: { taskId: string; dueDate: string; dueDateLabel: string; to: string; weddingTitle: string; taskName: string; assignee: string; checklistUrl: string }) {
  const lead = `${input.taskName} is due ${input.dueDateLabel} for ${input.weddingTitle}.`;
  const assigned = `Assigned to ${input.assignee}.`;
  return send("/emails", [{
    to: input.to,
    subject: "Wedding task reminder",
    text: `${lead}\n${assigned}\nOpen your checklist: ${input.checklistUrl}`,
    html: `<p>${escapeHtml(lead)}</p><p>${escapeHtml(assigned)}</p><p><a href="${escapeHtml(input.checklistUrl)}">Open your checklist</a></p>`,
  }], `task-reminder/${input.taskId}/${input.dueDate}`);
}

export function sendMemberInvitationEmail({ to, weddingTitle, role, invitationUrl }: { to: string; weddingTitle: string; role: string; invitationUrl: string }) {
  return sendEmail({
    to,
    subject: `Join ${weddingTitle} as ${role}`,
    html: `<p>You have been invited to join ${escapeHtml(weddingTitle)} as ${escapeHtml(role)}.</p><p><a href="${escapeHtml(invitationUrl)}">Review invitation</a> to accept or decline. This link expires in seven days.</p>`,
    text: `You have been invited to join ${weddingTitle} as ${role}. Review the invitation and choose to accept or decline: ${invitationUrl}. This link expires in seven days.`,
  });
}

export function sendWeddingInvitationEmails(input: { recipients: string[]; weddingTitle: string; invitationUrl: string }) {
  const title = escapeHtml(input.weddingTitle);
  const url = escapeHtml(input.invitationUrl);
  return send("/emails/batch", [...input.recipients].sort().map((to) => ({
    to,
    subject: `You're invited to ${input.weddingTitle}`,
    html: `<p>You are invited to celebrate ${title}.</p><p><a href="${url}">Open your private wedding invitation</a></p>`,
    text: `You are invited to celebrate ${input.weddingTitle}. Open your private wedding invitation: ${input.invitationUrl}`,
  })));
}
