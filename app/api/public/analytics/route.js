import { clientIp, corsHeaders, json, rateLimit } from "../../../../lib/helpers";
import { recordVisit } from "../../../../lib/analytics";

export const dynamic = "force-dynamic";

// ── POST /api/public/analytics — record anonymous visitor hit ────────
export async function POST(req) {
  const origin = req.headers.get("origin");
  let body = {};
  try {
    body = await req.json();
  } catch {
    body = {};
  }

  // Throttle anonymous hit recording so the event store cannot be spammed.
  const rl = rateLimit(`analytics:${clientIp(req)}`, 30, 10 * 60 * 1000);
  if (!rl.allowed) {
    return json(
      { recorded: false, error: "Too many requests. Try again later." },
      { status: 429, origin: req.headers.get("origin") }
    );
  }

  const ip = clientIp(req);
  const userAgent = req.headers.get("user-agent") || "";
  const rawPath = typeof body.path === "string" ? body.path : "/";
  const pathName = rawPath.replace(/[\u0000-\u001F\u007F]/g, "").slice(0, 200) || "/";
  const rawRef = typeof body.referrer === "string" ? body.referrer : "";
  const referrer = (rawRef || req.headers.get("referer") || "Direct").slice(0, 500);

  try {
    const visit = await recordVisit({ ip, userAgent, pathName, referrer });
    return json({ recorded: true, id: visit?.id }, { status: 201, origin });
  } catch (err) {
    console.error("POST /api/public/analytics error:", err?.message || err);
    return json({ recorded: false }, { status: 500, origin });
  }
}

// ── OPTIONS /api/public/analytics — CORS preflight ───────────────────
export async function OPTIONS(req) {
  return new Response(null, {
    status: 204,
    headers: corsHeaders(req.headers.get("origin")),
  });
}

