import { adminJson, unauthorized } from "../../../../lib/helpers";
import { getAnalyticsMetrics, resetAnalyticsStore } from "../../../../lib/analytics";
import { isAdminRequest } from "../../../../lib/auth";

export const dynamic = "force-dynamic";

// ── GET /api/admin/analytics — retrieve aggregated chart metrics ──────
export async function GET(req) {
  if (!isAdminRequest(req)) return unauthorized();

  const { searchParams } = new URL(req.url);
  const range = Math.min(Math.max(parseInt(searchParams.get("range") || "14", 10), 7), 30);

  try {
    const data = await getAnalyticsMetrics(range);
    return adminJson({ analytics: data });
  } catch (err) {
    console.error("GET /api/admin/analytics error:", err?.message || err);
    return adminJson(
      { error: "Failed to generate analytics telemetry." },
      { status: 500 }
    );
  }
}

// ── POST /api/admin/analytics — reset analytics (admin only) ─────────
export async function POST(req) {
  if (!isAdminRequest(req)) return unauthorized();

  try {
    resetAnalyticsStore();
    return adminJson({ ok: true, message: "Analytics store reset successfully." });
  } catch (err) {
    console.error("POST /api/admin/analytics error:", err?.message || err);
    return adminJson({ error: "Failed to reset store." }, { status: 500 });
  }
}
