"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import {
  IconStar,
  IconReviews,
  IconFolder,
  IconServer,
  IconSparkles,
  IconExternal,
  IconRefresh,
  IconShield,
  IconCheck,
  IconAlert,
  IconPlus,
  IconTrash,
  IconCode,
  IconClose,
  IconSpinner,
} from "./components/icons";
import dynamic from "next/dynamic";

const AnalyticsCharts = dynamic(
  () => import("./components/analytics-charts"),
  {
    ssr: false,
    loading: () => (
      <div className="admin-stat-card" style={{ padding: 24, margin: "28px 0" }}>
        <div className="admin-skeleton" style={{ height: 340, width: "100%" }} />
      </div>
    ),
  }
);

// Deterministic UTC date formatter to prevent SSR/hydration mismatch
function formatDate(dateVal) {
  if (!dateVal) return "—";
  try {
    const d = new Date(dateVal);
    if (isNaN(d.getTime())) return "—";
    const year = d.getUTCFullYear();
    const month = String(d.getUTCMonth() + 1).padStart(2, "0");
    const day = String(d.getUTCDate()).padStart(2, "0");
    return `${year}-${month}-${day}`;
  } catch {
    return "—";
  }
}

// Clamped star string generator to avoid RangeError
function renderStars(rating) {
  const count = Math.max(1, Math.min(5, Math.round(Number(rating) || 5)));
  return "★".repeat(count);
}

/** One KPI tile on the overview grid. */
function StatCard({ label, color, icon, value, sub, valueStyle }) {
  return (
    <div className="admin-stat-card">
      <div className="admin-stat-top">
        <span className="admin-stat-label">{label}</span>
        <div className="admin-stat-icon-wrap" style={{ color }}>
          {icon}
        </div>
      </div>
      <div className="admin-stat-value" style={valueStyle}>
        {value}
      </div>
      <div className="admin-stat-subtext">{sub}</div>
    </div>
  );
}

