import prisma from "../../../../lib/prisma";
import { corsHeaders, json } from "../../../../lib/helpers";

export const dynamic = "force-dynamic";

// ── GET /api/public/projects — published projects, ordered by sortOrder ─
export async function GET(req) {
  const origin = req.headers.get("origin");
  try {
    const projects = await prisma.project.findMany({
      where: { published: true },
      orderBy: [{ sortOrder: "asc" }, { id: "asc" }],
      select: {
        id: true,
        title: true,
        year: true,
        role: true,
        desc: true,
        tags: true,
        demo: true,
        code: true,
        num: true,
        color: true,
        image: true,
        sortOrder: true,
        createdAt: true,
        updatedAt: true,
      },
    });

    return json({ projects: projects || [] }, { origin });
  } catch (err) {
    console.error("GET /api/public/projects error:", err?.message || err);
    return json(
      { error: "Failed to load projects. Database may be initializing." },
      { status: 500, origin }
    );
  }
}

// ── OPTIONS /api/public/projects — CORS preflight ────────────────────
export async function OPTIONS(req) {
  return new Response(null, {
    status: 204,
    headers: corsHeaders(req.headers.get("origin")),
  });
}

