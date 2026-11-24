import { z } from "zod";

export const taskPriorities = ["HIGH", "NORMAL", "LOW"] as const;
export const defaultTaskPriority = "NORMAL" as const;
export const maxTaskDescriptionLength = 1500;

const taskDetails = z.object({
  name: z.string().trim().min(1, "Enter a task name.").max(120),
  assignee: z.string().trim().min(1, "Enter the name of the person responsible.").max(120),
  description: z.string().trim().max(maxTaskDescriptionLength),
  priority: z.enum(taskPriorities),
  dueDate: z.iso.date("Enter a valid due date.").nullable(),
  eventId: z.string().trim().min(1).max(64).nullable(),
});

export const createTaskSchema = taskDetails.extend({
  description: taskDetails.shape.description.default(""),
  priority: taskDetails.shape.priority.default(defaultTaskPriority),
  dueDate: taskDetails.shape.dueDate.default(null),
  eventId: taskDetails.shape.eventId.default(null),
}).strict();
export const updateTaskSchema = taskDetails.extend({ status: z.enum(["PENDING", "COMPLETED"]) })
  .partial().strict().refine((changes) => Object.keys(changes).length > 0, "Enter a change to save.");
export const taskIdSchema = z.string().regex(/^[a-f0-9]{24}$/i);

export type TaskDetails = z.infer<typeof createTaskSchema>;
export type TaskChanges = z.infer<typeof updateTaskSchema>;
export type WeddingTask = TaskDetails & { id: string; status: NonNullable<TaskChanges["status"]> };
export type TaskEvent = { id: string; title: string; date: string };

export function changedTaskDetails(original: TaskDetails, current: TaskDetails): Partial<TaskDetails> {
  const fields = Object.keys(current) as (keyof TaskDetails)[];
  return Object.fromEntries(fields.filter((field) => original[field] !== current[field])
    .map((field) => [field, current[field]]));
}
