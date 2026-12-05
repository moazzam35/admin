import { clientIp, corsHeaders, json, rateLimit, collapseWs } from "../../../../lib/helpers";

export const dynamic = "force-dynamic";

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
const WEB3FORMS_ENDPOINT = "https://api.web3forms.com/submit";

/**
 * Deliver a contact message through Web3Forms using a SERVER-side key.
 * Returns { ok: true } only when the provider confirms acceptance, so the
 * caller never reports a success that did not happen.
 */
async function deliverMessage({ name, email, message }) {
  const accessKey = process.env.WEB3FORMS_KEY;
  if (!accessKey) return { ok: false, reason: "not-configured" };

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 8000);
  try {
    const res = await fetch(WEB3FORMS_ENDPOINT, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Accept: "application/json",
      },
      body: JSON.stringify({
        access_key: accessKey,
        subject: `New portfolio message from ${name}`,
        from_name: "Portfolio Contact Form",
        name,
        email,
        message,
      }),
      signal: controller.signal,
    });
    const data = await res.json().catch(() => null);
    return { ok: res.ok && Boolean(data?.success) };
  } catch {
    return { ok: false, reason: "network" };
  } finally {
    clearTimeout(timer);
  }
}

// ── POST /api/public/contact — receive contact form messages ─────────
export async function POST(req) {
  const origin = req.headers.get("origin");

  // Rate limit: 5 contact messages per IP per 10 minutes
  const rl = rateLimit(`contact:${clientIp(req)}`, 5, 10 * 60 * 1000);
  if (!rl.allowed) {
    return json(
      { error: `Too many submissions. Try again in ${rl.resetIn}s.` },
      { status: 429, origin }
    );
  }

  let body;
  try {
    body = await req.json();
  } catch {
    return json({ error: "Invalid JSON body." }, { status: 400, origin });
  }

  if (typeof body !== "object" || body === null || Array.isArray(body)) {
    return json({ error: "Invalid request payload." }, { status: 400, origin });
  }

  // Honeypot trap: if filled, silently return fake success to foil bots
  if (body.website_hp || body.website || body.hp) {
    return json({ success: true, message: "Message sent." }, { status: 200, origin });
  }

  const name = collapseWs(body.name).slice(0, 80);
  const email = collapseWs(body.email).slice(0, 120);
  const message = typeof body.message === "string"
    ? body.message.replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, "").trim().slice(0, 2000)
    : "";

  const errors = [];
  if (!name) errors.push("Name is required.");
  if (!email) errors.push("Email is required.");
  else if (!EMAIL_RE.test(email)) errors.push("Invalid email address format.");
  if (!message) errors.push("Message is required.");

  if (errors.length > 0) {
    return json({ error: errors.join(" "), errors }, { status: 400, origin });
  }

  const delivery = await deliverMessage({ name, email, message });
  if (!delivery.ok) {
    // Log the failure without logging the message body or the sender's email.
    console.error(
      `[contact] delivery failed${delivery.reason ? ` (${delivery.reason})` : ""}`
    );
    return json(
      {
        error:
          "Message could not be delivered right now. Please email moazzampasha356@gmail.com directly.",
      },
      { status: 503, origin }
    );
  }

  return json(
    { success: true, message: "Thank you for reaching out! Your message was received." },
    { status: 200, origin }
  );
}

// ── OPTIONS /api/public/contact — CORS preflight ──────────────────────
export async function OPTIONS(req) {
  return new Response(null, {
    status: 204,
    headers: corsHeaders(req.headers.get("origin")),
  });
}
