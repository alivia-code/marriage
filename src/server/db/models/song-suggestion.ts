import { model, models, Schema, type InferSchemaType, type Model } from "mongoose";

const songSuggestionSchema = new Schema({
  weddingId: { type: Schema.Types.ObjectId, ref: "Wedding", required: true },
  guestId: { type: Schema.Types.ObjectId, ref: "Guest", required: true },
  title: { type: String, required: true, trim: true, maxlength: 160 },
  artist: { type: String, required: true, trim: true, maxlength: 120 },
  link: { type: String, trim: true, maxlength: 500 },
  dedication: { type: String, trim: true, maxlength: 500 },
}, { timestamps: true, collection: "songSuggestions" });
songSuggestionSchema.index({ weddingId: 1, createdAt: -1 });

type SongSuggestionRecord = InferSchemaType<typeof songSuggestionSchema>;
export const SongSuggestionModel: Model<SongSuggestionRecord> = (models.SongSuggestion as Model<SongSuggestionRecord> | undefined) ?? model<SongSuggestionRecord>("SongSuggestion", songSuggestionSchema);
