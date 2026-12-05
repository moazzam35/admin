import crypto from "crypto";

const COOKIE_NAME = "rv_admin_session";
const SESSION_TTL_MS = 12 * 60 * 60 * 1000; // 12 hours

// Constant-time string comparison using fixed-length SHA-256 digests.
// Prevents timing-based user enumeration on credential checks.
function safeEqual(a, b) {
  try {
    const ha = crypto.createHash("sha256").update(String(a)).digest();
    const hb = crypto.createHash("sha256").update(String(b)).digest();
    return crypto.timingSafeEqual(ha, hb);
  } catch {
    return false;
  }
}

export function checkAdminCredentials(email, password) {
  const envEmail = process.env.ADMIN_EMAIL || "";
  const envPassword = process.env.ADMIN_PASSWORD || "";
  if (!envEmail || !envPassword) return false;
  return (
    safeEqual(email.trim().toLowerCase(), envEmail.trim().toLowerCase()) &&
    safeEqual(password, envPassword)
  );
}

// HMAC-signed session token: <expiresAt>.<signature>
function sessionSecret() {
  if (!process.env.SESSION_SECRET) {
    // Warn once per process — this is intentional; the app still works but
    // admins should set SESSION_SECRET explicitly in production.
    if (process.env.NODE_ENV === "production") {
      console.warn(
        "[auth] SESSION_SECRET is not set. Session signing is derived from admin credentials. " +
          "Set SESSION_SECRET to a 64-byte random hex string for stronger session security."
      );
    }
  }
  const base =
    process.env.SESSION_SECRET ||
    `${process.env.ADMIN_EMAIL}:${process.env.ADMIN_PASSWORD}:rv`;
  return crypto.createHash("sha256").update(String(base)).digest();
}

export function createSessionToken() {
  const expiresAt = Date.now() + SESSION_TTL_MS;
  const sig = crypto
    .createHmac("sha256", sessionSecret())
    .update(String(expiresAt))
    .digest("hex");
  return `${expiresAt}.${sig}`;
}

export function verifySessionToken(token) {
  if (!token || typeof token !== "string") return false;
  const dot = token.indexOf(".");
  if (dot === -1) return false;
  const expiresAt = Number(token.slice(0, dot));
  const sig = token.slice(dot + 1);
  if (!Number.isFinite(expiresAt) || expiresAt < Date.now()) return false;
  try {
    const expected = crypto
      .createHmac("sha256", sessionSecret())
      .update(String(expiresAt))
      .digest("hex");
    return safeEqual(sig, expected);
  } catch {
    return false;
  }
}

// True when the request carries a valid admin session cookie.
// Used by every /api/admin route; middleware.js enforces the same signature
// at the edge, this is the per-handler check.
export function isAdminRequest(req) {
  return verifySessionToken(req.cookies?.get(COOKIE_NAME)?.value);
}

export function sessionCookieOptions() {
  const isProduction = process.env.NODE_ENV === "production";
  return {
    httpOnly: true,
    // secure=true in production (HTTPS only); false in local dev (HTTP)
    secure: isProduction,
    // strict prevents the cookie from being sent on any cross-site request,
    // including form POSTs from other origins — this is the CSRF mitigation.
    sameSite: "strict",
    path: "/",
    maxAge: SESSION_TTL_MS / 1000,
  };
}

export { COOKIE_NAME };
