import { model, models, Schema, type InferSchemaType, type Model } from "mongoose";

const guestInvitationSchema = new Schema({
  weddingId: { type: Schema.Types.ObjectId, ref: "Wedding", required: true },
  recipientType: { type: String, enum: ["GUEST", "FAMILY"], required: true },
  recipientId: { type: Schema.Types.ObjectId, required: true },
  guestIds: [{ type: Schema.Types.ObjectId, ref: "Guest", required: true }],
  guestAllowances: { type: [new Schema({
    guestId: { type: Schema.Types.ObjectId, required: true },
    headcount: { type: Number, required: true, min: 1, validate: Number.isSafeInteger },
  }, { _id: false })], default: undefined },
  eventIds: [{ type: String, required: true }],
  status: { type: String, enum: ["PENDING_APPROVAL", "APPROVED", "SENT", "REJECTED", "REVOKED", "EXPIRED"], required: true, default: "PENDING_APPROVAL" },
  tokenHash: { type: String, select: false },
  expiresAt: { type: Date },
  approvedBy: { type: Schema.Types.ObjectId, ref: "Account" },
  approvedAt: { type: Date },
  approvedEmailFingerprint: { type: String, select: false },
  approvedEmails: { type: [String], default: undefined, select: false },
  sentAt: { type: Date },
  rsvpSubmittedAt: { type: Date },
  revokedAt: { type: Date },
}, { timestamps: true, collection: "invitations" });
guestInvitationSchema.index({ weddingId: 1, status: 1, createdAt: -1 });
guestInvitationSchema.index({ tokenHash: 1 }, { unique: true, sparse: true });

type GuestInvitationRecord = InferSchemaType<typeof guestInvitationSchema>;
export const GuestInvitationModel: Model<GuestInvitationRecord> = (models.GuestInvitation as Model<GuestInvitationRecord> | undefined) ?? model<GuestInvitationRecord>("GuestInvitation", guestInvitationSchema);
