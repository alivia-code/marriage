import { randomBytes } from "node:crypto";
import { NextRequest, NextResponse } from "next/server";
import mongoose from "mongoose";
import { z } from "zod";
import { getAuthenticatedAccount, assertSameOrigin } from "@/server/auth/session";
import { connectToDatabase } from "@/server/db/mongodb";
import { WeddingModel } from "@/server/db/models/wedding";
import { WeddingMemberModel } from "@/server/db/models/wedding-member";
import { WebsiteDraftModel } from "@/server/db/models/website-draft";
import { GallerySettingsModel } from "@/server/db/models/gallery-settings";
import { ApiError, errorResponse } from "@/server/errors/api-error";
import { createEmptyWebsiteContent } from "@/modules/website/website-content";
import { readJson } from "@/server/http/read-json";

const createWeddingSchema = z.object({
  weddingTitle: z.string().trim().min(1).max(160),
  brideName: z.string().trim().min(1).max(120),
  groomName: z.string().trim().min(1).max(120),
  weddingDate: z.iso.date().nullable().optional(),
  venue: z.string().trim().max(200).default(""),
  city: z.string().trim().max(100).default(""),
  state: z.string().trim().max(100).default(""),
  country: z.string().trim().max(100).default(""),
});

const slugify = (value: string) => value.normalize("NFKD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 42);

export async function GET(request: NextRequest) {
  try {
    await connectToDatabase();
    const account = await getAuthenticatedAccount(request);
    const member = await WeddingMemberModel.findOne({ accountId: account._id, membershipStatus: "ACTIVE" }).lean();
    if (!member) return NextResponse.json({ success: true, message: "No active wedding", data: { wedding: null } });
    const wedding = await WeddingModel.findOne({ _id: member.weddingId, status: "ACTIVE" }).lean();
    if (!wedding) return NextResponse.json({ success: true, message: "No active wedding", data: { wedding: null } });
    return NextResponse.json({ success: true, message: "Wedding loaded", data: { wedding: { id: wedding._id.toString(), weddingTitle: wedding.weddingTitle, slug: wedding.slug, weddingDate: wedding.weddingDate?.toISOString().slice(0, 10) ?? null, location: wedding.location, websiteVisibility: wedding.websiteVisibility, role: member.role } } });
  } catch (error) {
    return errorResponse(error);
  }
}

export async function POST(request: NextRequest) {
  try {
    assertSameOrigin(request);
    await connectToDatabase();
    const account = await getAuthenticatedAccount(request);
    if (!account.phoneNumber) throw new ApiError({ code: "PROFILE_INCOMPLETE", message: "Add a mobile number to your account before creating a wedding.", status: 409 });
    const input = createWeddingSchema.parse(await readJson(request));
    const base = slugify(`${input.brideName}-${input.groomName}`) || "wedding";
    const slug = `${base}-${randomBytes(3).toString("hex")}`;
    const mongoSession = await mongoose.startSession();
    let createdWedding: { _id: mongoose.Types.ObjectId; slug: string } | undefined;
    try {
      await mongoSession.withTransaction(async () => {
        const current = await WeddingMemberModel.findOne({ accountId: account._id, membershipStatus: "ACTIVE" }).session(mongoSession);
        if (current) throw new ApiError({ code: "ACTIVE_WEDDING_EXISTS", message: "An active wedding already belongs to this account.", status: 409 });
        const location = { venue: input.venue, city: input.city, state: input.state, country: input.country };
        const [wedding] = await WeddingModel.create([{
          ownerAccountId: account._id,
          weddingTitle: input.weddingTitle,
          slug,
          ...(input.weddingDate ? { weddingDate: new Date(`${input.weddingDate}T00:00:00Z`) } : {}),
          location,
          websiteVisibility: "HIDDEN",
          status: "ACTIVE",
        }], { session: mongoSession });
        await WeddingMemberModel.create([{ weddingId: wedding._id, accountId: account._id, role: "ADMIN", membershipStatus: "ACTIVE" }], { session: mongoSession });
        const content = createEmptyWebsiteContent({
          brideName: input.brideName,
          groomName: input.groomName,
          weddingDate: input.weddingDate ?? null,
          venue: input.venue,
          location: [input.city, input.state, input.country].filter(Boolean).join(", "),
        });
        await WebsiteDraftModel.create([{ weddingId: wedding._id, schemaVersion: 1, templateId: "EDITORIAL_ROMANCE", content, updatedBy: account._id }], { session: mongoSession });
        await GallerySettingsModel.create([{ weddingId: wedding._id, enabled: false, uploadsAllowed: false, publicWebsiteEnabled: false, requireApproval: true }], { session: mongoSession });
        createdWedding = { _id: wedding._id, slug: wedding.slug };
      });
    } finally {
      await mongoSession.endSession();
    }
    return NextResponse.json({ success: true, message: "Wedding created", data: { wedding: { id: createdWedding!._id.toString(), slug: createdWedding!.slug } } }, { status: 201 });
  } catch (error) {
    if (error && typeof error === "object" && "code" in error && error.code === 11000) return errorResponse(new ApiError({ code: "ACTIVE_WEDDING_EXISTS", message: "This wedding URL is already in use or an active wedding exists for this account.", status: 409 }));
    return errorResponse(error);
  }
}
