import { model, models, Schema, type Model } from "mongoose";

const authRateLimitSchema = new Schema({
  key: { type: String, required: true, unique: true, select: false },
  attempts: { type: Number, required: true, default: 0 },
  windowStartedAt: { type: Date, required: true },
  expiresAt: { type: Date, required: true },
}, { collection: "authRateLimits" });
authRateLimitSchema.index({ expiresAt: 1 }, { expireAfterSeconds: 0 });

type AuthRateLimitRecord = { key: string; attempts: number; windowStartedAt: Date; expiresAt: Date };
export const AuthRateLimitModel: Model<AuthRateLimitRecord> = (models.AuthRateLimit as Model<AuthRateLimitRecord> | undefined) ?? model<AuthRateLimitRecord>("AuthRateLimit", authRateLimitSchema);
