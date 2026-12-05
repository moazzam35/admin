import prisma from "../../../../../lib/prisma";
import {
  adminJson,
  invalidJson,
  parseId,
  readJsonBody,
  unauthorized,
  validateProjectPayload,
} from "../../../../../lib/helpers";
import { isAdminRequest } from "../../../../../lib/auth";
import {
  deleteProject,
  projectErrorResponse,
  updateProject,
} from "../../../../../lib/projects";

export const dynamic = "force-dynamic";

// ── PATCH /api/admin/projects/[id] — update project ──────────────────
// A supplied `position` moves the project, shifting the others into place.
export async function PATCH(req, { params }) {
  if (!isAdminRequest(req)) return unauthorized();

  const id = parseId((await params).id);
  if (id === null) {
    return adminJson({ error: "Invalid project id." }, { status: 400 });
  }

  const body = await readJsonBody(req);
  if (body === undefined) return invalidJson();

  const { data, errors, position, published } = validateProjectPayload(body);
  if (errors) {
    return adminJson({ error: errors.join(" "), errors }, { status: 400 });
  }

  try {
    const project = await updateProject(prisma, id, { data, position, published });
    return adminJson({ project });
  } catch (err) {
    console.error("PATCH /api/admin/projects/[id] failed:", err?.code || err?.message || err);
    const { status, body: payload } = projectErrorResponse(err);
    return adminJson(payload, { status });
  }
}

// ── DELETE /api/admin/projects/[id] — delete project ─────────────────
export async function DELETE(req, { params }) {
  if (!isAdminRequest(req)) return unauthorized();

  const id = parseId((await params).id);
  if (id === null) {
    return adminJson({ error: "Invalid project id." }, { status: 400 });
  }

  try {
    const result = await deleteProject(prisma, id);
    return adminJson({ ok: true, id: result.id });
  } catch (err) {
    console.error("DELETE /api/admin/projects/[id] failed:", err?.code || err?.message || err);
    const { status, body: payload } = projectErrorResponse(err);
    return adminJson(payload, { status });
  }
}
