import { model, models, Schema, type InferSchemaType, type Model } from "mongoose";

const weddingAdminInvitationSchema = new Schema({
  weddingId: { type: Schema.Types.ObjectId, ref: "Wedding", required: true },
  invitedEmail: { type: String, required: true, lowercase: true, trim: true, maxlength: 254 },
  role: { type: String, enum: ["ADMIN", "MANAGER"], default: "ADMIN", required: true },
  tokenHash: { type: String, required: true, unique: true, select: false },
  status: { type: String, enum: ["PENDING", "ACCEPTED", "DECLINED", "REVOKED", "EXPIRED"], default: "PENDING", required: true },
  expiresAt: { type: Date, required: true },
  invitedBy: { type: Schema.Types.ObjectId, ref: "Account", required: true },
  acceptedBy: { type: Schema.Types.ObjectId, ref: "Account" },
  acceptedAt: { type: Date },
  declinedBy: { type: Schema.Types.ObjectId, ref: "Account" },
  declinedAt: { type: Date },
}, { timestamps: true, collection: "weddingAdminInvitations" });
weddingAdminInvitationSchema.index({ weddingId: 1, status: 1, createdAt: -1 });

type WeddingAdminInvitationRecord = InferSchemaType<typeof weddingAdminInvitationSchema>;
export const WeddingAdminInvitationModel: Model<WeddingAdminInvitationRecord> = (models.WeddingAdminInvitation as Model<WeddingAdminInvitationRecord> | undefined) ?? model<WeddingAdminInvitationRecord>("WeddingAdminInvitation", weddingAdminInvitationSchema);
