import { NextRequest, NextResponse } from "next/server";
import { listMembers } from "@/modules/members/service";
import { requireWeddingAdmin } from "@/modules/website/services/website-access";
import { errorResponse } from "@/server/errors/api-error";

export async function GET(request: NextRequest, { params }: { params: Promise<{ weddingId: string }> }) {
  try {
    const { weddingId } = await params;
    const access = await requireWeddingAdmin(request, weddingId);
    const members = await listMembers(access.weddingId, access.accountId);
    return NextResponse.json({ success: true, data: { members } }, { headers: { "Cache-Control": "private, no-store" } });
  } catch (error) { return errorResponse(error); }
}
