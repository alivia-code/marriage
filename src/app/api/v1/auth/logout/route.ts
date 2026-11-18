import { NextRequest, NextResponse } from "next/server";
import { connectToDatabase } from "@/server/db/mongodb";
import { ApiError, errorResponse } from "@/server/errors/api-error";
import { assertSameOrigin, invalidateSession, SESSION_COOKIE } from "@/server/auth/session";

export async function POST(request: NextRequest) {
  try {
    assertSameOrigin(request);
    await connectToDatabase();
    await invalidateSession(request);
    const response = NextResponse.json({ success: true, message: "Logout successful", data: {} });
    response.cookies.set(SESSION_COOKIE, "", { httpOnly: true, secure: process.env.NODE_ENV === "production", sameSite: "lax", path: "/", maxAge: 0 });
    return response;
  } catch (error) {
    if (error instanceof ApiError && error.code === "DATABASE_NOT_CONFIGURED") return errorResponse(error);
    return errorResponse(error);
  }
}
