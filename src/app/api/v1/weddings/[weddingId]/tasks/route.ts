import type { NextRequest } from "next/server";
import { z } from "zod";
import { createWeddingTask, listWeddingTasks } from "@/modules/tasks/services/wedding-tasks";
import { createTaskSchema } from "@/modules/tasks/task-schema";
import { requireWeddingPlanner } from "@/modules/website/services/website-access";
import { assertSameOrigin } from "@/server/auth/session";
import { ApiError, errorResponse } from "@/server/errors/api-error";
import { WeddingMemberModel } from "@/server/db/models/wedding-member";
import { readJson } from "@/server/http/read-json";

type RouteProps = { params: Promise<{ weddingId: string }> };

export async function GET(request: NextRequest, { params }: RouteProps) {
  try {
    const { weddingId } = await params;
    const access = await requireWeddingPlanner(request, weddingId);
    const [checklist, membership] = await Promise.all([
      listWeddingTasks(access.weddingId),
      WeddingMemberModel.findOne({ weddingId: access.weddingId, accountId: access.account._id, role: access.role, membershipStatus: "ACTIVE" })
        .select("taskReminderEmails").lean(),
    ]);
    const { email, emailVerifiedFor } = access.account;
    const reminders = { enabled: membership?.taskReminderEmails ?? false, hasEmail: Boolean(email), emailVerified: Boolean(email && email === emailVerifiedFor) };
    return Response.json({ success: true, data: { ...checklist, reminders } }, {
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
    const task = await createWeddingTask(access.weddingId, access.account._id, details);
    return Response.json({ success: true, data: { task } }, { status: 201 });
  } catch (error) { return errorResponse(error); }
}

export async function PATCH(request: NextRequest, { params }: RouteProps) {
  try {
    assertSameOrigin(request);
    const { weddingId } = await params;
    const access = await requireWeddingPlanner(request, weddingId);
    const { enabled } = z.object({ enabled: z.boolean() }).parse(await readJson(request));
    const { email, emailVerifiedFor } = access.account;
    const emailVerified = Boolean(email && email === emailVerifiedFor);
    if (enabled && !emailVerified) throw new ApiError({
      code: "REMINDER_EMAIL_UNVERIFIED", status: 422, message: "Verify your account email before enabling task reminders.",
    });
    const update = await WeddingMemberModel.updateOne(
      { weddingId: access.weddingId, accountId: access.account._id, role: access.role, membershipStatus: "ACTIVE" },
      { $set: { taskReminderEmails: enabled } },
    );
    if (!update.matchedCount) throw new ApiError({ code: "NOT_FOUND", status: 404, message: "Wedding membership not found." });
    return Response.json({ success: true, data: { reminders: { enabled, hasEmail: Boolean(email), emailVerified } } });
  } catch (error) { return errorResponse(error); }
}
