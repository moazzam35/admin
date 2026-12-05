import { cookies } from "next/headers";
import { COOKIE_NAME } from "../../../../lib/auth";
import { adminJson } from "../../../../lib/helpers";

export const dynamic = "force-dynamic";

// ── POST /api/auth/logout — clear admin session cookie ───────────────
export async function POST() {
  const store = await cookies();
  store.set(COOKIE_NAME, "", {
    httpOnly: true,
    path: "/",
    maxAge: 0,
    sameSite: "strict",
    secure: process.env.NODE_ENV === "production",
  });
  return adminJson({ ok: true });
}
