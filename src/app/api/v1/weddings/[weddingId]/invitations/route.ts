import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { env } from "@/config/env";
import { assertSameOrigin } from "@/server/auth/session";
import { GuestInvitationModel } from "@/server/db/models/guest-invitation";
import { guestRecipientSchema } from "@/modules/invitations/services/guest-recipients";
import { prepareGuestInvitation } from "@/modules/invitations/services/prepare-guest-invitation";
import { errorResponse } from "@/server/errors/api-error";
import { readJson } from "@/server/http/read-json";
import { requireWeddingPlanner } from "@/modules/website/services/website-access";

type RouteProps = { params: Promise<{ weddingId: string }> };
const invitationSchema = guestRecipientSchema.extend({
  eventIds: z.array(z.string().trim().min(1).max(64)).min(1).max(30),
});

export async function GET(request: NextRequest, { params }: RouteProps) {
  try {
    const { weddingId } = await params;
    await requireWeddingPlanner(request, weddingId);
    const invitations = await GuestInvitationModel.find({ weddingId }).select("recipientType recipientId guestIds guestAllowances eventIds status expiresAt approvedAt revokedAt createdAt").sort({ createdAt: -1 }).lean();
    return NextResponse.json({ success: true, message: "Invitations loaded", data: { invitations } });
  } catch (error) { return errorResponse(error); }
}

export async function POST(request: NextRequest, { params }: RouteProps) {
  try {
    assertSameOrigin(request);
    const { weddingId } = await params;
    const { account, role } = await requireWeddingPlanner(request, weddingId);
    const input = invitationSchema.parse(await readJson(request));
    const { token, ...result } = await prepareGuestInvitation(weddingId, input, role === "ADMIN" ? account._id : undefined);
    const shareUrl = token ? new URL("/wedding-invitation/" + token, env.NEXT_PUBLIC_APP_URL || request.nextUrl.origin).href : undefined;
    return NextResponse.json({ success: true, message: shareUrl ? "Invitation ready to share" : "Invitation prepared for approval",
      data: { ...result, ...(shareUrl ? { shareUrl } : {}) },
    }, { status: 201, headers: { "Cache-Control": "private, no-store" } });
  } catch (error) { return errorResponse(error); }
}
