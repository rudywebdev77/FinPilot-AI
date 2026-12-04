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

export interface ResetTokenPayload {
  type: "password_reset";
  userId: string;
  email: string;
  role: UserRole;
  pwdSig: string;
}

export function signResetToken(payload: Omit<ResetTokenPayload, "type">): string {
  return jwt.sign({ ...payload, type: "password_reset" }, JWT_SECRET, { expiresIn: "2h" });
}

export function verifyResetToken(token: string): ResetTokenPayload | null {
  try {
    const decoded = jwt.verify(token.trim(), JWT_SECRET, { clockTolerance: 60 }) as ResetTokenPayload;
    if (decoded?.type !== "password_reset") return null;
    return decoded;
  } catch {
    return null;
  }
}
