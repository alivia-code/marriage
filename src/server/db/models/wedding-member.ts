import { model, models, Schema, type InferSchemaType, type Model } from "mongoose";

const weddingMemberSchema = new Schema({
  weddingId: { type: Schema.Types.ObjectId, ref: "Wedding", required: true },
  accountId: { type: Schema.Types.ObjectId, ref: "Account", required: true },
  role: { type: String, enum: ["ADMIN", "MANAGER"], required: true },
  membershipStatus: { type: String, enum: ["ACTIVE", "INVITED", "REMOVED"], default: "ACTIVE", required: true },
  taskReminderEmails: { type: Boolean, default: false },
}, { timestamps: true, collection: "weddingMembers" });
weddingMemberSchema.set("autoIndex", true);
weddingMemberSchema.index({ weddingId: 1, accountId: 1 }, { unique: true });
weddingMemberSchema.index({ accountId: 1 }, { unique: true, partialFilterExpression: { membershipStatus: "ACTIVE" } });
weddingMemberSchema.index({ weddingId: 1, role: 1, membershipStatus: 1 });

type WeddingMemberRecord = InferSchemaType<typeof weddingMemberSchema>;
export const WeddingMemberModel: Model<WeddingMemberRecord> = (models.WeddingMember as Model<WeddingMemberRecord> | undefined) ?? model<WeddingMemberRecord>("WeddingMember", weddingMemberSchema);
