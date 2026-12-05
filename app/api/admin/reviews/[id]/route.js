import prisma from "../../../../../lib/prisma";
import {
  REVIEWS_MIGRATION_HINT,
  adminJson,
  invalidJson,
  isMissingColumnError,
  parseId,
  readJsonBody,
  unauthorized,
} from "../../../../../lib/helpers";
import { isAdminRequest } from "../../../../../lib/auth";

export const dynamic = "force-dynamic";

const REVIEW_SELECT = {
  id: true,
  name: true,
  email: true,
  role: true,
  company: true,
  message: true,
  rating: true,
  verified: true,
  createdAt: true,
};

// Shared id resolution for both verbs: { id } or a ready-to-return 401/400.
function resolveTarget(req, params, errorText) {
  if (!isAdminRequest(req)) return { response: unauthorized() };
  const id = parseId(params?.id);
  if (id === null) {
    return { response: adminJson({ error: errorText }, { status: 400 }) };
  }
  return { id };
}

// ── PATCH /api/admin/reviews/[id] — verify / unverify (admin only) ───
export async function PATCH(req, { params }) {
  const { id, response } = resolveTarget(req, await params, "Invalid review id.");
  if (response) return response;

  const body = await readJsonBody(req);
  if (body === undefined) return invalidJson();

  if (typeof body?.verified !== "boolean") {
    return adminJson(
      { error: "Field 'verified' must be true or false." },
      { status: 400 }
    );
  }

  try {
    const existing = await prisma.review.findUnique({ where: { id } });
    if (!existing) {
      return adminJson({ error: "Review not found." }, { status: 404 });
    }

    const review = await prisma.review.update({
      where: { id },
      data: { verified: body.verified },
      select: REVIEW_SELECT,
    });

    return adminJson({ review });
  } catch (err) {
    console.error("PATCH /api/admin/reviews/[id] error:", err?.message || err);
    if (isMissingColumnError(err)) {
      return adminJson({ error: REVIEWS_MIGRATION_HINT }, { status: 503 });
    }
    return adminJson(
      { error: "Failed to update review verification." },
      { status: 500 }
    );
  }
}

// ── DELETE /api/admin/reviews/[id] — delete review (admin only) ──────
export async function DELETE(req, { params }) {
  const { id, response } = resolveTarget(req, await params, "Invalid review id.");
  if (response) return response;

  try {
    const existing = await prisma.review.findUnique({ where: { id } });
    if (!existing) {
      return adminJson({ error: "Review not found." }, { status: 404 });
    }

    await prisma.review.delete({ where: { id } });
    return adminJson({ ok: true, id });
  } catch (err) {
    console.error("DELETE /api/admin/reviews/[id] error:", err?.message || err);
    return adminJson({ error: "Failed to delete review." }, { status: 500 });
  }
}
