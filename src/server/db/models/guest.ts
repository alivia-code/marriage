import { model, models, Schema, type InferSchemaType, type Model } from "mongoose";
import { weddingSides } from "@/modules/guests/domain/wedding-side";

const guestSchema = new Schema({
  weddingId: { type: Schema.Types.ObjectId, ref: "Wedding", required: true },
  side: { type: String, enum: weddingSides, default: null },
  fullName: { type: String, required: true, trim: true, maxlength: 120 },
  allowedHeadcount: { type: Number, default: 1, min: 1, validate: Number.isSafeInteger },
  phoneNumber: { type: String, trim: true, maxlength: 20 },
  email: { type: String, lowercase: true, trim: true, maxlength: 254 },
  emailRevision: { type: Number, default: 0, select: false },
  familyGroupId: { type: Schema.Types.ObjectId, ref: "FamilyGroup" },
  notes: { type: String, trim: true, maxlength: 1000 },
  status: { type: String, enum: ["ACTIVE", "ARCHIVED"], default: "ACTIVE", required: true },
}, { timestamps: true, collection: "guests" });
guestSchema.index({ weddingId: 1, fullName: 1 });
guestSchema.index({ weddingId: 1, familyGroupId: 1 });

type GuestRecord = InferSchemaType<typeof guestSchema>;
export const GuestModel: Model<GuestRecord> = (models.Guest as Model<GuestRecord> | undefined) ?? model<GuestRecord>("Guest", guestSchema);
