import { NextRequest, NextResponse } from "next/server";
import { Types } from "mongoose";
import { z } from "zod";
import { assertSameOrigin, enforceAuthRateLimit } from "@/server/auth/session";
import { SongSuggestionModel } from "@/server/db/models/song-suggestion";
import { SongVoteModel } from "@/server/db/models/song-vote";
import { ApiError, errorResponse } from "@/server/errors/api-error";
import { readJson } from "@/server/http/read-json";
import { getAuthorizedGuestInvitation } from "@/modules/invitations/services/guest-invitation";

type RouteProps = { params: Promise<{ token: string }> };
const songSchema = z.object({
  guestId: z.string().regex(/^[a-f\d]{24}$/i),
  title: z.string().trim().min(1).max(160),
  artist: z.string().trim().min(1).max(120),
  link: z.union([
    z.url().refine((value) => {
      try {
        const url = new URL(value);
        return url.protocol === "https:" && ["open.spotify.com", "www.youtube.com", "youtube.com", "youtu.be"].includes(url.hostname);
      } catch {
        return false;
      }
    }),
    z.literal(""),
  ]).optional(),
  dedication: z.string().trim().max(500).optional(),
});

export async function GET(_request: NextRequest, { params }: RouteProps) {
  try {
    const { token } = await params;
    const invitation = await getAuthorizedGuestInvitation(token);
    const songs = await SongSuggestionModel.find({ weddingId: invitation.weddingId }).populate("guestId", "fullName").sort({ createdAt: -1 }).lean();
    const votes = await SongVoteModel.aggregate<{ _id: Types.ObjectId; count: number }>([
      { $match: { weddingId: new Types.ObjectId(invitation.weddingId) } },
      { $group: { _id: "$songId", count: { $sum: 1 } } },
    ]);
    const voteCounts = new Map(votes.map((vote) => [vote._id.toString(), vote.count]));
    return NextResponse.json({ success: true, message: "Guest songs loaded", data: { songs: songs.map((song) => ({ id: song._id.toString(), title: song.title, artist: song.artist, link: song.link, dedication: song.dedication, suggestedBy: typeof song.guestId === "object" && "fullName" in song.guestId ? song.guestId.fullName : "Guest", votes: voteCounts.get(song._id.toString()) ?? 0 })) } });
  } catch (error) { return errorResponse(error); }
}

export async function POST(request: NextRequest, { params }: RouteProps) {
  try {
    assertSameOrigin(request);
    const { token } = await params;
    const invitation = await getAuthorizedGuestInvitation(token);
    const input = songSchema.parse(await readJson(request));
    if (!invitation.guestIds.includes(input.guestId)) throw new ApiError({ code: "INVITATION_SCOPE_VIOLATION", message: "Choose a guest listed on this invitation.", status: 403 });
    await enforceAuthRateLimit(request, "guest-music", token, 12);
    const song = await SongSuggestionModel.create({
      weddingId: new Types.ObjectId(invitation.weddingId),
      guestId: new Types.ObjectId(input.guestId),
      title: input.title,
      artist: input.artist,
      link: input.link ?? "",
      dedication: input.dedication ?? "",
    });
    return NextResponse.json({ success: true, message: "Song suggestion added", data: { id: song.id } }, { status: 201 });
  } catch (error) { return errorResponse(error); }
}
