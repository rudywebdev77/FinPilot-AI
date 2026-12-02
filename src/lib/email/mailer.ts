import nodemailer from "nodemailer";
import { NextRequest } from "next/server";

export function getAppOrigin(req: NextRequest): string {
  const envUrl = process.env.NEXT_PUBLIC_APP_URL?.trim().replace(/\/$/, "");
  if (envUrl && !envUrl.includes("localhost") && !envUrl.includes("127.0.0.1")) {
    return envUrl;
  }
  const originHeader = req.headers.get("origin")?.trim().replace(/\/$/, "");
  if (
    originHeader &&
    /^https?:\/\//i.test(originHeader) &&
    !originHeader.includes("localhost") &&
    !originHeader.includes("127.0.0.1")
  ) {
    return originHeader;
  }
  const forwardedHost = req.headers.get("x-forwarded-host")?.trim();
  if (forwardedHost && !forwardedHost.includes("localhost")) {
    const proto = req.headers.get("x-forwarded-proto") || "https";
    return `${proto}://${forwardedHost}`;
  }
  const host = req.headers.get("host")?.trim();
  if (host && !host.includes("localhost") && !host.startsWith("127.0.0.1")) {
    return `https://${host}`;
  }
  return "https://fin-pilot-ai-taupe.vercel.app";
}

export function isSmtpConfigured(): boolean {
  return Boolean(
    process.env.SMTP_HOST &&
      process.env.SMTP_USER &&
      process.env.SMTP_PASS
  );
}

export function resolveDeliveryEmail(targetEmail: string, overrideEmail?: string): string {
  if (overrideEmail && overrideEmail.trim()) {
    return overrideEmail.trim().toLowerCase();
  }
  const clean = targetEmail.trim().toLowerCase();
  if (clean.endsWith("@finpilot.ai") && process.env.ADMIN_NOTIFY_EMAIL) {
    return process.env.ADMIN_NOTIFY_EMAIL.trim().toLowerCase();
  }
  return clean;
}

export async function sendPasswordResetEmail({
  to,
  userName,
  userRole,
  resetUrl,
  initiatedBy,
}: {
  to: string;
  userName: string;
  userRole: string;
  resetUrl: string;
  initiatedBy: string;
}) {
  if (!isSmtpConfigured()) {
    throw new Error("SMTP email configuration is missing (SMTP_HOST, SMTP_USER, SMTP_PASS).");
  }

  const port = Number(process.env.SMTP_PORT || 465);
  const transporter = nodemailer.createTransport({
    host: process.env.SMTP_HOST,
    port,
    secure: port === 465,
    auth: {
      user: process.env.SMTP_USER,
      pass: process.env.SMTP_PASS,
    },
  });

  const fromName = process.env.SMTP_FROM_NAME || "FinPilot AI";
  const fromEmail = process.env.SMTP_USER;

  const html = `
    <div style="font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif; max-width: 520px; margin: 0 auto; padding: 24px; background: #f8fafc; border-radius: 12px; border: 1px solid #e2e8f0;">
      <div style="background: #0f172a; color: #ffffff; padding: 16px 20px; border-radius: 10px 10px 0 0;">
        <h2 style="margin: 0; font-size: 18px;">FinPilot <span style="color: #10b981;">AI</span> — Password Reset</h2>
      </div>
      <div style="background: #ffffff; padding: 24px 20px; border-radius: 0 0 10px 10px; border: 1px solid #e2e8f0; border-top: none;">
        <p style="margin: 0 0 12px; font-size: 14px; color: #1e293b;">Hello <strong>${userName}</strong>,</p>
        <p style="margin: 0 0 16px; font-size: 13px; color: #475569; line-height: 1.6;">
          A password reset link was requested for your <strong>${userRole}</strong> account (${initiatedBy}). Click the button below to set a new password. This link expires in <strong>15 minutes</strong>.
        </p>
        <div style="text-align: center; margin: 24px 0;">
          <a href="${resetUrl}" style="display: inline-block; padding: 12px 24px; background: #0f172a; color: #ffffff; text-decoration: none; font-size: 13px; font-weight: 600; border-radius: 8px;">
            Reset Password
          </a>
        </div>
        <p style="margin: 0 0 8px; font-size: 11px; color: #64748b;">
          If the button doesn't work, copy and paste this link into your browser:
        </p>
        <p style="margin: 0 0 16px; font-size: 11px; color: #4f46e5; word-break: break-all;">${resetUrl}</p>
        <p style="margin: 0; font-size: 11px; color: #94a3b8; border-top: 1px solid #f1f5f9; padding-top: 12px;">
          If you did not expect this email, you can safely ignore it.
        </p>
      </div>
    </div>
  `;

  await transporter.sendMail({
    from: `"${fromName}" <${fromEmail}>`,
    to,
    subject: "FinPilot AI — Reset Your Password",
    html,
  });
}
