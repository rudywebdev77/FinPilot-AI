import nodemailer from "nodemailer";
import { NextRequest } from "next/server";

const DEFAULT_APP_URL = "https://fin-pilot-ai-taupe.vercel.app";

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
  return DEFAULT_APP_URL;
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

function escapeHtml(s: string): string {
  return String(s)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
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

  // signResetToken ki asal expiry ke mutabiq set karein
  // (Vercel env: RESET_LINK_EXPIRY_TEXT, jaise "15 minutes" ya "2 hours")
  const expiryText = process.env.RESET_LINK_EXPIRY_TEXT || "15 minutes";

  const text = `Hi ${userName},

A password reset was requested for your ${userRole} account on ${fromName} (${initiatedBy}).

Reset your password using this link (valid for ${expiryText}):
${resetUrl}

If you did not expect this email, you can safely ignore it. Your password will not change.

- ${fromName}`;

  const html = `
    <div style="font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif; max-width: 520px; margin: 0 auto; padding: 24px; background: #f8fafc; border-radius: 12px; border: 1px solid #e2e8f0;">
      <div style="background: #0f172a; color: #ffffff; padding: 16px 20px; border-radius: 10px 10px 0 0;">
        <h2 style="margin: 0; font-size: 18px;">FinPilot <span style="color: #10b981;">AI</span> - Password Reset</h2>
      </div>
      <div style="background: #ffffff; padding: 24px 20px; border-radius: 0 0 10px 10px; border: 1px solid #e2e8f0; border-top: none;">
        <p style="margin: 0 0 12px; font-size: 14px; color: #1e293b;">Hello <strong>${escapeHtml(userName)}</strong>,</p>
        <p style="margin: 0 0 16px; font-size: 13px; color: #475569; line-height: 1.6;">
          A password reset was requested for your <strong>${escapeHtml(userRole)}</strong> account (${escapeHtml(initiatedBy)}). Click the button below to set a new password. This link is valid for <strong>${escapeHtml(expiryText)}</strong>.
        </p>
        <div style="text-align: center; margin: 24px 0;">
          <a href="${resetUrl}" style="display: inline-block; padding: 12px 24px; background: #0f172a; color: #ffffff; text-decoration: none; font-size: 13px; font-weight: 600; border-radius: 8px;">
            Reset Password
          </a>
        </div>
        <p style="margin: 0 0 12px; font-size: 12px; color: #64748b; line-height: 1.5;">
          If the button does not work, copy and paste this link into your browser:<br />
          <span style="word-break: break-all;">${resetUrl}</span>
        </p>
        <p style="margin: 0; font-size: 11px; color: #94a3b8; border-top: 1px solid #f1f5f9; padding-top: 12px;">
          If you did not expect this email, you can safely ignore it.
        </p>
      </div>
    </div>
  `;

  await transporter.sendMail({
    from: `"${fromName}" <${fromEmail}>`,
    replyTo: fromEmail,
    to,
    subject: `Reset your password - ${fromName}`,
    text,
    html,
  });
}