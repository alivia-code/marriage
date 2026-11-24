import { model, models, Schema, type InferSchemaType, type Model } from "mongoose";

const passwordResetTokenSchema = new Schema({
  accountId: { type: Schema.Types.ObjectId, ref: "Account", required: true },
  email: { type: String },
  tokenHash: { type: String, required: true, unique: true, select: false },
  expiresAt: { type: Date, required: true },
  usedAt: { type: Date },
}, { timestamps: true, collection: "passwordResetTokens" });
passwordResetTokenSchema.index({ accountId: 1, usedAt: 1 });
passwordResetTokenSchema.index({ expiresAt: 1 }, { expireAfterSeconds: 0 });

type PasswordResetTokenRecord = InferSchemaType<typeof passwordResetTokenSchema>;
export const PasswordResetTokenModel: Model<PasswordResetTokenRecord> = (models.PasswordResetToken as Model<PasswordResetTokenRecord> | undefined) ?? model<PasswordResetTokenRecord>("PasswordResetToken", passwordResetTokenSchema);
