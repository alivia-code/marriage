import { model, models, Schema, type InferSchemaType, type Model } from "mongoose";

const websitePublicationSchema = new Schema({
  weddingId: { type: Schema.Types.ObjectId, ref: "Wedding", required: true },
  version: { type: Number, required: true },
  schemaVersion: { type: Number, required: true },
  templateId: { type: String, enum: ["EDITORIAL_ROMANCE", "MODERN_CLASSIC", "INDIAN_CONTEMPORARY", "INTIMATE_CELEBRATION"], required: true },
  publishedContent: { type: Schema.Types.Mixed, required: true },
  personalization: Schema.Types.Mixed,
  publishedBy: { type: Schema.Types.ObjectId, ref: "Account", required: true },
  publishedAt: { type: Date, required: true },
  isCurrent: { type: Boolean, default: true, required: true },
}, { timestamps: true, collection: "websitePublications", minimize: false });
websitePublicationSchema.index({ weddingId: 1, version: 1 }, { unique: true });
websitePublicationSchema.index({ weddingId: 1, isCurrent: 1 }, { unique: true, partialFilterExpression: { isCurrent: true } });

type WebsitePublicationRecord = InferSchemaType<typeof websitePublicationSchema>;
export const WebsitePublicationModel: Model<WebsitePublicationRecord> = (models.WebsitePublication as Model<WebsitePublicationRecord> | undefined) ?? model<WebsitePublicationRecord>("WebsitePublication", websitePublicationSchema);
