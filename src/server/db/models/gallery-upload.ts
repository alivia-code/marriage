import { model, models, Schema, type InferSchemaType, type Model } from "mongoose";

const galleryUploadSchema = new Schema({
  weddingId: { type: Schema.Types.ObjectId, ref: "Wedding", required: true },
  eventId: { type: String },
  accessLinkId: { type: Schema.Types.ObjectId, ref: "GalleryAccessLink", required: true },
  uploadedByGuestId: { type: Schema.Types.ObjectId, ref: "Guest" },
  objectKey: { type: String, required: true, select: false },
  contentType: { type: String, enum: ["image/jpeg", "image/png", "image/webp"], required: true },
  sizeBytes: { type: Number, required: true, min: 1, max: 10 * 1024 * 1024 },
  title: { type: String, trim: true, maxlength: 160, default: "" },
  alt: { type: String, trim: true, maxlength: 300, default: "" },
  caption: { type: String, trim: true, maxlength: 500, default: "" },
  approvalStatus: { type: String, enum: ["PENDING", "APPROVED", "REJECTED"], required: true, default: "PENDING" },
  reviewedBy: { type: Schema.Types.ObjectId, ref: "Account" },
  reviewedAt: { type: Date },
}, { timestamps: true, collection: "galleryUploads" });
galleryUploadSchema.index({ weddingId: 1, approvalStatus: 1, createdAt: -1 });
galleryUploadSchema.index({ weddingId: 1, eventId: 1, approvalStatus: 1 });

type GalleryUploadRecord = InferSchemaType<typeof galleryUploadSchema>;
export const GalleryUploadModel: Model<GalleryUploadRecord> = (models.GalleryUpload as Model<GalleryUploadRecord> | undefined) ?? model<GalleryUploadRecord>("GalleryUpload", galleryUploadSchema);
