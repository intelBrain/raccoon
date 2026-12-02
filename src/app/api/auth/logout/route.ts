import { clearSessionCookie } from "@/lib/auth";
import { redirectToPath } from "@/lib/request-origin";

export async function POST() {
  await clearSessionCookie();
  return redirectToPath("/");
}
