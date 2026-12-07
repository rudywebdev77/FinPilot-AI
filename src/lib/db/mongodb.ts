import mongoose from "mongoose";
import dns from "dns";

const MONGODB_URI =
  process.env.MONGODB_URI ||
  "mongodb+srv://finpilot:finpilot123@cluster0.icao0sk.mongodb.net/finpilot?retryWrites=true&w=majority";

const globalForMongo = globalThis as typeof globalThis & {
  __finpilotMongo?: {
    hasChecked: boolean;
    lastFailedAt: number;
    checkPromise: Promise<boolean> | null;
  };
};

const mongoState =
  globalForMongo.__finpilotMongo ||
  (globalForMongo.__finpilotMongo = {
    hasChecked: false,
    lastFailedAt: 0,
    checkPromise: null,
  });

const FAILURE_COOLDOWN_MS = 30000;

export async function isMongoAvailable(): Promise<boolean> {
  if (mongoose.connection.readyState === 1) {
    return true;
  }

  // If URI is empty or default localhost without active mongo, don't stall
  if (!MONGODB_URI || MONGODB_URI.includes("localhost")) {
    if (mongoState.hasChecked) return false;
  }

  // Avoid stalling every parallel request when Atlas is unreachable
  if (mongoState.lastFailedAt > 0 && Date.now() - mongoState.lastFailedAt < FAILURE_COOLDOWN_MS) {
    return false;
  }

  if (mongoState.checkPromise) return mongoState.checkPromise;

  mongoState.checkPromise = (async () => {
    try {
      if (!MONGODB_URI) {
        mongoState.hasChecked = true;
        return false;
      }
      if (MONGODB_URI.startsWith("mongodb+srv://") && process.platform === "win32") {
        try {
          dns.setServers(["8.8.8.8", "1.1.1.1"]);
        } catch {
          // Ignore if DNS override is not permitted in this runtime
        }
      }
      const isLocal = MONGODB_URI.includes("localhost") || MONGODB_URI.includes("127.0.0.1");
      const opts = {
        bufferCommands: false,
        maxPoolSize: 10,
        serverSelectionTimeoutMS: isLocal ? 800 : 3500,
        connectTimeoutMS: isLocal ? 800 : 3500,
      };
      await mongoose.connect(MONGODB_URI, opts);
      mongoState.hasChecked = true;
      mongoState.lastFailedAt = 0;
      return mongoose.connection.readyState === 1;
    } catch {
      mongoState.hasChecked = true;
      mongoState.lastFailedAt = Date.now();
      return false;
    } finally {
      mongoState.checkPromise = null;
    }
  })();

  return mongoState.checkPromise;
}

export async function connectToDatabase(): Promise<typeof mongoose | null> {
  const available = await isMongoAvailable();
  if (available && mongoose.connection.readyState === 1) {
    return mongoose;
  }
  return null;
}
