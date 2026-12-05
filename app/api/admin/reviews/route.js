import prisma from "../../../../lib/prisma";
import {
  DB_UNREACHABLE_HINT,
  adminJson,
  isDbUnreachableError,
  isMissingColumnError,
  unauthorized,
} from "../../../../lib/helpers";
import { isAdminRequest } from "../../../../lib/auth";

export const dynamic = "force-dynamic";

const ADMIN_REVIEW_FIELDS = {
  id: true,
  name: true,
  email: true,
  role: true,
  company: true,
  message: true,
  rating: true,
  createdAt: true,
};

const ADMIN_REVIEW_SELECT = { ...ADMIN_REVIEW_FIELDS, verified: true };

// List newest first with the `verified` flag. If that column has not been
// migrated yet, list the same rows without it and treat them as pending.
async function loadAdminReviews() {
  try {
    return await prisma.review.findMany({
      orderBy: { createdAt: "desc" },
      select: ADMIN_REVIEW_SELECT,
    });
  } catch (err) {
    if (!isMissingColumnError(err)) throw err;
    const rows = await prisma.review.findMany({
      orderBy: { createdAt: "desc" },
      select: ADMIN_REVIEW_FIELDS,
    });
    return rows.map((review) => ({ ...review, verified: false }));
  }
}

// ── GET /api/admin/reviews — list reviews with emails for admin ──────
export async function GET(req) {
  if (!isAdminRequest(req)) return unauthorized();

  try {
    return adminJson({ reviews: (await loadAdminReviews()) || [] });
  } catch (err) {
    console.error("GET /api/admin/reviews error:", err?.message || err);
    if (isDbUnreachableError(err)) {
      return adminJson({ error: DB_UNREACHABLE_HINT }, { status: 503 });
    }
    return adminJson({ error: "Failed to load reviews." }, { status: 500 });
  }
}
