import mongoose, { type InferSchemaType, type Model } from "mongoose";

const { model, models, Schema } = mongoose;

const eventFields = {
  id: { type: String, required: true },
  title: { type: String, required: true, trim: true, maxlength: 120 },
  date: { type: String, required: true },
  dateLabel: { type: String, default: "", maxlength: 80 },
  startTime: { type: String, required: true },
  endTime: { type: String },
  ceremony: { type: String, default: "", maxlength: 80 },
  venue: { type: String, default: "", maxlength: 200 },
  address: { type: String, default: "", maxlength: 300 },
  description: { type: String, default: "", maxlength: 1500 },
  attire: { type: String, default: "", maxlength: 200 },
  note: { type: String, default: "", maxlength: 300 },
  mapsUrl: { type: String, default: "", maxlength: 2048 },
  youtubeLivestreamUrl: { type: String, maxlength: 2048 },
  visibility: { type: String, enum: ["PUBLIC", "PRIVATE"], required: true, default: "PUBLIC" },
};
const weddingEventSchema = new Schema({
  weddingId: { type: Schema.Types.ObjectId, ref: "Wedding", required: true },
  eventKey: { type: String, required: true },
  draftData: { type: new Schema(eventFields, { _id: false }), required: true },
  publishedData: { type: new Schema(eventFields, { _id: false }) },
  isIncludedInDraft: { type: Boolean, required: true, default: true },
  isPublished: { type: Boolean, required: true, default: false },
}, { timestamps: true, collection: "weddingEvents" });
weddingEventSchema.index({ weddingId: 1, eventKey: 1 }, { unique: true });
weddingEventSchema.index({ weddingId: 1, isPublished: 1 });

type WeddingEventRecord = InferSchemaType<typeof weddingEventSchema>;
export const WeddingEventModel: Model<WeddingEventRecord> = (models.WeddingEvent as Model<WeddingEventRecord> | undefined) ?? model<WeddingEventRecord>("WeddingEvent", weddingEventSchema);
