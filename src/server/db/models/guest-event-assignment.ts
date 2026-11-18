import { model, models, Schema, type InferSchemaType, type Model } from "mongoose";

const guestEventAssignmentSchema = new Schema({
  weddingId: { type: Schema.Types.ObjectId, ref: "Wedding", required: true },
  subjectType: { type: String, enum: ["GUEST", "FAMILY"], required: true },
  subjectId: { type: Schema.Types.ObjectId, required: true },
  eventId: { type: String, required: true },
  isEligible: { type: Boolean, required: true },
  assignedBy: { type: Schema.Types.ObjectId, ref: "Account", required: true },
}, { timestamps: true, collection: "guestEventAssignments" });
guestEventAssignmentSchema.index({ weddingId: 1, subjectType: 1, subjectId: 1, eventId: 1 }, { unique: true });
guestEventAssignmentSchema.index({ weddingId: 1, subjectType: 1, eventId: 1, isEligible: 1 });

type GuestEventAssignmentRecord = InferSchemaType<typeof guestEventAssignmentSchema>;
export const GuestEventAssignmentModel: Model<GuestEventAssignmentRecord> = (models.GuestEventAssignment as Model<GuestEventAssignmentRecord> | undefined) ?? model<GuestEventAssignmentRecord>("GuestEventAssignment", guestEventAssignmentSchema);
