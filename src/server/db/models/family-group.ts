import { model, models, Schema, type InferSchemaType, type Model } from "mongoose";
import { weddingSides } from "@/modules/guests/domain/wedding-side";

const familyGroupSchema = new Schema({
  weddingId: { type: Schema.Types.ObjectId, ref: "Wedding", required: true },
  side: { type: String, enum: weddingSides, default: null },
  familyName: { type: String, required: true, trim: true, maxlength: 160 },
  notes: { type: String, trim: true, maxlength: 1000 },
}, { timestamps: true, collection: "familyGroups" });
familyGroupSchema.index({ weddingId: 1, familyName: 1 });

type FamilyGroupRecord = InferSchemaType<typeof familyGroupSchema>;
export const FamilyGroupModel: Model<FamilyGroupRecord> = (models.FamilyGroup as Model<FamilyGroupRecord> | undefined) ?? model<FamilyGroupRecord>("FamilyGroup", familyGroupSchema);
