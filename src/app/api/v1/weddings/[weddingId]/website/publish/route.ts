import mongoose from "mongoose";
import { NextRequest, NextResponse } from "next/server";
import { assertSameOrigin } from "@/server/auth/session";
import { connectToDatabase } from "@/server/db/mongodb";
import { WebsiteDraftModel } from "@/server/db/models/website-draft";
import { WebsitePublicationModel } from "@/server/db/models/website-publication";
import { WeddingModel } from "@/server/db/models/wedding";
import { WeddingEventModel } from "@/server/db/models/wedding-event";
import { ApiError, errorResponse } from "@/server/errors/api-error";
import { requireWeddingAdmin } from "@/modules/website/services/website-access";
import { websiteContentSchema } from "@/modules/website/website-content";
import { readPersonalization } from "@/modules/website/personalization";

type RouteProps = { params: Promise<{ weddingId: string }> };

export async function POST(request: NextRequest, { params }: RouteProps) {
  try {
    assertSameOrigin(request);
    const { weddingId } = await params;
    const { account } = await requireWeddingAdmin(request, weddingId);
    await connectToDatabase();
    const mongoSession = await mongoose.startSession();
    let publishedVersion = 0;
    try {
      await mongoSession.withTransaction(async () => {
        const wedding = await WeddingModel.findOne({ _id: weddingId, status: "ACTIVE" }).session(mongoSession);
        if (!wedding) throw new ApiError({ code: "NOT_FOUND", message: "Wedding not found.", status: 404 });
        const draft = await WebsiteDraftModel.findOne({ weddingId }).session(mongoSession);
        if (!draft) throw new ApiError({ code: "DRAFT_NOT_FOUND", message: "Website draft was not found.", status: 404 });
        const eventRecords = await WeddingEventModel.find({ weddingId, isIncludedInDraft: true }).sort({ "draftData.date": 1, "draftData.startTime": 1, _id: 1 }).session(mongoSession).lean();
        const content = websiteContentSchema.parse({ ...draft.content, events: eventRecords.map((event) => event.draftData) });
        const latest = await WebsitePublicationModel.findOne({ weddingId }).sort({ version: -1 }).session(mongoSession).lean();
        publishedVersion = (latest?.version ?? 0) + 1;
        await WebsitePublicationModel.updateMany({ weddingId, isCurrent: true }, {
          $set: { isCurrent: false }, $unset: { "personalization.photos": "" },
        }, { session: mongoSession });
        await WebsitePublicationModel.create([{
          weddingId,
          version: publishedVersion,
          schemaVersion: draft.schemaVersion,
          templateId: draft.templateId,
          publishedContent: content,
          ...(draft.personalization ? { personalization: readPersonalization(draft.personalization) } : {}),
          publishedBy: account._id,
          publishedAt: new Date(),
          isCurrent: true,
        }], { session: mongoSession });
        await WeddingEventModel.updateMany({ weddingId, isPublished: true, isIncludedInDraft: false }, { $set: { isPublished: false } }, { session: mongoSession });
        for (const event of eventRecords) {
          await WeddingEventModel.updateOne({ _id: event._id, weddingId }, { $set: { publishedData: event.draftData, isPublished: true } }, { session: mongoSession });
        }
        wedding.websiteVisibility = "PUBLIC";
        await wedding.save({ session: mongoSession });
      });
    } finally {
      await mongoSession.endSession();
    }
    return NextResponse.json({ success: true, message: "Wedding website published", data: { version: publishedVersion } });
  } catch (error) {
    return errorResponse(error);
  }
}
