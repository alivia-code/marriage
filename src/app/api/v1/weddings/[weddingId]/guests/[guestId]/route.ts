import { NextRequest, NextResponse } from "next/server";
import { Types, type ClientSession } from "mongoose";
import { z } from "zod";
import { weddingSideSchema } from "@/modules/guests/domain/wedding-side";
import { allowedHeadcountSchema } from "@/modules/guests/domain/headcount";
import { guestContactSchema } from "@/modules/guests/domain/guest-contact";
import { assertSameOrigin } from "@/server/auth/session";
import { GuestModel } from "@/server/db/models/guest";
import { FamilyGroupModel } from "@/server/db/models/family-group";
import { ApiError, errorResponse } from "@/server/errors/api-error";
import { readJson } from "@/server/http/read-json";
import { requireWeddingPlanner } from "@/modules/website/services/website-access";
import { normalizeRecipientAddress } from "@/modules/invitations/recipient-approval";
import { withGuestDeliveryGuard } from "@/modules/invitations/services/guest-delivery";

const guestPatchSchema = z.object({
  side: weddingSideSchema.nullable().optional(),
  fullName: z.string().trim().min(1).max(120).optional(),
  allowedHeadcount: allowedHeadcountSchema.optional(),
  phoneNumber: guestContactSchema.shape.phoneNumber.optional(),
  email: guestContactSchema.shape.email.optional(),
  familyGroupId: z.string().regex(/^[a-f\d]{24}$/i).optional().or(z.literal("")),
  notes: z.string().trim().max(1000).optional(),
}).refine((value) => Object.keys(value).length > 0, "Provide at least one guest field to update.");

export async function PATCH(request: NextRequest, { params }: { params: Promise<{ weddingId: string; guestId: string }> }) {
  try {
    assertSameOrigin(request);
    const { weddingId, guestId } = await params;
    await requireWeddingPlanner(request, weddingId);
    if (!Types.ObjectId.isValid(guestId)) throw new ApiError({ code: "NOT_FOUND", message: "Guest not found.", status: 404 });
    const input = guestPatchSchema.parse(await readJson(request));
    if (input.familyGroupId && !(await FamilyGroupModel.exists({ _id: input.familyGroupId, weddingId }))) throw new ApiError({ code: "FAMILY_NOT_FOUND", message: "Family group not found.", status: 404 });
    const set: Record<string, unknown> = {};
    const unset: Record<string, 1> = {};
    for (const key of ["fullName", "notes", "side", "allowedHeadcount"] as const) if (input[key] !== undefined) set[key] = input[key];
    for (const key of ["phoneNumber", "email"] as const) {
      if (input[key] !== undefined) set[key] = input[key];
    }
    if (input.familyGroupId !== undefined) {
      if (input.familyGroupId) set.familyGroupId = input.familyGroupId;
      else unset.familyGroupId = 1;
    }
    const update = { ...(Object.keys(set).length ? { $set: set } : {}), ...(Object.keys(unset).length ? { $unset: unset } : {}) };
    const scope = { _id: guestId, weddingId, status: "ACTIVE" };
    const save = (session?: ClientSession, addressChanged = false) => GuestModel.findOneAndUpdate(scope,
      { ...update, ...(addressChanged ? { $inc: { emailRevision: 1 } } : {}) },
      { new: true, runValidators: true, session }).select("fullName phoneNumber email familyGroupId notes side allowedHeadcount").lean();
    const changesContact = input.email !== undefined || input.phoneNumber !== undefined;
    const guest = !changesContact ? await save() : await withGuestDeliveryGuard(weddingId, async (session) => {
      const current = await GuestModel.findOne(scope).select("email phoneNumber").session(session).lean();
      if (!current) return null;
      const contact = guestContactSchema.safeParse({ email: input.email ?? current.email, phoneNumber: input.phoneNumber ?? current.phoneNumber });
      if (!contact.success) throw new ApiError({
        code: "GUEST_CONTACT_REQUIRED", message: "Save a valid email and mobile number together for this guest.", status: 422,
      });
      return save(session, normalizeRecipientAddress(current.email) !== normalizeRecipientAddress(contact.data.email));
    });
    if (!guest) throw new ApiError({ code: "NOT_FOUND", message: "Guest not found.", status: 404 });
    return NextResponse.json({ success: true, message: "Guest updated", data: { guest: { ...guest, _id: guest._id.toString(), familyGroupId: guest.familyGroupId?.toString() } } });
  } catch (error) { return errorResponse(error); }
}

export async function DELETE(request: NextRequest, { params }: { params: Promise<{ weddingId: string; guestId: string }> }) {
  try {
    assertSameOrigin(request);
    const { weddingId, guestId } = await params;
    await requireWeddingPlanner(request, weddingId);
    if (!Types.ObjectId.isValid(guestId)) throw new ApiError({ code: "NOT_FOUND", message: "Guest not found.", status: 404 });
    const guest = await withGuestDeliveryGuard(weddingId, async (session) => GuestModel.findOneAndUpdate(
      { _id: guestId, weddingId, status: "ACTIVE" }, { $set: { status: "ARCHIVED" } }, { new: true, session },
    ).select("_id").lean());
    if (!guest) throw new ApiError({ code: "NOT_FOUND", message: "Guest not found.", status: 404 });
    return NextResponse.json({ success: true, message: "Guest archived", data: {} });
  } catch (error) { return errorResponse(error); }
}