export default function AdminOverviewPage() {
  const router = useRouter();
  const [authorized, setAuthorized] = useState(false);
  const [reviews, setReviews] = useState([]);
  const [projects, setProjects] = useState([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [deleteTarget, setDeleteTarget] = useState(null);
  const [deletingId, setDeletingId] = useState(null);

  // Fetch reviews & projects data
  const loadDashboardData = useCallback(async (isManual = false) => {
    if (isManual) setRefreshing(true);
    setError("");

    try {
      const [reviewsRes, projectsRes] = await Promise.all([
        fetch("/api/admin/reviews", { cache: "no-store" }).catch(() => null),
        fetch("/api/admin/projects", { cache: "no-store" }).catch(() => null),
      ]);

      // Surface the API's own message (e.g. "database unreachable") instead of
      // failing silently with empty cards.
      const failures = [];

      if (reviewsRes) {
        const revData = await reviewsRes.json().catch(() => ({}));
        if (reviewsRes.ok) {
          setReviews(Array.isArray(revData.reviews) ? revData.reviews : []);
        } else if (reviewsRes.status === 401) {
          router.replace("/");
          return;
        } else {
          failures.push(revData.error || "Failed to load reviews.");
        }
      } else {
        failures.push("Failed to load reviews.");
      }

      if (projectsRes) {
        const projData = await projectsRes.json().catch(() => ({}));
        if (projectsRes.ok) {
          setProjects(Array.isArray(projData.projects) ? projData.projects : []);
        } else if (projectsRes.status === 401) {
          router.replace("/");
          return;
        } else {
          failures.push(projData.error || "Failed to load projects.");
        }
      } else {
        failures.push("Failed to load projects.");
      }

      if (failures.length > 0) {
        setError(failures[0]);
      } else if (isManual) {
        setNotice("Dashboard data synchronized with the database.");
        setTimeout(() => setNotice(""), 3500);
      }
    } catch {
      setError("Failed to synchronize dashboard metrics. Please check your network connection.");
    } finally {
      setLoading(false);
      if (isManual) setRefreshing(false);
    }
  }, []);

  // Strict session verification guard (matching reviews and projects pattern)
  useEffect(() => {
    let active = true;

    (async () => {
      try {
        const authRes = await fetch("/api/auth/session", { cache: "no-store" });
        const authData = await authRes.json().catch(() => ({ authenticated: false }));

        if (!authData.authenticated) {
          if (active) router.replace("/");
          return;
        }

        if (active) {
          setAuthorized(true);
          await loadDashboardData(false);
        }
      } catch {
        if (active) router.replace("/");
      }
    })();

    return () => {
      active = false;
    };
  }, [router, loadDashboardData]);

  // Delete review handler from overview
  async function handleDeleteReview() {
    if (!deleteTarget) return;
    const targetId = deleteTarget.id;
    setDeletingId(targetId);
    setError("");

    try {
      const res = await fetch(`/api/admin/reviews/${targetId}`, { method: "DELETE" });
      const data = await res.json().catch(() => ({}));

      if (res.ok) {
        setNotice(`Review by ${deleteTarget.name} has been deleted.`);
        setDeleteTarget(null);
        await loadDashboardData(false);
        setTimeout(() => setNotice(""), 4500);
      } else if (res.status === 401) {
        router.replace("/");
      } else {
        setError(data.error || "Failed to delete review.");
        setDeleteTarget(null);
      }
    } catch {
      setError("Network error while attempting deletion.");
      setDeleteTarget(null);
    } finally {
      setDeletingId(null);
    }
  }

  // Derived statistics
  const stats = useMemo(() => {
    const revCount = reviews.length;
    const avgRating =
      revCount > 0
        ? (reviews.reduce((acc, r) => acc + (r.rating || 0), 0) / revCount).toFixed(1)
        : "—";
    const fiveStar = reviews.filter((r) => r.rating === 5).length;
    const fiveStarPercent = revCount > 0 ? `${Math.round((fiveStar / revCount) * 100)}%` : "0%";

    const projCount = projects.length;
    const allTags = new Set();
    projects.forEach((p) => {
      if (Array.isArray(p.tags)) p.tags.forEach((t) => allTags.add(t));
    });

    return {
      revCount,
      avgRating,
      fiveStar,
      fiveStarPercent,
      projCount,
      tagCount: allTags.size,
      latestReview: reviews[0] || null,
      topProject: projects[0] || null,
    };
  }, [reviews, projects]);

  return (
    <>
      {/* Main Container */}
      <main className="admin-main-wrap">
        {/* Toast Notices */}
        {notice && (
          <div className="admin-alert-success" role="status" style={{ marginBottom: 20 }}>
            <IconCheck size={18} />
            <div style={{ flex: 1 }}>{notice}</div>
            <button
              type="button"
              onClick={() => setNotice("")}
              className="admin-btn-ghost"
              style={{ padding: 4, height: "auto" }}
            >
              <IconClose size={13} />
            </button>
          </div>
        )}

        {/* Global Error Alert */}
        {error && (
          <div className="admin-alert-error" role="alert" style={{ marginBottom: 20 }}>
            <IconAlert size={18} />
            <div style={{ flex: 1 }}>{error}</div>
            <button
              type="button"
              onClick={() => loadDashboardData(true)}
              className="admin-btn-ghost"
              style={{ padding: "4px 10px", fontSize: 12, height: "auto" }}
            >
              Retry
            </button>
          </div>
        )}

        {/* Welcome Hero Banner */}
        <section className="admin-welcome-hero" aria-label="Welcome banner">
          <div className="admin-welcome-top">
            <div className="admin-welcome-badge">
              <IconSparkles size={13} />
              <span>Central Command Hub</span>
            </div>
            <button
              type="button"
              onClick={() => loadDashboardData(true)}
              disabled={refreshing || loading}
              className="admin-btn-ghost"
              style={{ fontSize: 12, padding: "5px 12px" }}
              title="Refresh live metrics"
            >
              <IconRefresh size={13} className={refreshing ? "admin-spin" : ""} />
              <span>{refreshing ? "Synchronizing Data…" : "Sync Realtime Data"}</span>
            </button>
          </div>

          <h1 className="admin-welcome-title">
            Welcome back, <span>MOAZZAM</span>
          </h1>
          <p className="admin-welcome-desc">
            Your live portfolio management hub is active and secured. Moderate incoming testimonials,
            update curated project showcases, and verify that your cloud backend and API gateways remain protected.
          </p>
        </section>

        {/* Loading State Skeleton */}
        {loading || !authorized ? (
          <div style={{ display: "flex", flexDirection: "column", gap: 24, marginTop: 20 }}>
            <div className="admin-stats-grid">
              <div className="admin-skeleton" style={{ height: 110 }} />
              <div className="admin-skeleton" style={{ height: 110 }} />
              <div className="admin-skeleton" style={{ height: 110 }} />
              <div className="admin-skeleton" style={{ height: 110 }} />
            </div>
            <div className="admin-modules-grid">
              <div className="admin-skeleton" style={{ height: 260 }} />
              <div className="admin-skeleton" style={{ height: 260 }} />
              <div className="admin-skeleton" style={{ height: 260 }} />
            </div>
          </div>
        ) : (
          <>
            {/* 4 Statistics KPI Grid */}
            <section className="admin-stats-grid" aria-label="Overview KPI metrics">
              {/* Cards 1-4: reviews, rating, projects, health */}
              <StatCard
                label="Client Reviews"
                color="#d4ff00"
                icon={<IconReviews size={16} />}
                value={stats.revCount}
                sub={
                  <>
                    <span className="admin-stat-subtext-accent">{stats.fiveStarPercent}</span>
                    <span>5-star rating ({stats.fiveStar})</span>
                  </>
                }
              />
              <StatCard
                label="Average Score"
                color="#fbbf24"
                icon={<IconStar size={16} filled={true} />}
                value={
                  <>
                    {stats.avgRating}
                    {stats.avgRating !== "—" && (
                      <span style={{ fontSize: 14, color: "var(--admin-text-muted)" }}>/ 5.0</span>
                    )}
                  </>
                }
                sub={
                  <>
                    <IconCheck size={12} style={{ color: "#4ade80" }} />
                    <span>Public client satisfaction</span>
                  </>
                }
              />
              <StatCard
                label="Showcase Projects"
                color="#60a5fa"
                icon={<IconFolder size={16} />}
                value={stats.projCount}
                sub={
                  <>
                    <span className="admin-stat-subtext-accent">{stats.tagCount}</span>
                    <span>skills & tech tags indexed</span>
                  </>
                }
              />
              <StatCard
                label="Security & Health"
                color="#4ade80"
                icon={<IconShield size={16} />}
                value="Operational"
                valueStyle={{ fontSize: 22, color: "#4ade80" }}
                sub={<span>Neon DB synced · 99.98%</span>}
              />
            </section>

            {/* Interactive User Activity & Traffic Charts (Recharts) */}
            <AnalyticsCharts />

            {/* 3 Interactive Hub Control Modules */}
            <section className="admin-modules-grid" aria-label="Quick management hubs">
              {/* Module 1: Reviews */}
              <div className="admin-module-card">
                <div>
                  <div className="admin-module-head">
                    <div className="admin-module-icon">
                      <IconReviews size={22} />
                    </div>
                    <div className="admin-status-pill">
                      <span className="admin-status-dot" aria-hidden="true" />
                      <span>{stats.revCount} Live</span>
                    </div>
                  </div>
                  <h2 className="admin-module-title">Testimonials & Reviews</h2>
                  <p className="admin-module-desc">
                    Curate feedback left by clients, collaborators, and visitors. Delete spam, monitor ratings,
                    and maintain your portfolio reputation.
                  </p>

                  <div className="admin-module-preview-box">
                    <div className="admin-module-preview-meta">
                      <span>LATEST SUBMISSION</span>
                      <span>{stats.latestReview ? formatDate(stats.latestReview.createdAt) : "None"}</span>
                    </div>
                    {stats.latestReview ? (
                      <>
                        <div style={{ fontWeight: 600, color: "#fff", marginBottom: 3 }}>
                          {stats.latestReview.name}{" "}
                          <span style={{ color: "var(--admin-text-faint)", fontWeight: 400 }}>
                            ({stats.latestReview.rating}★)
                          </span>
                        </div>
                        <p className="admin-module-preview-text">
                          “{stats.latestReview.message}”
                        </p>
                      </>
                    ) : (
                      <p className="admin-module-preview-text">No reviews received yet.</p>
                    )}
                  </div>
                </div>

                <div className="admin-module-actions">
                  <Link href="/admin/reviews" className="admin-btn-primary" style={{ flex: 1, textDecoration: "none" }}>
                    <span>Manage Reviews</span>
                    <span aria-hidden="true">→</span>
                  </Link>
                </div>
              </div>

              {/* Module 2: Projects */}
              <div className="admin-module-card">
                <div>
                  <div className="admin-module-head">
                    <div className="admin-module-icon">
                      <IconFolder size={22} />
                    </div>
                    <div className="admin-status-pill">
                      <span className="admin-status-dot" aria-hidden="true" />
                      <span>{stats.projCount} Featured</span>
                    </div>
                  </div>
                  <h2 className="admin-module-title">Portfolio Projects</h2>
                  <p className="admin-module-desc">
                    Publish work highlights, customize category labels, arrange display sequence with drag
                    order, and keep demo and repository links up to date.
                  </p>

                  <div className="admin-module-preview-box">
                    <div className="admin-module-preview-meta">
                      <span>TOP SHOWCASE</span>
                      <span>{stats.topProject?.year || "Featured"}</span>
                    </div>
                    {stats.topProject ? (
                      <>
                        <div style={{ fontWeight: 600, color: "#fff", marginBottom: 3 }}>
                          {stats.topProject.title}
                        </div>
                        <p className="admin-module-preview-text">
                          {stats.topProject.role} · {stats.topProject.desc}
                        </p>
                      </>
                    ) : (
                      <p className="admin-module-preview-text">No showcase projects created.</p>
                    )}
                  </div>
                </div>

                <div className="admin-module-actions">
                  <Link href="/admin/projects" className="admin-btn-primary" style={{ flex: 1, textDecoration: "none" }}>
                    <span>Manage Projects</span>
                    <span aria-hidden="true">→</span>
                  </Link>
                  <Link
                    href="/admin/projects"
                    className="admin-btn-secondary"
                    title="Add a new project"
                    style={{ padding: "0 14px", textDecoration: "none" }}
                  >
                    <IconPlus size={15} />
                  </Link>
                </div>
              </div>

              {/* Module 3: Security & Endpoints */}
              <div className="admin-module-card">
                <div>
                  <div className="admin-module-head">
                    <div className="admin-module-icon">
                      <IconServer size={22} />
                    </div>
                    <div className="admin-status-pill">
                      <span className="admin-status-dot" aria-hidden="true" />
                      <span>Protected</span>
                    </div>
                  </div>
                  <h2 className="admin-module-title">API & Privacy Control</h2>
                  <p className="admin-module-desc">
                    All admin sessions and database credentials are fully isolated on the server. Zero visitor tracking
                    or third-party analytics telemetry.
                  </p>

                  <div style={{ display: "flex", flexDirection: "column", gap: 7, marginBottom: 20 }}>
                    {[
                      { method: "GET", path: "/api/reviews" },
                      { method: "GET", path: "/api/projects" },
                      {
                        method: "POST",
                        path: "/api/auth/login",
                        badge: "RATE-LIMITED",
                        badgeStyle: {
                          background: "rgba(212,255,0,0.1)",
                          color: "#d4ff00",
                          borderColor: "rgba(212,255,0,0.3)",
                        },
                      },
                    ].map((endpoint) => (
                      <div className="admin-endpoint-row" key={endpoint.method + endpoint.path}>
                        <span className="admin-endpoint-method">{endpoint.method}</span>
                        <span className="admin-endpoint-path">{endpoint.path}</span>
                        <span className="admin-endpoint-badge" style={endpoint.badgeStyle}>
                          {endpoint.badge || "200 OK"}
                        </span>
                      </div>
                    ))}
                  </div>
                </div>

                <div className="admin-module-actions">
                  <a
                    href="https://moazzam35.github.io/portfolio/"
                    target="_blank"
                    rel="noreferrer"
                    className="admin-btn-secondary"
                    style={{ flex: 1, textDecoration: "none", justifyContent: "center" }}
                  >
                    <span>Live Portfolio</span>
                    <IconExternal size={13} />
                  </a>
                </div>
              </div>
            </section>

            {/* Dual Feed: Recent Reviews vs Project List */}
            <section className="admin-dual-feed" aria-label="Recent activity stream">
              {/* Feed 1: Recent Reviews */}
              <div className="admin-feed-card">
                <div className="admin-feed-head">
                  <h3 className="admin-feed-title">
                    <IconReviews size={18} style={{ color: "#d4ff00" }} />
                    <span>Recent Client Reviews</span>
                  </h3>
                  <Link href="/admin/reviews" className="admin-feed-link">
                    View all ({reviews.length}) →
                  </Link>
                </div>

                {reviews.length === 0 ? (
                  <p style={{ color: "var(--admin-text-muted)", fontSize: 13, margin: "20px 0" }}>
                    No reviews recorded yet. Submissions from your portfolio review form will appear here.
                  </p>
                ) : (
                  <div className="admin-feed-list">
                    {reviews.slice(0, 4).map((r) => (
                      <div key={r.id} className="admin-feed-item">
                        <div className="admin-feed-avatar">
                          {r.name ? r.name.charAt(0).toUpperCase() : "A"}
                        </div>
                        <div className="admin-feed-body">
                          <div className="admin-feed-item-top">
                            <span className="admin-feed-item-name">{r.name}</span>
                            <span className="admin-feed-item-date">
                              {formatDate(r.createdAt)}
                            </span>
                          </div>
                          <div className="admin-feed-item-sub">
                            <span style={{ color: "#fbbf24", marginRight: 6 }}>
                              {renderStars(r.rating)}
                            </span>
                            <span>
                              {r.role || "Client"}
                              {r.company ? ` · ${r.company}` : ""}
                            </span>
                          </div>
                          <p className="admin-feed-item-text">{r.message}</p>
                        </div>
                        <button
                          type="button"
                          onClick={() => setDeleteTarget(r)}
                          className="admin-btn-danger"
                          title="Delete review"
                          style={{
                            padding: "6px",
                            height: "auto",
                            borderRadius: "var(--admin-radius-sm)",
                            alignSelf: "flex-start",
                          }}
                        >
                          <IconTrash size={13} />
                        </button>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              {/* Feed 2: Live Showcase Projects */}
              <div className="admin-feed-card">
                <div className="admin-feed-head">
                  <h3 className="admin-feed-title">
                    <IconFolder size={18} style={{ color: "#60a5fa" }} />
                    <span>Showcase Projects Index</span>
                  </h3>
                  <Link href="/admin/projects" className="admin-feed-link">
                    Manage ({projects.length}) →
                  </Link>
                </div>

                {projects.length === 0 ? (
                  <p style={{ color: "var(--admin-text-muted)", fontSize: 13, margin: "20px 0" }}>
                    No projects saved yet. Click Manage to add your first portfolio project.
                  </p>
                ) : (
                  <div className="admin-feed-list">
                    {projects.slice(0, 4).map((p, idx) => (
                      <div key={p.id} className="admin-feed-item">
                        <div
                          className="admin-feed-avatar"
                          style={{
                            background: p.color ? `${p.color}22` : "rgba(96,165,250,0.15)",
                            borderColor: p.color || "rgba(96,165,250,0.3)",
                            color: p.color || "#60a5fa",
                            fontFamily: "var(--admin-font-mono)",
                          }}
                        >
                          {p.num || `0${idx + 1}`}
                        </div>
                        <div className="admin-feed-body">
                          <div className="admin-feed-item-top">
                            <span className="admin-feed-item-name">{p.title}</span>
                            <span className="admin-feed-item-date">{p.year}</span>
                          </div>
                          <div className="admin-feed-item-sub">
                            <span>{p.role}</span>
                          </div>
                          <p className="admin-feed-item-text">{p.desc}</p>
                          <div style={{ display: "flex", gap: 10, marginTop: 8 }}>
                            {p.demo && (
                              <a
                                href={p.demo}
                                target="_blank"
                                rel="noreferrer"
                                style={{
                                  fontSize: 11,
                                  color: "var(--admin-accent)",
                                  textDecoration: "none",
                                  display: "inline-flex",
                                  alignItems: "center",
                                  gap: 4,
                                }}
                              >
                                <IconExternal size={10} />
                                <span>Live Demo</span>
                              </a>
                            )}
                            {p.code && (
                              <a
                                href={p.code}
                                target="_blank"
                                rel="noreferrer"
                                style={{
                                  fontSize: 11,
                                  color: "var(--admin-text-secondary)",
                                  textDecoration: "none",
                                  display: "inline-flex",
                                  alignItems: "center",
                                  gap: 4,
                                }}
                              >
                                <IconCode size={10} />
                                <span>Repository</span>
                              </a>
                            )}
                          </div>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </section>
          </>
        )}
      </main>

      {/* Delete Review Confirmation Modal */}
      {deleteTarget && (
        <div
          className="admin-modal-backdrop"
          onClick={() => !deletingId && setDeleteTarget(null)}
          role="dialog"
          aria-modal="true"
        >
          <div className="admin-modal-dialog" onClick={(e) => e.stopPropagation()}>
            <div className="admin-modal-top">
              <div className="admin-modal-icon-danger">
                <IconTrash size={20} />
              </div>
              <button
                type="button"
                onClick={() => setDeleteTarget(null)}
                disabled={Boolean(deletingId)}
                className="admin-modal-close"
                aria-label="Close"
              >
                <IconClose size={16} />
              </button>
            </div>

            <h3 className="admin-modal-title">Delete Review</h3>
            <p className="admin-modal-desc">
              Are you sure you want to permanently delete this testimonial? It will be removed immediately from your live portfolio.
            </p>

            <div className="admin-modal-preview">
              <div style={{ fontWeight: 600, color: "#fff", marginBottom: 3 }}>
                {deleteTarget.name}{" "}
                <span style={{ color: "var(--admin-text-faint)", fontWeight: 400 }}>
                  ({deleteTarget.rating}★)
                </span>
              </div>
              <div style={{ fontSize: 12, color: "var(--admin-text-muted)", fontStyle: "italic" }}>
                “{deleteTarget.message}”
              </div>
            </div>

            <div className="admin-modal-actions">
              <button
                type="button"
                onClick={() => setDeleteTarget(null)}
                disabled={Boolean(deletingId)}
                className="admin-btn-secondary"
                style={{ flex: 1 }}
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleDeleteReview}
                disabled={Boolean(deletingId)}
                className="admin-btn-danger"
                style={{ flex: 1 }}
              >
                {deletingId ? (
                  <>
                    <IconSpinner size={14} />
                    <span>Deleting…</span>
                  </>
                ) : (
                  <span>Delete Permanently</span>
                )}
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
