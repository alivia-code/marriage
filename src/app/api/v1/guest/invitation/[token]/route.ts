import { NextRequest, NextResponse } from "next/server";
import { errorResponse } from "@/server/errors/api-error";
import { getAuthorizedGuestInvitation } from "@/modules/invitations/services/guest-invitation";

export async function GET(_request: NextRequest, { params }: { params: Promise<{ token: string }> }) {
  try {
    const { token } = await params;
    const invitation = await getAuthorizedGuestInvitation(token);
    return NextResponse.json({ success: true, message: "Invitation loaded", data: { weddingSlug: invitation.weddingSlug, weddingTitle: invitation.weddingTitle, couple: invitation.couple, guests: invitation.guests, events: invitation.events } }, { headers: { "Cache-Control": "private, no-store" } });
  } catch (error) { return errorResponse(error); }
}
