import mongoose from "mongoose";

import { env } from "@/config/env";
import { ApiError } from "@/server/errors/api-error";

type MongoCache = {
  connection: typeof mongoose | null;
  promise: Promise<typeof mongoose> | null;
};

declare global {
  var mongooseCache: MongoCache | undefined;
}

const cache: MongoCache = global.mongooseCache ?? {
  connection: null,
  promise: null,
};

global.mongooseCache = cache;

export type MongoHealth =
  | { status: "connected" }
  | { status: "not_configured" }
  | { status: "unavailable" };

export async function connectToDatabase(): Promise<typeof mongoose> {
  if (!env.MONGODB_URI) {
    throw new ApiError({
      code: "DATABASE_NOT_CONFIGURED",
      message: "The database connection is not configured.",
      status: 503,
    });
  }

  if (cache.connection) {
    return cache.connection;
  }

  if (!cache.promise) {
    cache.promise = mongoose.connect(env.MONGODB_URI, {
      bufferCommands: false,
      // The local Windows network resolves Atlas successfully but its default address path fails TLS.
      family: 4,
      serverSelectionTimeoutMS: 10_000,
    });
  }

  try {
    cache.connection = await cache.promise;
    return cache.connection;
  } catch {
    cache.promise = null;
    throw new ApiError({
      code: "DATABASE_UNAVAILABLE",
      message: "The database connection is temporarily unavailable. Please try again shortly.",
      status: 503,
    });
  }
}

export async function getMongoHealth(): Promise<MongoHealth> {
  if (!env.MONGODB_URI) {
    return { status: "not_configured" };
  }

  try {
    const mongo = await connectToDatabase();
    const result = await mongo.connection.db?.command({ ping: 1 }, { timeoutMS: 5_000 });
    return { status: result?.ok === 1 ? "connected" : "unavailable" };
  } catch {
    return { status: "unavailable" };
  }
}
