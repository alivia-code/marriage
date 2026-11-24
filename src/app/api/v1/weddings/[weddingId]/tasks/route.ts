import type { NextRequest } from "next/server";
import { createWeddingTask, listWeddingTasks } from "@/modules/tasks/services/wedding-tasks";
import { createTaskSchema } from "@/modules/tasks/task-schema";
import { requireWeddingPlanner } from "@/modules/website/services/website-access";
import { assertSameOrigin } from "@/server/auth/session";
import { errorResponse } from "@/server/errors/api-error";
import { readJson } from "@/server/http/read-json";

type RouteProps = { params: Promise<{ weddingId: string }> };

export async function GET(request: NextRequest, { params }: RouteProps) {
  try {
    const { weddingId } = await params;
    const access = await requireWeddingPlanner(request, weddingId);
    return Response.json({ success: true, data: await listWeddingTasks(access.weddingId) }, {
      headers: { "Cache-Control": "private, no-store" },
    });
  } catch (error) { return errorResponse(error); }
}

export async function POST(request: NextRequest, { params }: RouteProps) {
  try {
    assertSameOrigin(request);
    const { weddingId } = await params;
    const access = await requireWeddingPlanner(request, weddingId);
    const details = createTaskSchema.parse(await readJson(request));
    const task = await createWeddingTask(access.weddingId, details);
    return Response.json({ success: true, data: { task } }, { status: 201 });
  } catch (error) { return errorResponse(error); }
}
