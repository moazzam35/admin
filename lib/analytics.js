import fs from "fs";
import path from "path";
import crypto from "crypto";
import prisma from "./prisma";

// Path to persistent analytics event store
const DATA_DIR = path.join(process.cwd(), "data");
const STORE_PATH = path.join(DATA_DIR, "analytics-events.json");

// Ensure the data directory exists.
//
// Returns false when the filesystem is not writable (Vercel's serverless
// runtime is read-only), so callers degrade to an empty store instead of
// throwing a 500. Persisting analytics on such a host requires a real store
// (Postgres table or KV) — see the deployment notes.
function ensureStorage() {
  try {
    if (!fs.existsSync(DATA_DIR)) {
      fs.mkdirSync(DATA_DIR, { recursive: true });
    }
    if (!fs.existsSync(STORE_PATH)) {
      fs.writeFileSync(STORE_PATH, JSON.stringify({ events: [] }, null, 2), "utf8");
    }
    return true;
  } catch (err) {
    console.error(
      "[analytics] persistent store unavailable (read-only filesystem):",
      err?.message || err
    );
    return false;
  }
}

// Anonymize IP via SHA-256 hash with date salt for privacy (GDPR compliant)
export function anonymizeIp(ip) {
  if (!ip || ip === "::1" || ip === "127.0.0.1") return "local-dev";
  const salt = new Date().toISOString().slice(0, 7); // monthly salt
  return crypto.createHash("sha256").update(ip + salt).digest("hex").slice(0, 16);
}

// Parse device category from User-Agent string
export function parseDevice(userAgent = "") {
  const ua = userAgent.toLowerCase();
  if (/tablet|ipad|playbook|silk/i.test(ua)) return "Tablet";
  if (/mobile|iphone|ipod|android.*mobile|blackberry|bb10|opera mini|iemobile/i.test(ua)) {
    return "Mobile";
  }
  return "Desktop";
}

// Parse referrer domain
export function parseReferrer(ref = "") {
  if (!ref || ref === "Direct" || ref === "") return "Direct";
  try {
    const url = new URL(ref);
    const host = url.hostname.toLowerCase();
    if (host.includes("github")) return "GitHub";
    if (host.includes("linkedin")) return "LinkedIn";
    if (host.includes("google")) return "Google";
    if (host.includes("twitter") || host.includes("x.com")) return "Twitter / X";
    return host.replace(/^www\./, "");
  } catch {
    return "Direct";
  }
}

// Record a new real visitor hit
export async function recordVisit({ ip, userAgent, pathName, referrer }) {
  try {
    ensureStorage();
    const visitorId = anonymizeIp(ip);
    const device = parseDevice(userAgent);
    const source = parseReferrer(referrer);
    const timestamp = new Date().toISOString();

    const record = {
      id: crypto.randomUUID ? crypto.randomUUID() : Math.random().toString(36).slice(2),
      visitorId,
      device,
      source,
      path: pathName || "/",
      timestamp,
    };

    let data = { events: [] };
    try {
      const content = fs.readFileSync(STORE_PATH, "utf8");
      data = JSON.parse(content);
      if (!Array.isArray(data.events)) data.events = [];
    } catch {
      data = { events: [] };
    }

    data.events.push(record);

    // Prune older events beyond 60 days
    const cutoff = new Date(Date.now() - 60 * 24 * 60 * 60 * 1000).toISOString();
    data.events = data.events.filter((e) => e.timestamp >= cutoff);
    if (data.events.length > 10000) {
      data.events = data.events.slice(-10000);
    }

    fs.writeFileSync(STORE_PATH, JSON.stringify(data, null, 2), "utf8");
    return record;
  } catch (err) {
    console.error("Failed to record visit:", err);
    return null;
  }
}

