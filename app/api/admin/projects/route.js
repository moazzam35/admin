import prisma from "../../../../lib/prisma";
import {
  DB_UNREACHABLE_HINT,
  adminJson,
  invalidJson,
  isDbUnreachableError,
  readJsonBody,
  unauthorized,
  validateProjectPayload,
} from "../../../../lib/helpers";
import { isAdminRequest } from "../../../../lib/auth";
import { createProject, projectErrorResponse } from "../../../../lib/projects";

export const dynamic = "force-dynamic";

// ── GET /api/admin/projects — list projects for admin ────────────────
export async function GET(req) {
  if (!isAdminRequest(req)) return unauthorized();

  try {
    const projects = await prisma.project.findMany({
      orderBy: [{ sortOrder: "asc" }, { id: "asc" }],
    });
    return adminJson({ projects: projects || [] });
  } catch (err) {
    console.error("GET /api/admin/projects error:", err?.message || err);
    if (isDbUnreachableError(err)) {
      return adminJson({ error: DB_UNREACHABLE_HINT }, { status: 503 });
    }
    return adminJson({ error: "Failed to load projects." }, { status: 500 });
  }
}

// ── POST /api/admin/projects — create project (admin only) ───────────
// A 1-based `position` inserts at that slot and shifts later projects down;
// omitting it appends. Duplicate titles are rejected with 409.
export async function POST(req) {
  if (!isAdminRequest(req)) return unauthorized();

  const body = await readJsonBody(req);
  if (body === undefined) return invalidJson();

  const { data, errors, position, published } = validateProjectPayload(body);
  if (errors) {
    return adminJson({ error: errors.join(" "), errors }, { status: 400 });
  }

  try {
    const project = await createProject(prisma, { data, position, published });
    return adminJson({ project }, { status: 201 });
  } catch (err) {
    console.error("POST /api/admin/projects failed:", err?.code || err?.message || err);
    const { status, body: payload } = projectErrorResponse(err);
    return adminJson(payload, { status });
  }
}
