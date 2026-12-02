import type { Metadata } from "next";
import { cookies } from "next/headers";
import "./globals.css";
import { AuthProvider } from "@/components/auth/AuthProvider";
import { ToastProvider } from "@/components/ui/Toast";
import { verifyToken } from "@/lib/auth/jwt";

export const metadata: Metadata = {
  title: "FinPilot AI — Modern AI-Powered Accounting & AP SaaS",
  description: "Automated invoice capture, PO matching, discrepancy detection, and multi-tier approval workflows.",
};

export default async function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const cookieStore = await cookies();
  const token = cookieStore.get("finpilot_token")?.value;
  const decoded = token ? verifyToken(token) : null;
  const initialUser = decoded
    ? {
        id: decoded.userId,
        name: decoded.name,
        email: decoded.email,
        role: decoded.role,
        department: decoded.department,
      }
    : null;

  return (
    <html lang="en">
      <body className="min-h-screen bg-slate-50 font-sans">
        <AuthProvider initialUser={initialUser}>
          <ToastProvider>{children}</ToastProvider>
        </AuthProvider>
      </body>
    </html>
  );
}
