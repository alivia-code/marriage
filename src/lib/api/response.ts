export function successResponse<T>(data: T, message = "Request completed successfully") {
  return Response.json({
    success: true,
    message,
    data,
  });
}
