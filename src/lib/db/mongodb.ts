import mongoose from "mongoose";
import dns from "dns";

const MONGODB_URI =
  process.env.MONGODB_URI ||
  "mongodb+srv://finpilot:finpilot123@cluster0.icao0sk.mongodb.net/finpilot?retryWrites=true&w=majority";

let isConnected = false;
let hasChecked = false;
let lastFailedAt = 0;
let checkPromise: Promise<boolean> | null = null;
const FAILURE_COOLDOWN_MS = 30000;

export async function isMongoAvailable(): Promise<boolean> {
  if (isConnected && mongoose.connection.readyState === 1) {
    return true;
  }

  // If URI is empty or default localhost without active mongo, don't stall
  if (!MONGODB_URI || MONGODB_URI.includes("localhost")) {
    if (hasChecked && !isConnected) return false;
  }

  // Avoid stalling every parallel request when Atlas is unreachable
  if (lastFailedAt > 0 && Date.now() - lastFailedAt < FAILURE_COOLDOWN_MS) {
    return false;
  }

  if (checkPromise) return checkPromise;

  checkPromise = (async () => {
    try {
      if (!MONGODB_URI) {
        hasChecked = true;
        isConnected = false;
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
      };
      await mongoose.connect(MONGODB_URI, opts);
      isConnected = mongoose.connection.readyState === 1;
      hasChecked = true;
      lastFailedAt = 0;
      return isConnected;
    } catch {
      isConnected = false;
      hasChecked = true;
      lastFailedAt = Date.now();
      return false;
    } finally {
      checkPromise = null;
    }
  })();

  return checkPromise;
}

export async function connectToDatabase(): Promise<typeof mongoose | null> {
  const available = await isMongoAvailable();
  if (available && mongoose.connection.readyState === 1) {
    return mongoose;
  }
  return null;
}
