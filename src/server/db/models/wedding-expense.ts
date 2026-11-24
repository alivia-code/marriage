import { model, models, Schema, type InferSchemaType, type Model } from "mongoose";

const weddingExpenseSchema = new Schema({
  weddingId: { type: Schema.Types.ObjectId, ref: "Wedding", required: true },
  name: { type: String, trim: true, required: true, maxlength: 120 },
  amountPaise: { type: Number, required: true, min: 1 },
  category: { type: String, trim: true, default: "", maxlength: 80 },
  paid: { type: Boolean, required: true },
}, { timestamps: true, collection: "weddingExpenses" });

weddingExpenseSchema.index({ weddingId: 1, createdAt: -1, _id: -1 });

type WeddingExpenseRecord = InferSchemaType<typeof weddingExpenseSchema>;
export const WeddingExpenseModel = (models.WeddingExpense as Model<WeddingExpenseRecord> | undefined)
  ?? model<WeddingExpenseRecord>("WeddingExpense", weddingExpenseSchema);
