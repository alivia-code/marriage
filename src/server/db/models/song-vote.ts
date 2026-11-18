import { model, models, Schema, type InferSchemaType, type Model } from "mongoose";

const songVoteSchema = new Schema({
  weddingId: { type: Schema.Types.ObjectId, ref: "Wedding", required: true },
  songId: { type: Schema.Types.ObjectId, ref: "SongSuggestion", required: true },
  guestId: { type: Schema.Types.ObjectId, ref: "Guest", required: true },
}, { timestamps: true, collection: "songVotes" });
songVoteSchema.index({ weddingId: 1, songId: 1, guestId: 1 }, { unique: true });
songVoteSchema.index({ weddingId: 1, songId: 1 });

type SongVoteRecord = InferSchemaType<typeof songVoteSchema>;
export const SongVoteModel: Model<SongVoteRecord> = (models.SongVote as Model<SongVoteRecord> | undefined) ?? model<SongVoteRecord>("SongVote", songVoteSchema);
