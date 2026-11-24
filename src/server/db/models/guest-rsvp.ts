import { model, models, Schema, type InferSchemaType, type Model } from "mongoose";

const guestRsvpSchema = new Schema({
  weddingId: { type: Schema.Types.ObjectId, ref: "Wedding", required: true },
  guestId: { type: Schema.Types.ObjectId, ref: "Guest", required: true },
  eventId: { type: String, required: true },
  response: { type: String, enum: ["PENDING", "ACCEPTED", "DECLINED"], required: true },
  headcount: { type: Number, min: 0, validate: Number.isSafeInteger },
  respondedAt: { type: Date },
}, { timestamps: true, collection: "rsvps" });
guestRsvpSchema.index({ weddingId: 1, guestId: 1, eventId: 1 }, { unique: true });
guestRsvpSchema.index({ weddingId: 1, eventId: 1, response: 1 });

type GuestRsvpRecord = InferSchemaType<typeof guestRsvpSchema>;
export const GuestRsvpModel: Model<GuestRsvpRecord> = (models.GuestRsvp as Model<GuestRsvpRecord> | undefined) ?? model<GuestRsvpRecord>("GuestRsvp", guestRsvpSchema);
