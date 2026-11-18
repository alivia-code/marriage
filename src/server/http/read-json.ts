import { ApiError } from "@/server/errors/api-error";

export async function readJson(request: Request): Promise<unknown> {
  try {
    if (!/^application\/json(?:\s*;|$)/i.test(request.headers.get("content-type") ?? "")) {
      throw new ApiError({ code: "UNSUPPORTED_MEDIA_TYPE", message: "Content-Type must be application/json.", status: 415 });
    }
    const declaredLength = Number(request.headers.get("content-length") ?? 0);
    if (declaredLength > 64 * 1024) throw new ApiError({ code: "REQUEST_TOO_LARGE", message: "Request body exceeds the 64 KB limit.", status: 413 });
    const body = await request.text();
    if (new TextEncoder().encode(body).byteLength > 64 * 1024) {
      throw new ApiError({ code: "REQUEST_TOO_LARGE", message: "Request body exceeds the 64 KB limit.", status: 413 });
    }
    return JSON.parse(body) as unknown;
  } catch (error) {
    if (error instanceof ApiError) throw error;
    throw new ApiError({ code: "INVALID_JSON", message: "Request body must be valid JSON.", status: 400 });
  }
}
