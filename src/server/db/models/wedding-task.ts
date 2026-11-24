import mongoose, { type InferSchemaType, type Model } from "mongoose";
import { defaultTaskPriority, maxTaskDescriptionLength, taskPriorities } from "@/modules/tasks/task-schema";

const { model, models, Schema } = mongoose;

const weddingTaskSchema = new Schema({
  weddingId: { type: Schema.Types.ObjectId, ref: "Wedding", required: true },
  name: { type: String, required: true, trim: true, maxlength: 120 },
  assignee: { type: String, required: true, trim: true, maxlength: 120 },
  description: { type: String, trim: true, maxlength: maxTaskDescriptionLength, default: "" },
  priority: { type: String, enum: taskPriorities, default: defaultTaskPriority },
  dueDate: { type: String, default: null },
  eventId: { type: String, default: null },
  createdByAccountId: { type: Schema.Types.ObjectId, ref: "Account" },
  reminderAttemptedDates: { type: [String], default: undefined, select: false },
  status: { type: String, enum: ["PENDING", "COMPLETED"], required: true, default: "PENDING" },
}, { timestamps: true, collection: "weddingTasks" });

weddingTaskSchema.index({ weddingId: 1, createdAt: 1, _id: 1 });
weddingTaskSchema.index({ weddingId: 1, status: 1, dueDate: 1 });

type WeddingTaskRecord = InferSchemaType<typeof weddingTaskSchema>;
export const WeddingTaskModel = (models.WeddingTask as Model<WeddingTaskRecord> | undefined)
  ?? model<WeddingTaskRecord>("WeddingTask", weddingTaskSchema);
