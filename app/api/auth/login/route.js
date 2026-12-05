import { cookies } from "next/headers";
import {
  checkAdminCredentials,
  createSessionToken,
  sessionCookieOptions,
  COOKIE_NAME,
} from "../../../../lib/auth";
import { clientIp, adminJson, rateLimit } from "../../../../lib/helpers";

export const dynamic = "force-dynamic";

// ── POST /api/auth/login — issue admin session cookie ────────────────
export async function POST(req) {
  try {
    // Brute-force protection: 5 attempts per IP per 5 minutes
    const rl = rateLimit(`login:${clientIp(req)}`, 5, 5 * 60 * 1000);
    if (!rl.allowed) {
      return adminJson(
        { error: `Too many login attempts. Try again in ${rl.resetIn}s.` },
        { status: 429 }
      );
    }

    let body;
    try {
      body = await req.json();
    } catch {
      return adminJson({ error: "Invalid JSON body." }, { status: 400 });
    }

    const { email, password } = body || {};
    if (typeof email !== "string" || typeof password !== "string" || !email || !password) {
      return adminJson({ error: "Email and password are required." }, { status: 400 });
    }

    if (!checkAdminCredentials(email, password)) {
      return adminJson({ error: "Invalid email or password." }, { status: 401 });
    }

    const token = createSessionToken();
    const store = await cookies();
    store.set(COOKIE_NAME, token, sessionCookieOptions());

    return adminJson({ ok: true });
  } catch (err) {
    console.error("POST /api/auth/login error:", err?.message || err);
    return adminJson({ error: "Login service error. Please try again." }, { status: 500 });
  }
}
