import jwt from "jsonwebtoken";
import { UserRole } from "@/types";

const JWT_SECRET = process.env.JWT_SECRET || "finpilot-super-secret-jwt-key-2025-fintech-demo-secure";

export interface JWTPayload {
  userId: string;
  name: string;
  email: string;
  role: UserRole;
  department: string;
}

export function signToken(payload: JWTPayload): string {
  return jwt.sign(payload, JWT_SECRET, { expiresIn: "7d" });
}

export function verifyToken(token: string): JWTPayload | null {
  try {
    return jwt.verify(token, JWT_SECRET) as JWTPayload;
  } catch {
    return null;
  }
}
