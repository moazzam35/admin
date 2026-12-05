import prisma from "../../../../../lib/prisma";
import { adminJson, invalidJson, readJsonBody, unauthorized } from "../../../../../lib/helpers";
import { isAdminRequest } from "../../../../../lib/auth";
import {
  ProjectApiError,
  projectErrorResponse,
  reorderProjects,
} from "../../../../../lib/projects";

export const dynamic = "force-dynamic";

/**
 * Resolve the request body to an array of ids.
 * `order` is the current shape; the legacy `items` [{ id, sortOrder }] shape is
 * still accepted when sortOrder values are unique non-negative integers.
 * Returns { order } or { error } — error is a client-safe message.
 */
function resolveOrder(body) {
  const { order, items } = body || {};

  if (Array.isArray(order) && order.length > 0) {
    return { order };
  }

  if (!Array.isArray(items) || items.length === 0) {
    return {
      error: "Must provide 'order' (array of IDs) or 'items' (array of { id, sortOrder }).",
    };
  }

  const seen = new Set();
  for (const item of items) {
    const sortOrder = Number(item?.sortOrder);
    if (!Number.isInteger(sortOrder) || sortOrder < 0) {
      return { error: `Invalid sortOrder: ${item?.sortOrder}` };
    }
    if (seen.has(sortOrder)) {
      return { error: `Duplicate sortOrder: ${sortOrder}` };
    }
    seen.add(sortOrder);
  }

  return {
    order: [...items]
      .sort((a, b) => Number(a.sortOrder) - Number(b.sortOrder))
      .map((item) => item.id),
  };
}

// ── POST /api/admin/projects/reorder — persist a full ordering ───────
// `order` must contain every project id exactly once (positions are derived
// from the array index, so duplicate positions are impossible).
export async function POST(req) {
  if (!isAdminRequest(req)) return unauthorized();

  const body = await readJsonBody(req);
  if (body === undefined) return invalidJson();

  const { order, error } = resolveOrder(body);
  if (error) return adminJson({ error }, { status: 400 });

  try {
    await reorderProjects(prisma, order);
    return adminJson({ ok: true });
  } catch (err) {
    if (!(err instanceof ProjectApiError)) {
      console.error("POST /api/admin/projects/reorder failed:", err?.code || err?.message || err);
    }
    const { status, body: payload } = projectErrorResponse(err);
    return adminJson(payload, { status });
  }
}
