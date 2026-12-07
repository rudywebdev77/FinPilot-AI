import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { verifyToken } from "@/lib/auth/jwt";

export default async function Home() {
  const cookieStore = await cookies();
  const token = cookieStore.get("finpilot_token")?.value;
  const user = token ? verifyToken(token) : null;

  if (!user) {
    redirect("/login");
  }
  redirect("/dashboard");
}
