import { DeleteObjectCommand, GetObjectCommand, PutObjectCommand, S3Client } from "@aws-sdk/client-s3";
import { env } from "@/config/env";
import { ApiError } from "@/server/errors/api-error";

let client: S3Client | undefined;

function getClient() {
  if (!env.R2_ACCOUNT_ID || !env.R2_ACCESS_KEY_ID || !env.R2_SECRET_ACCESS_KEY || !env.R2_BUCKET_NAME) {
    throw new ApiError({ code: "GALLERY_STORAGE_NOT_CONFIGURED", message: "Private gallery storage is not configured.", status: 503 });
  }
  client ??= new S3Client({
    region: "auto",
    endpoint: `https://${env.R2_ACCOUNT_ID}.r2.cloudflarestorage.com`,
    credentials: { accessKeyId: env.R2_ACCESS_KEY_ID, secretAccessKey: env.R2_SECRET_ACCESS_KEY },
  });
  return client;
}

export async function storePrivateImage(input: { key: string; body: Uint8Array; contentType: string }) {
  await getClient().send(new PutObjectCommand({ Bucket: env.R2_BUCKET_NAME, Key: input.key, Body: input.body, ContentType: input.contentType }));
}

export async function readPrivateImage(key: string) {
  const response = await getClient().send(new GetObjectCommand({ Bucket: env.R2_BUCKET_NAME, Key: key }));
  if (!response.Body) throw new ApiError({ code: "MEDIA_NOT_FOUND", message: "Image not found.", status: 404 });
  return { body: await response.Body.transformToByteArray(), contentType: response.ContentType ?? "application/octet-stream", etag: response.ETag };
}

export async function deletePrivateImage(key: string) {
  await getClient().send(new DeleteObjectCommand({ Bucket: env.R2_BUCKET_NAME, Key: key }));
}
