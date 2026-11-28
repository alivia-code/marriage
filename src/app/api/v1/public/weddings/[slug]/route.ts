import { NextResponse } from "next/server";
import { errorResponse } from "@/server/errors/api-error";
import { getPublishedWeddingBySlug } from "@/modules/website/services/publication";

type RouteProps = { params: Promise<{ slug: string }> };

export async function GET(_request: Request, { params }: RouteProps) {
  try {
    const { slug } = await params;
    const result = await getPublishedWeddingBySlug(slug);
    return NextResponse.json({ success: true, message: "Published wedding website loaded", data: result }, { headers: { "Cache-Control": "no-store" } });
  } catch (error) {
    return errorResponse(error);
  }
}
