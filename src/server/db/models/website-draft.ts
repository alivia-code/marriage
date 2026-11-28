import { model, models, Schema, type InferSchemaType, type Model } from "mongoose";

const websiteDraftSchema = new Schema({
  weddingId: { type: Schema.Types.ObjectId, ref: "Wedding", required: true, unique: true },
  schemaVersion: { type: Number, required: true, default: 1 },
  templateId: { type: String, enum: ["EDITORIAL_ROMANCE", "MODERN_CLASSIC", "INDIAN_CONTEMPORARY", "INTIMATE_CELEBRATION"], required: true, default: "EDITORIAL_ROMANCE" },
  content: { type: Schema.Types.Mixed, required: true },
  personalization: Schema.Types.Mixed,
  setupStatus: { type: String, enum: ["PENDING", "COMPLETE"] },
  updatedBy: { type: Schema.Types.ObjectId, ref: "Account", required: true },
}, { timestamps: true, collection: "websiteDrafts", minimize: false });

type WebsiteDraftRecord = InferSchemaType<typeof websiteDraftSchema>;
export const WebsiteDraftModel: Model<WebsiteDraftRecord> = (models.WebsiteDraft as Model<WebsiteDraftRecord> | undefined) ?? model<WebsiteDraftRecord>("WebsiteDraft", websiteDraftSchema);
