import { model, models, Schema, type InferSchemaType, type Model } from "mongoose";

const sessionSchema = new Schema({
  accountId: { type: Schema.Types.ObjectId, ref: "Account", required: true, index: true },
  authVersion: { type: Number },
  sessionTokenHash: { type: String, required: true, unique: true, select: false },
  expiresAt: { type: Date, required: true },
}, { timestamps: true, collection: "sessions" });
sessionSchema.index({ expiresAt: 1 }, { expireAfterSeconds: 0 });

type SessionRecord = InferSchemaType<typeof sessionSchema>;
export const SessionModel: Model<SessionRecord> = (models.Session as Model<SessionRecord> | undefined) ?? model<SessionRecord>("Session", sessionSchema);
