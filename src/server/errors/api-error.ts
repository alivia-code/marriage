import { ZodError } from "zod";

export type ApiErrorOptions = {
  code: string;
  message: string;
  status: number;
  details?: unknown;
};

export class ApiError extends Error {
  readonly code: string;
  readonly status: number;
  readonly details?: unknown;

  constructor({ code, message, status, details }: ApiErrorOptions) {
    super(message);
    this.name = "ApiError";
    this.code = code;
    this.status = status;
    this.details = details;
  }
}

export function errorResponse(error: unknown): Response {
  if (error instanceof ZodError) {
    return Response.json(
      {
        success: false,
        message: "Validation failed",
        code: "VALIDATION_ERROR",
        errors: error.flatten(),
      },
      { status: 422 },
    );
  }

  if (error instanceof ApiError) {
    return Response.json(
      {
        success: false,
        message: error.message,
        code: error.code,
        ...(error.details === undefined ? {} : { errors: error.details }),
      },
      { status: error.status },
    );
  }

  const type = error instanceof TypeError ? "TypeError" : error instanceof Error ? "Error" : "Unknown";
  console.error("Unhandled API error", { type });

  return Response.json(
    {
      success: false,
      message: "An unexpected error occurred.",
      code: "INTERNAL_SERVER_ERROR",
    },
    { status: 500 },
  );
}