// Aggregate analytics metrics starting from today — ZERO MOCK OR DUMMY DATA
export async function getAnalyticsMetrics(rangeDays = 14) {
  ensureStorage();
  let storedEvents = [];
  try {
    const content = fs.readFileSync(STORE_PATH, "utf8");
    const parsed = JSON.parse(content);
    if (Array.isArray(parsed.events)) storedEvents = parsed.events;
  } catch {
    storedEvents = [];
  }

  // Real reviews from PostgreSQL to correlate reviews submitted with visitor peaks
  let realReviews = [];
  try {
    realReviews = await prisma.review.findMany({
      select: { createdAt: true },
      orderBy: { createdAt: "asc" },
    });
  } catch {
    realReviews = [];
  }

  const daysCount = Math.min(Math.max(rangeDays, 7), 30);
  const now = new Date();

  // 1. Build Daily Traffic array (Strictly 0 until real visits are recorded)
  const dailyTraffic = [];
  const dayBuckets = {};

  for (let i = daysCount - 1; i >= 0; i--) {
    const d = new Date(now.getTime() - i * 24 * 60 * 60 * 1000);
    const dateKey = d.toISOString().slice(0, 10);
    const label = d.toLocaleDateString("en-US", { month: "short", day: "numeric" });

    dayBuckets[dateKey] = {
      date: dateKey,
      label,
      visitors: 0,
      pageViews: 0,
      reviews: 0,
      uniqueIps: new Set(),
    };
  }

  // Count real recorded events from real visitors
  storedEvents.forEach((ev) => {
    if (!ev.timestamp) return;
    const dateKey = ev.timestamp.slice(0, 10);
    if (dayBuckets[dateKey]) {
      dayBuckets[dateKey].pageViews += 1;
      if (!dayBuckets[dateKey].uniqueIps.has(ev.visitorId)) {
        dayBuckets[dateKey].uniqueIps.add(ev.visitorId);
        dayBuckets[dateKey].visitors += 1;
      }
    }
  });

  // Count real database reviews submitted per day
  realReviews.forEach((rev) => {
    if (!rev.createdAt) return;
    const dateKey = new Date(rev.createdAt).toISOString().slice(0, 10);
    if (dayBuckets[dateKey]) {
      dayBuckets[dateKey].reviews += 1;
    }
  });

  Object.keys(dayBuckets).forEach((key) => {
    const item = dayBuckets[key];
    dailyTraffic.push({
      date: item.date,
      label: item.label,
      visitors: item.visitors,
      pageViews: item.pageViews,
      reviews: item.reviews,
    });
  });

  // 2. Build Hourly Peak Traffic distribution (Strictly from real recorded events)
  const hourlyBuckets = Array(24).fill(0);
  storedEvents.forEach((ev) => {
    if (!ev.timestamp) return;
    const hour = new Date(ev.timestamp).getUTCHours();
    if (hourlyBuckets[hour] !== undefined) {
      hourlyBuckets[hour] += 1;
    }
  });

  // Calculate actual peak hour from recorded data
  let peakHour = -1;
  let peakCount = 0;
  hourlyBuckets.forEach((cnt, hr) => {
    if (cnt > peakCount) {
      peakCount = cnt;
      peakHour = hr;
    }
  });

  let peakWindowText = "Awaiting traffic";
  if (peakHour !== -1 && peakCount > 0) {
    const ampmStart = peakHour >= 12 ? "PM" : "AM";
    const ampmEnd = (peakHour + 1) % 24 >= 12 ? "PM" : "AM";
    const displayStart = peakHour % 12 === 0 ? 12 : peakHour % 12;
    const endH = (peakHour + 1) % 24;
    const displayEnd = endH % 12 === 0 ? 12 : endH % 12;
    peakWindowText = `${displayStart}:00 ${ampmStart} – ${displayEnd}:00 ${ampmEnd}`;
  }

  const hourlyActivity = hourlyBuckets.map((count, hour) => {
    const ampm = hour >= 12 ? "PM" : "AM";
    const displayHour = hour % 12 === 0 ? 12 : hour % 12;
    return {
      hour,
      label: `${displayHour} ${ampm}`,
      visitors: count,
    };
  });

  // 3. Device Distribution (Strictly from real events)
  const deviceCounts = { Desktop: 0, Mobile: 0, Tablet: 0 };
  storedEvents.forEach((ev) => {
    if (ev.device && deviceCounts[ev.device] !== undefined) {
      deviceCounts[ev.device] += 1;
    }
  });

  const totalDeviceHits = Object.values(deviceCounts).reduce((a, b) => a + b, 0);
  const deviceDistribution = [
    {
      name: "Desktop",
      value: deviceCounts.Desktop,
      percentage: totalDeviceHits > 0 ? `${Math.round((deviceCounts.Desktop / totalDeviceHits) * 100)}%` : "0%",
      color: "#d4ff00",
    },
    {
      name: "Mobile",
      value: deviceCounts.Mobile,
      percentage: totalDeviceHits > 0 ? `${Math.round((deviceCounts.Mobile / totalDeviceHits) * 100)}%` : "0%",
      color: "#38bdf8",
    },
    {
      name: "Tablet",
      value: deviceCounts.Tablet,
      percentage: totalDeviceHits > 0 ? `${Math.round((deviceCounts.Tablet / totalDeviceHits) * 100)}%` : "0%",
      color: "#a78bfa",
    },
  ];

  // 4. Top Referrers (Strictly from real events)
  const referrerCounts = {};
  storedEvents.forEach((ev) => {
    const src = ev.source || "Direct";
    referrerCounts[src] = (referrerCounts[src] || 0) + 1;
  });

  const totalRefs = Object.values(referrerCounts).reduce((a, b) => a + b, 0);
  const topReferrers = Object.entries(referrerCounts)
    .map(([source, count]) => ({
      source,
      visitors: count,
      percentage: totalRefs > 0 ? `${Math.round((count / totalRefs) * 100)}%` : "0%",
    }))
    .sort((a, b) => b.visitors - a.visitors);

  // 5. Real Overall Totals & KPIs
  const totalVisitors = dailyTraffic.reduce((acc, curr) => acc + curr.visitors, 0);
  const totalPageViews = dailyTraffic.reduce((acc, curr) => acc + curr.pageViews, 0);
  const todayEntry = dailyTraffic[dailyTraffic.length - 1] || { visitors: 0, pageViews: 0 };
  const viewsPerVisitor = totalVisitors > 0 ? (totalPageViews / totalVisitors).toFixed(1) : "0.0";

  return {
    rangeDays: daysCount,
    dailyTraffic,
    hourlyActivity,
    deviceDistribution,
    topReferrers,
    kpis: {
      totalVisitors,
      totalPageViews,
      viewsPerVisitor,
      activeToday: todayEntry.visitors,
      viewsToday: todayEntry.pageViews,
      peakWindow: peakWindowText,
      hasRealData: storedEvents.length > 0,
      totalRecordedHits: storedEvents.length,
    },
  };
}

// Clear store to start completely fresh from today if needed
export function resetAnalyticsStore() {
  ensureStorage();
  fs.writeFileSync(STORE_PATH, JSON.stringify({ events: [] }, null, 2), "utf8");
}
