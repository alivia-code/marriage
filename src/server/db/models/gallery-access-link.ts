import { model, models, Schema, type InferSchemaType, type Model } from "mongoose";

const galleryAccessLinkSchema = new Schema({
  weddingId: { type: Schema.Types.ObjectId, ref: "Wedding", required: true },
  tokenHash: { type: String, required: true, unique: true, select: false },
  eventId: { type: String },
  canUpload: { type: Boolean, required: true, default: false },
  canViewApproved: { type: Boolean, required: true, default: false },
  expiresAt: { type: Date, required: true },
  revokedAt: { type: Date },
  createdBy: { type: Schema.Types.ObjectId, ref: "Account", required: true },
}, { timestamps: true, collection: "galleryAccessLinks" });
galleryAccessLinkSchema.index({ weddingId: 1, createdAt: -1 });

type GalleryAccessLinkRecord = InferSchemaType<typeof galleryAccessLinkSchema>;
export const GalleryAccessLinkModel: Model<GalleryAccessLinkRecord> = (models.GalleryAccessLink as Model<GalleryAccessLinkRecord> | undefined) ?? model<GalleryAccessLinkRecord>("GalleryAccessLink", galleryAccessLinkSchema);
