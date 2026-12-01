import mongoose from "mongoose";

const MONGODB_URI =
  process.env.MONGODB_URI ||
  "mongodb+srv://finpilot:finpilot123@cluster0.icao0sk.mongodb.net/finpilot?retryWrites=true&w=majority";

let isConnected = false;
let hasChecked = false;
let checkPromise: Promise<boolean> | null = null;

export async function isMongoAvailable(): Promise<boolean> {
  if (isConnected && mongoose.connection.readyState === 1) {
    return true;
  }

  // If URI is empty or default localhost without active mongo, don't stall
  if (!MONGODB_URI || MONGODB_URI.includes("localhost")) {
    if (hasChecked && !isConnected) return false;
  }

  if (checkPromise) return checkPromise;

  checkPromise = (async () => {
    try {
      if (!MONGODB_URI) {
        hasChecked = true;
        isConnected = false;
        return false;
      }
      const opts = {
        bufferCommands: false,
        maxPoolSize: 10,
        serverSelectionTimeoutMS: 800, // Quick 800ms check instead of 5000ms blocking
      };
      await mongoose.connect(MONGODB_URI, opts);
      isConnected = mongoose.connection.readyState === 1;
      hasChecked = true;
      return isConnected;
    } catch {
      isConnected = false;
      hasChecked = true;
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
