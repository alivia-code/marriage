import { env } from "@/config/env";
import { ApiError } from "@/server/errors/api-error";

function escapeHtml(value: string) {
  return value.replace(/[&<>"']/g, (character) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[character] ?? character);
}

export async function sendEmail(input: { to: string; subject: string; html: string; text: string }) {
  if (!env.RESEND_API_KEY || !env.RESEND_FROM_EMAIL) throw new ApiError({ code: "EMAIL_NOT_CONFIGURED", message: "Email delivery is not configured.", status: 503 });
  const response = await fetch("https://api.resend.com/emails", {
    method: "POST",
    headers: { Authorization: `Bearer ${env.RESEND_API_KEY}`, "Content-Type": "application/json" },
    body: JSON.stringify({
      from: env.RESEND_FROM_EMAIL,
      to: [input.to],
      subject: input.subject,
      html: input.html,
      text: input.text,
    }),
    signal: AbortSignal.timeout(10_000),
  });
  if (!response.ok) throw new ApiError({ code: "EMAIL_DELIVERY_FAILED", message: "The invitation email could not be delivered. You can still share its secure link manually.", status: 502 });
}

export async function sendWeddingInvitationEmail(input: { to: string; weddingTitle: string; invitationUrl: string }) {
  const title = escapeHtml(input.weddingTitle);
  const url = escapeHtml(input.invitationUrl);
  return sendEmail({ to: input.to, subject: `You're invited to ${input.weddingTitle}`, html: `<p>You are invited to celebrate ${title}.</p><p><a href="${url}">Open your private wedding invitation</a></p>`, text: `You are invited to celebrate ${input.weddingTitle}. Open your private wedding invitation: ${input.invitationUrl}` });
}
