import { model, models, Schema, type InferSchemaType, type Model } from "mongoose";

const weddingSchema = new Schema({
  ownerAccountId: { type: Schema.Types.ObjectId, ref: "Account", required: true },
  weddingTitle: { type: String, required: true, trim: true, maxlength: 160 },
  slug: { type: String, required: true, unique: true, lowercase: true, trim: true },
  weddingDate: { type: Date },
  location: {
    venue: { type: String, trim: true, maxlength: 200 },
    city: { type: String, trim: true, maxlength: 100 },
    state: { type: String, trim: true, maxlength: 100 },
    country: { type: String, trim: true, maxlength: 100 },
    latitude: { type: Number, min: -90, max: 90 },
    longitude: { type: Number, min: -180, max: 180 },
  },
  websiteVisibility: { type: String, enum: ["HIDDEN", "PUBLIC"], default: "HIDDEN", required: true },
  invitationEmailLease: { id: String, until: Date },
  budgetPaise: { type: Number, min: 0, default: null },
  status: { type: String, enum: ["ACTIVE", "DELETION_IN_PROGRESS", "DELETED"], default: "ACTIVE", required: true },
}, { timestamps: true, collection: "weddings" });
weddingSchema.index({ ownerAccountId: 1 }, { unique: true, partialFilterExpression: { status: "ACTIVE" } });

type WeddingRecord = InferSchemaType<typeof weddingSchema>;
export const WeddingModel: Model<WeddingRecord> = (models.Wedding as Model<WeddingRecord> | undefined) ?? model<WeddingRecord>("Wedding", weddingSchema);
