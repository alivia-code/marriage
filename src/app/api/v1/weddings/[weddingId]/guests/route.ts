import { NextRequest, NextResponse } from "next/server";
import { Types } from "mongoose";
import { z } from "zod";
import { weddingSideSchema } from "@/modules/guests/domain/wedding-side";
import { assertSameOrigin } from "@/server/auth/session";
import { FamilyGroupModel } from "@/server/db/models/family-group";
import { GuestModel } from "@/server/db/models/guest";
import { errorResponse } from "@/server/errors/api-error";
import { readJson } from "@/server/http/read-json";
import { requireWeddingPlanner } from "@/modules/website/services/website-access";

type RouteProps = { params: Promise<{ weddingId: string }> };
const guestSchema = z.object({
  side: weddingSideSchema.nullable().optional(),
  fullName: z.string().trim().min(1).max(120),
  phoneNumber: z.union([z.string().trim().regex(/^\+[1-9]\d{7,14}$/), z.literal("")]).optional(),
  email: z.union([z.string().trim().email().max(254), z.literal("")]).optional(),
  familyGroupId: z.string().regex(/^[a-f\d]{24}$/i).optional().or(z.literal("")),
  notes: z.string().trim().max(1000).optional(),
});

export async function GET(request: NextRequest, { params }: RouteProps) {
  try {
    const { weddingId } = await params;
    await requireWeddingPlanner(request, weddingId);
    const guests = await GuestModel.find({ weddingId, status: "ACTIVE" }).sort({ fullName: 1 }).select("fullName phoneNumber email familyGroupId notes side createdAt").lean();
    return NextResponse.json({ success: true, message: "Guests loaded", data: { guests } });
  } catch (error) { return errorResponse(error); }
}

export async function POST(request: NextRequest, { params }: RouteProps) {
  try {
    assertSameOrigin(request);
    const { weddingId } = await params;
    await requireWeddingPlanner(request, weddingId);
    const input = guestSchema.parse(await readJson(request));
    const familyGroupId = input.familyGroupId ? new Types.ObjectId(input.familyGroupId) : undefined;
    if (familyGroupId && !(await FamilyGroupModel.exists({ _id: familyGroupId, weddingId }))) {
      return NextResponse.json({ success: false, message: "Family group not found.", code: "FAMILY_NOT_FOUND" }, { status: 404 });
    }
    const guest = await GuestModel.create({ weddingId, side: input.side, fullName: input.fullName, ...(input.phoneNumber ? { phoneNumber: input.phoneNumber } : {}), ...(input.email ? { email: input.email } : {}), ...(familyGroupId ? { familyGroupId } : {}), notes: input.notes ?? "" });
    return NextResponse.json({ success: true, message: "Guest added", data: { guest: { id: guest.id, fullName: guest.fullName, phoneNumber: guest.phoneNumber, email: guest.email, familyGroupId: guest.familyGroupId?.toString() } } }, { status: 201 });
  } catch (error) { return errorResponse(error); }
}
