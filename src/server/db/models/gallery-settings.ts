import { model, models, Schema, type InferSchemaType, type Model } from "mongoose";

const gallerySettingsSchema = new Schema({
  weddingId: { type: Schema.Types.ObjectId, ref: "Wedding", required: true, unique: true },
  enabled: { type: Boolean, default: false, required: true },
  uploadsAllowed: { type: Boolean, default: false, required: true },
  publicWebsiteEnabled: { type: Boolean, default: false, required: true },
  requireApproval: { type: Boolean, default: true, required: true },
}, { timestamps: true, collection: "gallerySettings" });

type GallerySettingsRecord = InferSchemaType<typeof gallerySettingsSchema>;
export const GallerySettingsModel: Model<GallerySettingsRecord> = (models.GallerySettings as Model<GallerySettingsRecord> | undefined) ?? model<GallerySettingsRecord>("GallerySettings", gallerySettingsSchema);
