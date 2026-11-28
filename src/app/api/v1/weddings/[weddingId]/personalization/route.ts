import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { assertSameOrigin, enforceAuthRateLimit } from "@/server/auth/session";
import { WeddingModel } from "@/server/db/models/wedding";
import { WebsiteDraftModel } from "@/server/db/models/website-draft";
import { ApiError, errorResponse } from "@/server/errors/api-error";
import { readJson } from "@/server/http/read-json";
import { personalizationFields, photoSlotSchema, readPersonalization } from "@/modules/website/personalization";
import { prepareWeddingPhoto } from "@/modules/website/services/personalization-photo";
import { requireWeddingAdmin, requireWeddingPlanner } from "@/modules/website/services/website-access";

type Props = { params: Promise<{ weddingId: string }> };
const name = z.string().trim().min(1).max(120);
const saveSchema = z.object({
  fields: personalizationFields, complete: z.boolean().default(false),
  names: z.object({ bride: name, groom: name }).optional(),
});
const headers = { "Cache-Control": "private, no-store" };

function notFound() {
  return new ApiError({ code: "NOT_FOUND", message: "Wedding draft not found.", status: 404 });
}

async function authorize(request: NextRequest, params: Props["params"]) {
  assertSameOrigin(request);
  const { weddingId } = await params;
  const access = await requireWeddingAdmin(request, weddingId);
  if (!await WeddingModel.exists({ _id: access.weddingId, status: "ACTIVE" })) throw notFound();
  return access;
}

export async function GET(request: NextRequest, { params }: Props) {
  try {
    const { weddingId } = await params;
    const coupleOnly = request.nextUrl.searchParams.get("slot") === "couple";
    const access = await (coupleOnly ? requireWeddingPlanner : requireWeddingAdmin)(request, weddingId);
    const [wedding, draft] = await Promise.all([
      WeddingModel.exists({ _id: access.weddingId, status: "ACTIVE" }),
      WebsiteDraftModel.findOne({ weddingId: access.weddingId })
        .select(coupleOnly ? "personalization.photos.couple" : "personalization.photos").lean(),
    ]);
    if (!wedding || !draft) throw notFound();
    const { photos } = readPersonalization(draft.personalization);
    return NextResponse.json({ success: true, data: coupleOnly ? { photo: photos.couple ?? null } : { photos } }, { headers });
  } catch (error) { return errorResponse(error); }
}

export async function PATCH(request: NextRequest, { params }: Props) {
  try {
    const { weddingId, account } = await authorize(request, params);
    const { fields, complete, names } = saveSchema.parse(await readJson(request));
    const saved = await WebsiteDraftModel.updateOne({ weddingId }, {
      $set: {
        "personalization.fields": fields, updatedBy: account._id, ...(complete ? { setupStatus: "COMPLETE" } : {}),
        ...(names ? { "content.bride": names.bride, "content.groom": names.groom } : {}),
      },
    });
    if (!saved.matchedCount) throw notFound();
    return NextResponse.json({ success: true, data: { fields } }, { headers });
  } catch (error) { return errorResponse(error); }
}

export async function PUT(request: NextRequest, { params }: Props) {
  try {
    const { weddingId, account } = await authorize(request, params);
    const slot = photoSlotSchema.parse(request.nextUrl.searchParams.get("slot"));
    await enforceAuthRateLimit(request, "wedding-photo", account._id.toString(), 30, "identifier");
    const photo = await prepareWeddingPhoto(request);
    const saved = await WebsiteDraftModel.updateOne({ weddingId }, {
      $set: { [`personalization.photos.${slot}`]: photo, updatedBy: account._id },
    });
    if (!saved.matchedCount) throw notFound();
    return NextResponse.json({ success: true, data: { photo } }, { headers });
  } catch (error) { return errorResponse(error); }
}

export async function DELETE(request: NextRequest, { params }: Props) {
  try {
    const { weddingId, account } = await authorize(request, params);
    const slot = photoSlotSchema.parse(request.nextUrl.searchParams.get("slot"));
    const saved = await WebsiteDraftModel.updateOne({ weddingId }, {
      $unset: { [`personalization.photos.${slot}`]: "" }, $set: { updatedBy: account._id },
    });
    if (!saved.matchedCount) throw notFound();
    return NextResponse.json({ success: true, data: { photo: null } }, { headers });
  } catch (error) { return errorResponse(error); }
}
