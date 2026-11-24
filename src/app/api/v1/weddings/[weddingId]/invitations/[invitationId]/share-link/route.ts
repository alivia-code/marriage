import { NextRequest, NextResponse } from "next/server";
import { Types } from "mongoose";
import { z } from "zod";
import { env } from "@/config/env";
import { invitationTokenHash, issueInvitationToken } from "@/modules/invitations/services/guest-invitation";
import { withGuestDeliveryGuard } from "@/modules/invitations/services/guest-delivery";
import { requireWeddingAdmin } from "@/modules/website/services/website-access";
import { assertSameOrigin } from "@/server/auth/session";
import { GuestInvitationModel } from "@/server/db/models/guest-invitation";
import { ApiError, errorResponse } from "@/server/errors/api-error";
import { readJson } from "@/server/http/read-json";

const existingLinkSchema = z.object({ token: z.string().regex(/^[A-Za-z0-9_-]{43}$/) });
const privateHeaders = { "Cache-Control": "private, no-store" };

export async function PUT(request: NextRequest, { params }: { params: Promise<{ weddingId: string; invitationId: string }> }) {
  try {
    assertSameOrigin(request);
    const { weddingId, invitationId } = await params;
    await requireWeddingAdmin(request, weddingId);
    if (!Types.ObjectId.isValid(invitationId)) throw new ApiError({ code: "NOT_FOUND", message: "Invitation not found.", status: 404 });
    const { token } = existingLinkSchema.parse(await readJson(request));
    const active = await GuestInvitationModel.exists({
      _id: invitationId, weddingId, status: { $in: ["APPROVED", "SENT"] },
      expiresAt: { $gt: new Date() }, tokenHash: invitationTokenHash(token),
    });
    if (!active) throw new ApiError({
      code: "INVITATION_LINK_INACTIVE",
      message: "This link does not match the active invitation. Check the link from the original email.",
      status: 404,
    });
    const shareUrl = new URL("/wedding-invitation/" + token, env.NEXT_PUBLIC_APP_URL || request.nextUrl.origin).href;
    return NextResponse.json({ success: true, data: { shareUrl } }, { headers: privateHeaders });
  } catch (error) { return errorResponse(error); }
}

export async function POST(request: NextRequest, { params }: { params: Promise<{ weddingId: string; invitationId: string }> }) {
  try {
    assertSameOrigin(request);
    const { weddingId, invitationId } = await params;
    await requireWeddingAdmin(request, weddingId);
    if (!Types.ObjectId.isValid(invitationId)) throw new ApiError({ code: "NOT_FOUND", message: "Approved invitation not found.", status: 404 });
    const token = issueInvitationToken();
    const result = await withGuestDeliveryGuard(weddingId, (session) => GuestInvitationModel.updateOne({
      _id: invitationId, weddingId, status: "APPROVED", expiresAt: { $gt: new Date() },
    }, { $set: { tokenHash: invitationTokenHash(token) } }, { session }).exec());
    if (!result.matchedCount) throw new ApiError({ code: "NOT_FOUND", message: "An active, approved invitation is required to replace its link.", status: 404 });
    const shareUrl = new URL("/wedding-invitation/" + token, env.NEXT_PUBLIC_APP_URL || request.nextUrl.origin).href;
    return NextResponse.json({ success: true, data: { shareUrl } }, { headers: privateHeaders });
  } catch (error) { return errorResponse(error); }
}
