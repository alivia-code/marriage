import { type Types } from "mongoose";
import { WeddingEventModel } from "@/server/db/models/wedding-event";
import { WeddingTaskModel } from "@/server/db/models/wedding-task";
import { ApiError } from "@/server/errors/api-error";
import { defaultTaskPriority, type TaskChanges, type TaskDetails, type WeddingTask } from "../task-schema";

type TaskRecord = Pick<WeddingTask, "name" | "assignee" | "status">
  & Partial<Pick<WeddingTask, "dueDate" | "eventId" | "description" | "priority">> & { _id: Types.ObjectId };

function toTask(record: TaskRecord): WeddingTask {
  return { id: record._id.toString(), name: record.name, assignee: record.assignee,
    description: record.description ?? "", priority: record.priority ?? defaultTaskPriority,
    dueDate: record.dueDate ?? null, eventId: record.eventId ?? null, status: record.status };
}

async function assertAvailableEvent(weddingId: Types.ObjectId, eventId: string | null | undefined) {
  if (eventId && !await WeddingEventModel.exists({ weddingId, eventKey: eventId, isIncludedInDraft: true })) {
    throw new ApiError({ code: "TASK_EVENT_UNAVAILABLE", status: 422, message: "That event is no longer available. Choose another event or remove the link." });
  }
}

function taskNotFound() {
  return new ApiError({ code: "TASK_NOT_FOUND", status: 404, message: "This task was not found. Reload the checklist to see your current tasks." });
}

export async function listWeddingTasks(weddingId: Types.ObjectId) {
  const [tasks, events] = await Promise.all([
    WeddingTaskModel.find({ weddingId }).sort({ createdAt: 1, _id: 1 }).lean(),
    WeddingEventModel.find({ weddingId, isIncludedInDraft: true })
      .sort({ "draftData.date": 1, "draftData.startTime": 1 })
      .select("eventKey draftData.title draftData.date").lean(),
  ]);
  return { tasks: tasks.map(toTask), events: events.map(({ eventKey, draftData }) => ({
    id: eventKey, title: draftData.title, date: draftData.date,
  })) };
}

export async function createWeddingTask(weddingId: Types.ObjectId, createdByAccountId: Types.ObjectId, details: TaskDetails) {
  await assertAvailableEvent(weddingId, details.eventId);
  return toTask(await WeddingTaskModel.create({ weddingId, createdByAccountId, ...details }));
}

export async function updateWeddingTask(weddingId: Types.ObjectId, taskId: string, changes: TaskChanges) {
  await assertAvailableEvent(weddingId, changes.eventId);
  const record = await WeddingTaskModel.findOneAndUpdate(
    { weddingId, _id: taskId }, { $set: changes }, { new: true, runValidators: true },
  ).lean();
  if (!record) throw taskNotFound();
  return toTask(record);
}

export async function deleteWeddingTask(weddingId: Types.ObjectId, taskId: string) {
  const result = await WeddingTaskModel.deleteOne({ weddingId, _id: taskId });
  if (!result.deletedCount) throw taskNotFound();
}
