import { NextRequest, NextResponse } from "next/server";
import { getGuestInvitationEligibility, guestRecipientSchema } from "@/modules/invitations/services/guest-recipients";
import { requireWeddingPlanner } from "@/modules/website/services/website-access";
import { errorResponse } from "@/server/errors/api-error";

export async function GET(request: NextRequest, { params }: { params: Promise<{ weddingId: string }> }) {
  try {
    const { weddingId } = await params;
    await requireWeddingPlanner(request, weddingId);
    const recipient = guestRecipientSchema.parse(Object.fromEntries(request.nextUrl.searchParams));
    const { eligibleEventIds } = await getGuestInvitationEligibility(weddingId, recipient);
    return NextResponse.json({ success: true, data: { eligibleEventIds } }, { headers: { "Cache-Control": "private, no-store" } });
  } catch (error) { return errorResponse(error); }
}
