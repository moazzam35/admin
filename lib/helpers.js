// Shared helpers: input validation + sanitization

export const LIMITS = {
  name: 60,
  email: 120,
  role: 80,
  company: 80,
  message: 1000,
};

// Loose but safe email format check (front and back ends agree on this).
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

// Strip control characters and collapse internal whitespace (sanitization)
export function collapseWs(v) {
  return typeof v === "string"
    ? v
        .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, "")
        .replace(/\s+/g, " ")
        .trim()
    : "";
}

// Prisma raises P2022 when a queried column does not exist yet. The review
// routes use this so the API keeps serving data before `prisma db push` adds
// the Review.verified column — otherwise every review request would 500.
export function isMissingColumnError(err) {
  return (
    err?.code === "P2022" ||
    /column\s+.+\s+does not exist/i.test(err?.message || "")
  );
}

// Prisma cannot open a connection to the configured database.
export function isDbUnreachableError(err) {
  return (
    ["P1000", "P1001", "P1017"].includes(err?.code) ||
    /Can't reach database server|ECONNREFUSED|ETIMEDOUT|ENOTFOUND|Connection terminated/i.test(
      err?.message || ""
    )
  );
}

export const DB_UNREACHABLE_HINT =
  "The API cannot connect to its PostgreSQL database (DATABASE_URL). Check that the database is running and that the connection string is current, then retry.";

export const REVIEWS_MIGRATION_HINT =
  "Review verification is not set up in the database yet. Run `npx prisma db push` in admin, then try again.";

// Validate + normalize an incoming review payload.
// Returns { data } on success, { isSpam: true } on bot trap, or { errors } on failure.
export function validateReviewPayload(body) {
  const errors = [];
  if (typeof body !== "object" || body === null || Array.isArray(body)) {
    return { errors: ["Invalid request body."] };
  }

  // Honeypot trap: bots automatically populate hidden fields
  if (body.website_hp || body.phone_confirm || body.hp) {
    return { isSpam: true };
  }

  const name = collapseWs(body.name).slice(0, LIMITS.name);
  // Email is optional; stored but NEVER returned by the public GET.
  // Lowercased so admin search / dedupe stays simple.
  const emailRaw = collapseWs(body.email || "").slice(0, LIMITS.email);
  const email = emailRaw ? emailRaw.toLowerCase() : null;
  const role = collapseWs(body.role || "").slice(0, LIMITS.role);
  const company = collapseWs(body.company || "").slice(0, LIMITS.company);
  // Keep message formatting: strip control chars, trim outer whitespace
  const message =
    typeof body.message === "string"
      ? body.message.replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, "").trim()
      : "";

  // Basic spam check: reject excessive links in the review text
  const linkMatches = message.match(/https?:\/\/|www\./gi);
  if (linkMatches && linkMatches.length > 2) {
    return { errors: ["Reviews cannot contain multiple external links."] };
  }

  if (!name) errors.push("Name is required.");
  if (name.length > LIMITS.name) errors.push(`Name must be ${LIMITS.name} characters or fewer.`);
  if (emailRaw && !EMAIL_RE.test(emailRaw)) {
    errors.push("Please enter a valid email address.");
  }
  if (!message) errors.push("Review message is required.");
  if (message.length > LIMITS.message) {
    errors.push(`Review must be ${LIMITS.message} characters or fewer.`);
  }
  if (role.length > LIMITS.role) errors.push(`Role must be ${LIMITS.role} characters or fewer.`);
  if (company.length > LIMITS.company) {
    errors.push(`Company must be ${LIMITS.company} characters or fewer.`);
  }

  const rating = Number(body.rating);
  if (!Number.isInteger(rating) || rating < 1 || rating > 5) {
    errors.push("Rating must be an integer between 1 and 5.");
  }

  // Validate visitorId: must be a non-empty string, max 128 chars, no path traversal
  const rawVisitorId = body.visitorId;
  if (rawVisitorId !== undefined && rawVisitorId !== null) {
    if (typeof rawVisitorId !== "string" || rawVisitorId.trim().length === 0 || rawVisitorId.length > 128) {
      errors.push("Invalid visitor identifier.");
    }
  }

  if (errors.length) return { errors };

  return { data: { name, email, role: role || null, company: company || null, message, rating } };
}

