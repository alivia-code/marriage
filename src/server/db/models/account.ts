import { model, models, Schema, type InferSchemaType, type Model } from "mongoose";

const accountSchema = new Schema({
  fullName: { type: String, required: true, trim: true, maxlength: 120 },
  phoneNumber: { type: String, unique: true, sparse: true, trim: true },
  email: { type: String, unique: true, sparse: true, lowercase: true, trim: true },
  emailVerifiedFor: { type: String, select: false },
  passwordEmailVerifiedFor: { type: String, select: false },
  authVersion: { type: Number },
  googleSubject: { type: String, unique: true, sparse: true, select: false },
  passwordHash: { type: String, select: false },
  recoveryCodeHash: { type: String, select: false },
  accountStatus: { type: String, enum: ["ACTIVE", "SUSPENDED"], default: "ACTIVE", required: true },
}, { timestamps: true, collection: "users" });

export type AccountRecord = InferSchemaType<typeof accountSchema>;
export const AccountModel: Model<AccountRecord> = (models.Account as Model<AccountRecord> | undefined) ?? model<AccountRecord>("Account", accountSchema);
