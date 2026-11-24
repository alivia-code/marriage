import type { Types } from "mongoose";
import { GuestModel } from "@/server/db/models/guest";
import { FamilyGroupModel } from "@/server/db/models/family-group";
import { GuestInvitationModel } from "@/server/db/models/guest-invitation";
import { GuestRsvpModel } from "@/server/db/models/guest-rsvp";
import { WeddingEventModel } from "@/server/db/models/wedding-event";
import { GalleryUploadModel } from "@/server/db/models/gallery-upload";

export async function getDashboardOverview(weddingId: Types.ObjectId, includeGallery = true) {
  const now = new Date();
  const [guests, families, invitationCounts, eventRecords, photosPending] = await Promise.all([
    GuestModel.countDocuments({ weddingId, status: "ACTIVE" }),
    FamilyGroupModel.countDocuments({ weddingId }),
    GuestInvitationModel.aggregate<{ _id: string; count: number }>([
      { $match: { weddingId, $or: [{ status: "PENDING_APPROVAL" }, { status: { $in: ["APPROVED", "SENT"] }, expiresAt: { $gt: now } }] } },
      { $group: { _id: "$status", count: { $sum: 1 } } },
    ]),
    WeddingEventModel.find({ weddingId, $or: [{ isIncludedInDraft: true }, { isPublished: true }] })
      .select("eventKey draftData publishedData isIncludedInDraft isPublished").lean(),
    includeGallery ? GalleryUploadModel.countDocuments({ weddingId, approvalStatus: "PENDING" }) : null,
  ]);
  const published = new Map(eventRecords.flatMap((record) => record.isPublished && record.publishedData ? [[record.eventKey, record.publishedData.title] as const] : []));
  const events = eventRecords.flatMap(({ isIncludedInDraft, draftData, isPublished }) => isIncludedInDraft ? [{
    id: draftData.id, title: draftData.title, date: draftData.date, startTime: draftData.startTime, endTime: draftData.endTime ?? undefined,
    venue: draftData.venue, attire: draftData.attire, published: isPublished,
  }] : []).sort((a, b) => a.date.localeCompare(b.date) || a.startTime.localeCompare(b.startTime));

  const [rsvp] = await GuestRsvpModel.aggregate<{
    totals: { _id: "ACCEPTED" | "DECLINED"; count: number }[];
    recent: { _id: Types.ObjectId; guestName: string; eventId: string; response: "ACCEPTED" | "DECLINED"; headcount?: number }[];
  }>([
    { $match: { weddingId, eventId: { $in: [...published.keys()] }, response: { $in: ["ACCEPTED", "DECLINED"] } } },
    { $lookup: {
      from: GuestModel.collection.name,
      localField: "guestId",
      foreignField: "_id",
      pipeline: [{ $match: { weddingId, status: "ACTIVE" } }, { $project: { fullName: 1 } }],
      as: "guest",
    } },
    { $unwind: "$guest" },
    { $facet: {
      totals: [{ $group: { _id: "$response", count: { $sum: 1 } } }],
      recent: [{ $sort: { respondedAt: -1, _id: -1 } }, { $limit: 4 }, { $project: { guestName: "$guest.fullName", eventId: 1, response: 1, headcount: 1 } }],
    } },
  ]);
  const count = (status: string) => invitationCounts.find((entry) => entry._id === status)?.count ?? 0;
  return {
    guests, families, photosPending, events,
    invitationsActive: count("APPROVED") + count("SENT"),
    invitationsPending: count("PENDING_APPROVAL"),
    accepted: rsvp?.totals.find((entry) => entry._id === "ACCEPTED")?.count ?? 0,
    declined: rsvp?.totals.find((entry) => entry._id === "DECLINED")?.count ?? 0,
    recent: (rsvp?.recent ?? []).map((row) => ({ id: row._id.toString(), guest: row.guestName, event: published.get(row.eventId) ?? "",
      response: row.response, headcount: row.response === "ACCEPTED" ? row.headcount ?? 1 : 0 })),
  };
}

export type DashboardOverviewData = Awaited<ReturnType<typeof getDashboardOverview>>;