// Naive fixed-window in-memory rate limiter (per serverless instance).
// Keyed by IP + bucket name. Good-enough abuse protection for a small app.
const buckets = new Map();

export function rateLimit(key, limit, windowMs) {
  const now = Date.now();
  const entry = buckets.get(key) || { count: 0, resetAt: now + windowMs };
  if (now > entry.resetAt) {
    entry.count = 0;
    entry.resetAt = now + windowMs;
  }
  entry.count += 1;
  buckets.set(key, entry);

  // Opportunistic cleanup so the map cannot grow unbounded
  if (buckets.size > 5000) {
    for (const [k, v] of buckets) {
      if (now > v.resetAt) buckets.delete(k);
    }
  }

  return {
    allowed: entry.count <= limit,
    remaining: Math.max(0, limit - entry.count),
    resetIn: Math.ceil((entry.resetAt - now) / 1000),
  };
}

// Best-effort client IP extraction behind Vercel/proxies
export function clientIp(req) {
  const fwd = req.headers.get("x-forwarded-for");
  if (fwd) return fwd.split(",")[0].trim();
  return req.headers.get("x-real-ip") || "unknown";
}

// CORS: return the explicit allowlist from env — NEVER fall back to wildcard.
// If ALLOWED_ORIGINS is not set, the allowlist is empty: no cross-origin access.
export function allowedOrigins() {
  const rawList = [];
  if (process.env.ALLOWED_ORIGINS) {
    rawList.push(...process.env.ALLOWED_ORIGINS.split(","));
  }
  if (process.env.FRONTEND_URL) {
    rawList.push(process.env.FRONTEND_URL);
  }
  const cleanList = new Set();
  for (const item of rawList) {
    const trimmed = item?.trim()?.replace(/^["']|["']$/g, "");
    if (!trimmed) continue;
    cleanList.add(trimmed);
    try {
      const parsed = new URL(trimmed);
      cleanList.add(parsed.origin);
    } catch {}
  }
  return [...cleanList];
}

// Validate + normalize incoming project payload
export function validateProjectPayload(body) {
  const errors = [];
  if (typeof body !== "object" || body === null || Array.isArray(body)) {
    return { errors: ["Invalid request body."] };
  }

  const title = collapseWs(body.title || "").slice(0, 120);
  const year = collapseWs(body.year || "").slice(0, 20);
  const role = collapseWs(body.role || "").slice(0, 100);
  const desc =
    typeof body.desc === "string"
      ? body.desc.replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, "").trim()
      : "";

  if (!title) errors.push("Title is required.");
  if (!year) errors.push("Year is required.");
  if (!role) errors.push("Role/Category is required.");
  if (!desc) errors.push("Description is required.");

  let tags = [];
  if (Array.isArray(body.tags)) {
    tags = body.tags
      .map((t) => collapseWs(String(t)).slice(0, 50))
      .filter(Boolean);
  } else if (typeof body.tags === "string") {
    tags = body.tags
      .split(",")
      .map((t) => collapseWs(t).slice(0, 50))
      .filter(Boolean);
  }

  // Drop duplicate tags (case-insensitive) so a repeated chip never reaches the DB.
  const seenTags = new Set();
  tags = tags.filter((tag) => {
    const key = tag.toLowerCase();
    if (seenTags.has(key)) return false;
    seenTags.add(key);
    return true;
  });

  const demo = typeof body.demo === "string" ? body.demo.trim() : null;
  const code = typeof body.code === "string" ? body.code.trim() : null;
  const num = typeof body.num === "string" ? collapseWs(body.num).slice(0, 10) : null;
  const color = typeof body.color === "string" ? collapseWs(body.color).slice(0, 30) : null;
  const image = typeof body.image === "string" ? body.image.trim() : null;

  // Visibility: omitted means "leave as-is" (create defaults to published).
  let published;
  if (body.published !== undefined && body.published !== null) {
    if (typeof body.published !== "boolean") {
      errors.push("Published must be true or false.");
    } else {
      published = body.published;
    }
  }

  // Position is 1-based. Empty/omitted means append (create) or keep (edit).
  // A legacy 0-based `sortOrder` is accepted as a fallback.
  let position;
  if (body.position !== undefined && body.position !== null && body.position !== "") {
    const parsed = Number(body.position);
    if (!Number.isInteger(parsed) || parsed < 1) {
      errors.push("Position must be a whole number of 1 or greater.");
    } else {
      position = parsed;
    }
  } else if (Number.isInteger(body.sortOrder) && body.sortOrder >= 0) {
    position = body.sortOrder + 1;
  }

  // Basic URL validation if provided
  const urlPattern = /^(https?:\/\/|\/|#)/i;
  const imagePattern = /^(https?:\/\/|\/)/i;
  if (demo && !urlPattern.test(demo)) {
    errors.push("Live Demo must be a valid URL starting with http://, https://, or /.");
  }
  if (code && !urlPattern.test(code)) {
    errors.push("GitHub Repository must be a valid URL starting with http:// or https://.");
  }
  if (image && !imagePattern.test(image)) {
    errors.push("Image must be a valid URL starting with http://, https://, or /.");
  }

  if (errors.length) return { errors };

  return {
    data: {
      title,
      year,
      role,
      desc,
      tags,
      demo: demo || null,
      code: code || null,
      num: num || null,
      color: color || null,
      image: image || null,
    },
    position,
    published,
  };
}

/**
 * Build CORS headers for a public API response.
 * - If origin is in the allowlist → reflect it.
 * - If origin is a localhost variant → allow it (dev only).
 * - Otherwise → emit NO Access-Control-Allow-Origin header (browser blocks request).
 * - NEVER emits "*".
 */
export function corsHeaders(origin) {
  const allowed = allowedOrigins();
  // Localhost is a development convenience only. In production the allowlist
  // from ALLOWED_ORIGINS / FRONTEND_URL is the single source of truth, so an
  // arbitrary local server cannot drive the public write endpoints.
  const isLocalhost =
    process.env.NODE_ENV !== "production" && origin
      ? /^https?:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/.test(origin)
      : false;

  let allowOrigin;
  if (isLocalhost) {
    allowOrigin = origin;
  } else if (origin && allowed.includes(origin)) {
    allowOrigin = origin;
  }
  // If allowOrigin remains undefined, the header is simply not set.

  const headers = {
    "Access-Control-Allow-Methods": "GET, POST, PATCH, PUT, DELETE, OPTIONS",
    "Access-Control-Allow-Headers": "Content-Type, Accept, Authorization",
    "Access-Control-Max-Age": "86400",
    Vary: "Origin",
  };
  if (allowOrigin) headers["Access-Control-Allow-Origin"] = allowOrigin;
  return headers;
}

export function json(data, { status = 200, origin } = {}) {
  return Response.json(data, {
    status,
    headers: {
      ...corsHeaders(origin),
      "Cache-Control": "no-store, no-cache, must-revalidate, proxy-revalidate",
      Pragma: "no-cache",
      Expires: "0",
    },
  });
}

/**
 * Returns a JSON 401 response with NO CORS headers.
 * Use for admin-only endpoints — the admin panel is same-origin, so it
 * never needs CORS headers, and cross-origin callers must be blocked entirely.
 */
export function adminJson(data, { status = 200 } = {}) {
  return Response.json(data, {
    status,
    headers: {
      "Cache-Control": "no-store, no-cache, must-revalidate, proxy-revalidate",
      Pragma: "no-cache",
      Expires: "0",
    },
  });
}

/* ── Route handler shorthands ──────────────────────────────────────────
 * Every admin route opens with the same 401 check, the same JSON parse and
 * (where relevant) the same numeric-id check. These keep the handlers to the
 * part that differs.
 */

export function unauthorized() {
  return adminJson({ error: "Unauthorized" }, { status: 401 });
}

// Returns undefined when the body is not valid JSON (JSON.parse never does),
// so the caller can bail with invalidJson().
export async function readJsonBody(req) {
  try {
    return await req.json();
  } catch {
    return undefined;
  }
}

export function invalidJson() {
  return adminJson({ error: "Invalid JSON body." }, { status: 400 });
}

// Positive integer route id, or null when the segment is not one.
export function parseId(value) {
  const id = Number(value);
  return Number.isInteger(id) && id > 0 ? id : null;
}
