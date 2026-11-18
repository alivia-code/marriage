import { NextRequest, NextResponse } from "next/server";
import { Types } from "mongoose";
import { z } from "zod";
import { assertSameOrigin, enforceAuthRateLimit } from "@/server/auth/session";
import { SongSuggestionModel } from "@/server/db/models/song-suggestion";
import { SongVoteModel } from "@/server/db/models/song-vote";
import { ApiError, errorResponse } from "@/server/errors/api-error";
import { readJson } from "@/server/http/read-json";
import { getAuthorizedGuestInvitation } from "@/modules/invitations/services/guest-invitation";

const voteSchema = z.object({ guestId: z.string().regex(/^[a-f\d]{24}$/i) });

export async function POST(request: NextRequest, { params }: { params: Promise<{ token: string; songId: string }> }) {
  try {
    assertSameOrigin(request);
    const { token, songId } = await params;
    const invitation = await getAuthorizedGuestInvitation(token);
    if (!Types.ObjectId.isValid(songId)) throw new ApiError({ code: "NOT_FOUND", message: "Song suggestion not found.", status: 404 });
    const input = voteSchema.parse(await readJson(request));
    if (!invitation.guestIds.includes(input.guestId)) throw new ApiError({ code: "INVITATION_SCOPE_VIOLATION", message: "Choose a guest listed on this invitation.", status: 403 });
    if (!(await SongSuggestionModel.exists({ _id: songId, weddingId: invitation.weddingId }))) throw new ApiError({ code: "NOT_FOUND", message: "Song suggestion not found.", status: 404 });
    await enforceAuthRateLimit(request, "guest-music", `${token}:${input.guestId}`, 30);
    try {
      await SongVoteModel.create({ weddingId: new Types.ObjectId(invitation.weddingId), songId: new Types.ObjectId(songId), guestId: new Types.ObjectId(input.guestId) });
    } catch (error) {
      if (!(error && typeof error === "object" && "code" in error && error.code === 11000)) throw error;
    }
    const votes = await SongVoteModel.countDocuments({ weddingId: invitation.weddingId, songId });
    return NextResponse.json({ success: true, message: "Your vote is recorded", data: { votes } });
  } catch (error) { return errorResponse(error); }
}
