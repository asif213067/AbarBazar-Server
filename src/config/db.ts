import mongoose from "mongoose";
import type { Db, MongoClient } from "mongodb";
import { env } from "./env.js";

let connectionPromise: Promise<typeof mongoose> | null = null;
let listenersRegistered = false;

function sanitizeErrorMessage(error: unknown): string {
  const message = error instanceof Error ? error.message : String(error);
  return message.replace(
    /mongodb(\+srv)?:\/\/[^\s@]+@/gi,
    "mongodb$1://***:***@"
  );
}

function registerConnectionListeners(): void {
  if (listenersRegistered) {
    return;
  }

  listenersRegistered = true;

  mongoose.connection.on("connected", () => {
    console.log(`MongoDB connected to database "${env.MONGODB_NAME}"`);
  });

  mongoose.connection.on("error", (error) => {
    console.error("MongoDB connection error:", sanitizeErrorMessage(error));
  });

  mongoose.connection.on("disconnected", () => {
    console.warn("MongoDB disconnected");
  });
}

export async function connectDatabase(): Promise<typeof mongoose> {
  registerConnectionListeners();

  if (mongoose.connection.readyState === 1) {
    return mongoose;
  }

  if (connectionPromise) {
    return connectionPromise;
  }

  connectionPromise = mongoose
    .connect(env.MONGODB_CLIENT, {
      dbName: env.MONGODB_NAME,
    })
    .then((instance) => {
      return instance;
    })
    .catch((error: unknown) => {
      connectionPromise = null;
      throw new Error(
        `Failed to connect to MongoDB: ${sanitizeErrorMessage(error)}`
      );
    });

  return connectionPromise;
}

export async function disconnectDatabase(): Promise<void> {
  if (mongoose.connection.readyState === 0 && !connectionPromise) {
    return;
  }

  try {
    await mongoose.disconnect();
  } finally {
    connectionPromise = null;
  }
}

export function getMongoClient(): MongoClient {
  if (mongoose.connection.readyState !== 1) {
    throw new Error(
      "MongoDB client requested before database connection was established."
    );
  }

  return mongoose.connection.getClient() as unknown as MongoClient;
}

export function getDb(): Db {
  return getMongoClient().db(env.MONGODB_NAME);
}

export { mongoose };
