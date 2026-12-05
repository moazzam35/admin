import prisma from "../../../../lib/prisma";
import {
  clientIp,
  corsHeaders,
  isDbUnreachableError,
  isMissingColumnError,
  json,
  rateLimit,
  validateReviewPayload,
} from "../../../../lib/helpers";

export const dynamic = "force-dynamic";

const PUBLIC_REVIEW_FIELDS = {
  id: true,
  name: true,
  role: true,
  company: true,
  message: true,
  rating: true,
  createdAt: true,
};

const PUBLIC_REVIEW_SELECT = { ...PUBLIC_REVIEW_FIELDS, verified: true };
const NEWEST_FIRST = { createdAt: "desc" };

// The submitter's email is stored but never returned to the browser.
function toPublicReview(review) {
  const { email, ...rest } = review;
  return rest;
}

// Public list. If the `verified` column has not been added to the database yet,
// fall back to the same query without it and treat every review as pending, so
// the reviews section keeps working instead of failing.
async function loadPublicReviews() {
  try {
    return await prisma.review.findMany({
      orderBy: NEWEST_FIRST,
      select: PUBLIC_REVIEW_SELECT,
    });
  } catch (err) {
    if (!isMissingColumnError(err)) throw err;
    const rows = await prisma.review.findMany({
      orderBy: NEWEST_FIRST,
      select: PUBLIC_REVIEW_FIELDS,
    });
    return rows.map((review) => ({ ...review, verified: false }));
  }
}

// Every submitted review starts pending until an admin verifies it.
async function createPendingReview(data) {
  try {
    return await prisma.review.create({ data: { ...data, verified: false } });
  } catch (err) {
    if (!isMissingColumnError(err)) throw err;
    const created = await prisma.review.create({ data });
    return { ...created, verified: false };
  }
}

// One retry only: a dead database must not hold the request past the browser's
// timeout, otherwise the user sees an aborted request instead of this message.
async function withDbRetry(operation, maxRetries = 1, delayMs = 800) {
  for (let attempt = 0; attempt <= maxRetries; attempt++) {
    try {
      return await operation();
    } catch (err) {
      if (err.code === "P2002" || err.code === "P2004" || attempt === maxRetries) {
        throw err;
      }
      console.warn(
        `Neon DB connection attempt ${attempt + 1} failed, retrying in ${delayMs}ms...`,
        err.message || err
      );
      await new Promise((r) => setTimeout(r, delayMs));
    }
  }
}

// A duplicate visitorId means "this browser already left a review": update that
// row instead of inserting a second one. If the update cannot match, insert
// with a suffixed visitorId so the submission is never lost.
async function upsertReview(data, visitorId, origin) {
  try {
    const created = await withDbRetry(() => createPendingReview({ ...data, visitorId }));
    return json({ review: toPublicReview(created) }, { status: 201, origin });
  } catch (err) {
    const duplicate =
      err.code === "P2002" ||
      err.code === "P2004" ||
      err.meta?.target?.includes("visitorId");
    if (!duplicate) {
      console.error("POST /api/public/reviews failed:", err?.code || err?.message || err);
      if (isDbUnreachableError(err)) {
        return json(
          { error: "The reviews database is unreachable right now, so your review was not saved. Please try again shortly." },
          { status: 503, origin }
        );
      }
      return json({ error: "Failed to save review to database." }, { status: 500, origin });
    }

    try {
      const updated = await withDbRetry(() =>
        prisma.review.update({ where: { visitorId }, data: { ...data } })
      );
      return json({ review: toPublicReview(updated) }, { status: 200, origin });
    } catch (updateErr) {
      console.warn("Update by visitorId failed, inserting with fallback ID:", updateErr?.message);
      const fallback = await withDbRetry(() =>
        prisma.review.create({
          data: { ...data, visitorId: `${visitorId}-${Date.now()}` },
        })
      );
      return json({ review: toPublicReview(fallback) }, { status: 201, origin });
    }
  }
}

// ── GET /api/public/reviews — public reviews, email NEVER exposed ────
export async function GET(req) {
  const origin = req.headers.get("origin");

  try {
    const reviews = await withDbRetry(loadPublicReviews);
    return json({ reviews: reviews || [] }, { origin });
  } catch (err) {
    console.error("GET /api/public/reviews failed:", err?.message || err);
    if (isDbUnreachableError(err)) {
      return json(
        { error: "The reviews database is unreachable right now. Please try again shortly." },
        { status: 503, origin }
      );
    }
    return json(
      { error: "Failed to load reviews. Database may be initializing." },
      { status: 500, origin }
    );
  }
}

// ── POST /api/public/reviews — submit review from portfolio ──────────
export async function POST(req) {
  const origin = req.headers.get("origin");

  // Rate limit: 5 submissions per IP per 10 minutes
  const rl = rateLimit(`review:${clientIp(req)}`, 5, 10 * 60 * 1000);
  if (!rl.allowed) {
    return json(
      { error: `Too many reviews submitted. Try again in ${rl.resetIn}s.` },
      { status: 429, origin }
    );
  }

  const body = await req.json().catch(() => null);
  if (body === null) {
    return json({ error: "Invalid JSON body." }, { status: 400, origin });
  }

  const { data, errors, isSpam } = validateReviewPayload(body);
  if (isSpam) {
    // Honeypot triggered: silently drop bot submission
    return json(
      {
        review: {
          id: 0,
          name: "Anonymous",
          role: null,
          company: null,
          message: "Thank you.",
          rating: 5,
          verified: false,
          createdAt: new Date().toISOString(),
        },
      },
      { status: 201, origin }
    );
  }

  if (errors) {
    return json({ error: errors.join(" "), errors }, { status: 400, origin });
  }

  const rawVisitorId = body.visitorId;
  if (
    typeof rawVisitorId !== "string" ||
    rawVisitorId.trim().length === 0 ||
    rawVisitorId.length > 128 ||
    /[/\\<>]/.test(rawVisitorId)
  ) {
    return json({ error: "Missing or invalid visitor identifier." }, { status: 400, origin });
  }

  return upsertReview(data, rawVisitorId.trim(), origin);
}

// ── OPTIONS /api/public/reviews — CORS preflight ─────────────────────
export async function OPTIONS(req) {
  return new Response(null, {
    status: 204,
    headers: corsHeaders(req.headers.get("origin")),
  });
}
