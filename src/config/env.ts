import { z } from "zod";

const resendSender = z.string().trim().refine((value) => {
  if (/[\r\n]/.test(value)) return false;
  const mailbox = /^[^<>]+\s<([^<>]+)>$/.exec(value)?.[1] ?? value;
  return z.email().safeParse(mailbox).success;
}, "RESEND_FROM_EMAIL must be an email address or a display name followed by <email>.");

const environmentSchema = z.object({
  MONGODB_URI: z
    .string()
    .trim()
    .regex(/^mongodb(\+srv)?:\/\//, "MONGODB_URI must be a MongoDB connection string")
    .optional(),
  NEXT_PUBLIC_APP_URL: z.string().trim().url().optional(),
  GOOGLE_CLIENT_ID: z.string().trim().min(1).optional(),
  GOOGLE_CLIENT_SECRET: z.string().trim().min(1).optional(),
  RESEND_API_KEY: z.string().trim().min(1).optional(),
  RESEND_FROM_EMAIL: resendSender.optional(),
  OTP_PROVIDER_API_KEY: z.string().trim().min(1).optional(),
  OTP_PROVIDER_NAME: z.string().trim().min(1).optional(),
  R2_ACCOUNT_ID: z.string().trim().min(1).optional(),
  R2_ACCESS_KEY_ID: z.string().trim().min(1).optional(),
  R2_SECRET_ACCESS_KEY: z.string().trim().min(1).optional(),
  R2_BUCKET_NAME: z.string().trim().min(1).optional(),
  NODE_ENV: z.enum(["development", "test", "production"]).default("development"),
});

const parsedEnvironment = environmentSchema.safeParse({
  MONGODB_URI: process.env.MONGODB_URI,
  // Avoid Next.js inlining the email link origin from the build environment.
  NEXT_PUBLIC_APP_URL: Reflect.get(process.env, "NEXT_PUBLIC_APP_URL"),
  GOOGLE_CLIENT_ID: process.env.GOOGLE_CLIENT_ID,
  GOOGLE_CLIENT_SECRET: process.env.GOOGLE_CLIENT_SECRET,
  RESEND_API_KEY: process.env.RESEND_API_KEY?.trim() || undefined,
  RESEND_FROM_EMAIL: process.env.RESEND_FROM_EMAIL?.trim() || undefined,
  OTP_PROVIDER_API_KEY: process.env.OTP_PROVIDER_API_KEY,
  OTP_PROVIDER_NAME: process.env.OTP_PROVIDER_NAME,
  R2_ACCOUNT_ID: process.env.R2_ACCOUNT_ID,
  R2_ACCESS_KEY_ID: process.env.R2_ACCESS_KEY_ID,
  R2_SECRET_ACCESS_KEY: process.env.R2_SECRET_ACCESS_KEY,
  R2_BUCKET_NAME: process.env.R2_BUCKET_NAME,
  NODE_ENV: process.env.NODE_ENV,
});

if (!parsedEnvironment.success) {
  throw new Error(`Invalid environment configuration: ${parsedEnvironment.error.message}`);
}

export const env = parsedEnvironment.data;

const googleConfiguration = [env.GOOGLE_CLIENT_ID, env.GOOGLE_CLIENT_SECRET];
if (googleConfiguration.some(Boolean) && !googleConfiguration.every(Boolean)) {
  throw new Error("Google OAuth requires both GOOGLE_CLIENT_ID and GOOGLE_CLIENT_SECRET.");
}
const resendConfiguration = [env.RESEND_API_KEY, env.RESEND_FROM_EMAIL];
if (resendConfiguration.some(Boolean) && !resendConfiguration.every(Boolean)) {
  throw new Error("Resend email requires both RESEND_API_KEY and RESEND_FROM_EMAIL.");
}
if (env.RESEND_API_KEY) {
  const url = env.NEXT_PUBLIC_APP_URL ? new URL(env.NEXT_PUBLIC_APP_URL) : undefined;
  const localHttp = url?.protocol === "http:" && env.NODE_ENV !== "production" &&
    ["localhost", "127.0.0.1", "[::1]"].includes(url.hostname);
  if (!url || (url.protocol !== "https:" && !localHttp) || url.username || url.password ||
      url.pathname !== "/" || url.search || url.hash) {
    throw new Error("Resend requires NEXT_PUBLIC_APP_URL to be the application HTTPS origin. Local loopback HTTP is supported in development.");
  }
}
const r2Configuration = [env.R2_ACCOUNT_ID, env.R2_ACCESS_KEY_ID, env.R2_SECRET_ACCESS_KEY, env.R2_BUCKET_NAME];
if (r2Configuration.some(Boolean) && !r2Configuration.every(Boolean)) {
  throw new Error("R2 configuration requires R2_ACCOUNT_ID, R2_ACCESS_KEY_ID, R2_SECRET_ACCESS_KEY and R2_BUCKET_NAME.");
}
