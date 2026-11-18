import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { assertSameOrigin } from "@/server/auth/session";
import { FamilyGroupModel } from "@/server/db/models/family-group";
import { errorResponse } from "@/server/errors/api-error";
import { readJson } from "@/server/http/read-json";
import { requireWeddingAdmin } from "@/modules/website/services/website-access";

type RouteProps = { params: Promise<{ weddingId: string }> };
const familySchema = z.object({ familyName: z.string().trim().min(1).max(160), notes: z.string().trim().max(1000).optional() });

export async function GET(request: NextRequest, { params }: RouteProps) {
  try {
    const { weddingId } = await params;
    await requireWeddingAdmin(request, weddingId);
    const families = await FamilyGroupModel.find({ weddingId }).sort({ familyName: 1 }).lean();
    return NextResponse.json({ success: true, message: "Family groups loaded", data: { families } });
  } catch (error) { return errorResponse(error); }
}

export async function POST(request: NextRequest, { params }: RouteProps) {
  try {
    assertSameOrigin(request);
    const { weddingId } = await params;
    await requireWeddingAdmin(request, weddingId);
    const input = familySchema.parse(await readJson(request));
    const family = await FamilyGroupModel.create({ weddingId, familyName: input.familyName, notes: input.notes ?? "" });
    return NextResponse.json({ success: true, message: "Family group created", data: { family: { id: family.id, familyName: family.familyName } } }, { status: 201 });
  } catch (error) { return errorResponse(error); }
}
