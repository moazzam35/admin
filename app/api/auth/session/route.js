import { cookies } from "next/headers";
import { verifySessionToken, COOKIE_NAME } from "../../../../lib/auth";
import { adminJson } from "../../../../lib/helpers";

export const dynamic = "force-dynamic";

// ── GET /api/auth/session — verify current admin session ─────────────
export async function GET() {
  try {
    const store = await cookies();
    const token = store.get(COOKIE_NAME)?.value;
    const isValid = Boolean(token && verifySessionToken(token));
    return adminJson({ authenticated: isValid });
  } catch (err) {
    console.error("GET /api/auth/session error:", err?.message || err);
    return adminJson({ authenticated: false });
  }
}
