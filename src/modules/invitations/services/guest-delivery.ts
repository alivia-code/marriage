import mongoose, { type ClientSession, type Types } from "mongoose";
import { GuestModel } from "@/server/db/models/guest";
import { WeddingModel } from "@/server/db/models/wedding";
import { ApiError } from "@/server/errors/api-error";
import { normalizeRecipientAddress, recipientApproval } from "../recipient-approval";

export async function withGuestDeliveryGuard<T>(weddingId: string, operation: (session: ClientSession) => Promise<T>) {
  const session = await mongoose.startSession();
  try {
    return await session.withTransaction(async () => {
      // Take the same wedding write before reading or editing recipients. A delivery holds a
      // bounded lease through the provider call, which runs outside the retriable transaction.
      const locked = await WeddingModel.updateOne({
        _id: weddingId, status: "ACTIVE",
        $or: [{ "invitationEmailLease.until": { $exists: false } }, { "invitationEmailLease.until": { $lte: new Date() } }],
      }, { $inc: { __v: 1 } }, { session, timestamps: false });
      if (!locked.matchedCount) {
        if (!await WeddingModel.exists({ _id: weddingId, status: "ACTIVE" }).session(session)) {
          throw new ApiError({ code: "NOT_FOUND", message: "Wedding not found.", status: 404 });
        }
        throw new ApiError({ code: "INVITATION_EMAIL_IN_PROGRESS", message: "An invitation email is being sent. Please try again shortly.", status: 409 });
      }
      return operation(session);
    });
  } finally { await session.endSession(); }
}

export async function loadGuestEmailApproval(weddingId: string, guestIds: Types.ObjectId[], session?: ClientSession) {
  const guests = await GuestModel.find({ weddingId, _id: { $in: guestIds }, status: "ACTIVE" })
    .select("fullName email +emailRevision").session(session ?? null).lean();
  return {
    ...recipientApproval(guests.map((guest) => ({ guestId: guest._id.toString(), email: guest.email, revision: guest.emailRevision }))),
    recipients: guests.map((guest) => ({ name: guest.fullName, email: normalizeRecipientAddress(guest.email) })),
  };
}
