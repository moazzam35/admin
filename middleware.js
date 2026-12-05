import { NextResponse } from "next/server";

const COOKIE_NAME = "rv_admin_session";
const CORS_HEADERS = [
  "Access-Control-Allow-Origin",
  "Access-Control-Allow-Methods",
  "Access-Control-Allow-Headers",
  "Access-Control-Allow-Credentials",
];

function timingSafeMatch(a, b) {
  if (typeof a !== "string" || typeof b !== "string") return false;
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) {
    diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  }
  return diff === 0;
}

// Session verification is inlined here (instead of imported from lib/auth)
// because middleware runs on the Edge runtime, where node:crypto is not
// available. The HMAC scheme must stay byte-identical to lib/auth.js.
async function verifySessionToken(token) {
  if (!token || typeof token !== "string") return false;
  const dot = token.indexOf(".");
  if (dot === -1) return false;
  const expiresAt = Number(token.slice(0, dot));
  const sig = token.slice(dot + 1);
  if (!Number.isFinite(expiresAt) || expiresAt < Date.now()) return false;

  try {
    const base =
      process.env.SESSION_SECRET ||
      `${process.env.ADMIN_EMAIL}:${process.env.ADMIN_PASSWORD}:rv`;
    const enc = new TextEncoder();
    const secretHash = await crypto.subtle.digest("SHA-256", enc.encode(base));
    const key = await crypto.subtle.importKey(
      "raw",
      secretHash,
      { name: "HMAC", hash: "SHA-256" },
      false,
      ["sign"]
    );
    const sigBuf = await crypto.subtle.sign("HMAC", key, enc.encode(String(expiresAt)));
    const expectedHex = Array.from(new Uint8Array(sigBuf))
      .map((b) => b.toString(16).padStart(2, "0"))
      .join("");

    return timingSafeMatch(sig, expectedHex);
  } catch {
    return false;
  }
}

/** /admin and /admin/* pages, excluding the login screen itself. */
function isGuardedPage(pathname) {
  return (
    pathname === "/admin" ||
    (pathname.startsWith("/admin/") && !pathname.startsWith("/admin/login"))
  );
}

export async function middleware(request) {
  const { pathname } = request.nextUrl;
  const isApi = pathname.startsWith("/api/admin");

  if (!isApi && !isGuardedPage(pathname)) return NextResponse.next();

  const token = request.cookies.get(COOKIE_NAME)?.value;
  const isValid = await verifySessionToken(token);

  if (!isValid) {
    // API callers get a JSON 401; page visits are bounced to the login form.
    if (isApi) {
      return new NextResponse(JSON.stringify({ error: "Unauthorized" }), {
        status: 401,
        headers: {
          "Content-Type": "application/json",
          "Cache-Control": "no-store",
        },
      });
    }
    return NextResponse.redirect(new URL("/login", request.url));
  }

  if (!isApi) return NextResponse.next();

  // Strip any CORS headers from admin routes — same-origin only
  const response = NextResponse.next();
  for (const header of CORS_HEADERS) response.headers.delete(header);
  return response;
}

export const config = {
  matcher: ["/admin", "/admin/:path*", "/api/admin/:path*"],
};
