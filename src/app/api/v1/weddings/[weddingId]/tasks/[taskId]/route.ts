import type { NextRequest } from "next/server";
import { deleteWeddingTask, updateWeddingTask } from "@/modules/tasks/services/wedding-tasks";
import { taskIdSchema, updateTaskSchema } from "@/modules/tasks/task-schema";
import { requireWeddingPlanner } from "@/modules/website/services/website-access";
import { assertSameOrigin } from "@/server/auth/session";
import { ApiError, errorResponse } from "@/server/errors/api-error";
import { readJson } from "@/server/http/read-json";

type RouteProps = { params: Promise<{ weddingId: string; taskId: string }> };

async function taskAccess(request: NextRequest, { params }: RouteProps) {
  assertSameOrigin(request);
  const { weddingId, taskId } = await params;
  const access = await requireWeddingPlanner(request, weddingId);
  if (!taskIdSchema.safeParse(taskId).success) {
    throw new ApiError({ code: "TASK_NOT_FOUND", status: 404, message: "This task was not found." });
  }
  return { weddingId: access.weddingId, taskId };
}

export async function PATCH(request: NextRequest, props: RouteProps) {
  try {
    const { weddingId, taskId } = await taskAccess(request, props);
    const changes = updateTaskSchema.parse(await readJson(request));
    const task = await updateWeddingTask(weddingId, taskId, changes);
    return Response.json({ success: true, data: { task } });
  } catch (error) { return errorResponse(error); }
}

export async function DELETE(request: NextRequest, props: RouteProps) {
  try {
    const { weddingId, taskId } = await taskAccess(request, props);
    await deleteWeddingTask(weddingId, taskId);
    return Response.json({ success: true, data: { deleted: true } });
  } catch (error) { return errorResponse(error); }
}
