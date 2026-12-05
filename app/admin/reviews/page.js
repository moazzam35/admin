"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import {
  IconStar,
  IconTrash,
  IconSearch,
  IconRefresh,
  IconExternal,
  IconAlert,
  IconCheck,
  IconReviews,
  IconClose,
  IconSpinner,
} from "../components/icons";

/** "Jan 5, 2026" — single source for the three date spots on this page. */
function formatDate(value) {
  return new Date(value).toLocaleDateString("en-US", {
    month: "short",
    day: "numeric",
    year: "numeric",
  });
}

export default function AdminReviewsPage() {
  const router = useRouter();
  const [reviews, setReviews] = useState([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  // Search & Filter state
  const [searchQuery, setSearchQuery] = useState("");
  const [ratingFilter, setRatingFilter] = useState("all");
  const [sortBy, setSortBy] = useState("newest");
  const [expandedIds, setExpandedIds] = useState(new Set());

  // Modal confirmation state
  const [confirmTarget, setConfirmTarget] = useState(null);
  const [deletingId, setDeletingId] = useState(null);
  const [verifyingId, setVerifyingId] = useState(null);

  // Load reviews from API
  const loadReviews = useCallback(async (isManualRefresh = false) => {
    if (isManualRefresh) setRefreshing(true);
    setError("");

    try {
      const res = await fetch("/api/admin/reviews", { cache: "no-store" });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || "Failed to load reviews.");
      setReviews(Array.isArray(data.reviews) ? data.reviews : []);
    } catch (err) {
      setError(
        err?.message || "Failed to load reviews. Please check your network connection."
      );
    } finally {
      setLoading(false);
      if (isManualRefresh) setRefreshing(false);
    }
  }, []);

  // Auth guard: check session token before displaying reviews
  useEffect(() => {
    let active = true;
    (async () => {
      try {
        const res = await fetch("/api/auth/session", { cache: "no-store" });
        const data = await res.json();
        if (!data.authenticated) {
          if (active) router.replace("/");
          return;
        }
        if (active) loadReviews();
      } catch {
        if (active) router.replace("/");
      }
    })();

    return () => {
      active = false;
    };
  }, [router, loadReviews]);

  // Delete review handler
  async function handleDeleteConfirm() {
    if (!confirmTarget) return;
    const targetId = confirmTarget.id;
    setDeletingId(targetId);
    setError("");

    try {
      const res = await fetch(`/api/admin/reviews/${targetId}`, { method: "DELETE" });
      const data = await res.json().catch(() => ({}));

      if (res.ok) {
        setConfirmTarget(null);
        setNotice(`Review by ${confirmTarget.name} has been deleted.`);
        await loadReviews();
        setTimeout(() => setNotice(""), 4500);
      } else if (res.status === 401) {
        router.replace("/");
      } else {
        setError(data.error || "Failed to delete review.");
        setConfirmTarget(null);
      }
    } catch {
      setError("Network error while attempting deletion.");
      setConfirmTarget(null);
    } finally {
      setDeletingId(null);
    }
  }

  // Verify / unverify a review (admin only)
  async function handleToggleVerified(review) {
    if (verifyingId) return;
    const nextVerified = !review.verified;
    setVerifyingId(review.id);
    setError("");

    try {
      const res = await fetch(`/api/admin/reviews/${review.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ verified: nextVerified }),
      });
      const data = await res.json().catch(() => ({}));

      if (res.ok) {
        setReviews((prev) =>
          prev.map((item) =>
            item.id === review.id ? { ...item, verified: nextVerified } : item
          )
        );
        setNotice(
          nextVerified
            ? `Review by ${review.name} is now verified.`
            : `Verification removed from ${review.name}'s review.`
        );
        setTimeout(() => setNotice(""), 4000);
      } else if (res.status === 401) {
        router.replace("/");
      } else {
        setError(data.error || "Failed to update review verification.");
      }
    } catch {
      setError("Network error while updating verification status.");
    } finally {
      setVerifyingId(null);
    }
  }

  // Toggle message expansion
  function toggleExpand(id) {
    setExpandedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }

  // Real statistics computed from existing reviews
  const stats = useMemo(() => {
    if (!reviews || reviews.length === 0) {
      return {
        total: 0,
        average: "—",
        fiveStarCount: 0,
        fiveStarPercent: "0%",
        latestDate: "—",
      };
    }

    const total = reviews.length;
    const sum = reviews.reduce((acc, r) => acc + (r.rating || 0), 0);
    const average = (sum / total).toFixed(1);
    const fiveStarCount = reviews.filter((r) => r.rating === 5).length;
    const fiveStarPercent = `${Math.round((fiveStarCount / total) * 100)}%`;

    const latestTimestamp = Math.max(
      ...reviews.map((r) => new Date(r.createdAt).getTime())
    );
    const latestDate = formatDate(latestTimestamp);

    return { total, average, fiveStarCount, fiveStarPercent, latestDate };
  }, [reviews]);

  // Reviews still waiting for admin verification
  const pendingCount = useMemo(
    () => reviews.filter((r) => !r.verified).length,
    [reviews]
  );

  // Client-side search & filtering
  const filteredReviews = useMemo(() => {
    let result = [...reviews];

    if (searchQuery.trim()) {
      const q = searchQuery.toLowerCase().trim();
      result = result.filter(
        (r) =>
          r.name?.toLowerCase().includes(q) ||
          r.email?.toLowerCase().includes(q) ||
          r.company?.toLowerCase().includes(q) ||
          r.role?.toLowerCase().includes(q) ||
          r.message?.toLowerCase().includes(q)
      );
    }

    if (ratingFilter !== "all") {
      const targetRating = Number(ratingFilter);
      result = result.filter((r) => r.rating === targetRating);
    }

    result.sort((a, b) => {
      if (sortBy === "newest") {
        return new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime();
      }
      if (sortBy === "oldest") {
        return new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime();
      }
      if (sortBy === "highest") {
        return (b.rating || 0) - (a.rating || 0);
      }
      if (sortBy === "lowest") {
        return (a.rating || 0) - (b.rating || 0);
      }
      return 0;
    });

    return result;
  }, [reviews, searchQuery, ratingFilter, sortBy]);

  const hasActiveFilters = searchQuery.trim() !== "" || ratingFilter !== "all" || sortBy !== "newest";

  function clearFilters() {
    setSearchQuery("");
    setRatingFilter("all");
    setSortBy("newest");
  }

  return (
    <>
      {/* Main Dashboard Container */}
      <main className="admin-main-wrap">
        {/* Header Row */}
        <header className="admin-header-row">
          <div>
            <h1 className="admin-page-title">
              Reviews
              {!loading && (
                <>
                  <span className="admin-count-tag">
                    {reviews.length} {reviews.length === 1 ? "review" : "reviews"}
                  </span>
                  {pendingCount > 0 && (
                    <span className="admin-pending-pill" style={{ marginLeft: 8 }}>
                      <span className="admin-status-dot" style={{ width: 5, height: 5 }} />
                      {pendingCount} pending
                    </span>
                  )}
                </>
              )}
            </h1>
            <p className="admin-page-desc">
              Manage client feedback and portfolio testimonials published directly to your live portfolio.
            </p>
          </div>

          <div className="admin-header-actions">
            <button
              type="button"
              onClick={() => loadReviews(true)}
              disabled={refreshing || loading}
              className="admin-btn-ghost"
              title="Refresh reviews list"
            >
              <IconRefresh size={14} className={refreshing ? "admin-spin" : ""} />
              <span>{refreshing ? "Refreshing…" : "Refresh"}</span>
            </button>
          </div>
        </header>

        {/* Global Error Banner */}
        {error && (
          <div className="admin-alert-error" role="alert" style={{ marginBottom: 24 }}>
            <IconAlert size={18} />
            <div style={{ flex: 1 }}>{error}</div>
            <button
              type="button"
              onClick={() => loadReviews(true)}
              className="admin-btn-ghost"
              style={{ padding: "4px 10px", fontSize: 12, height: "auto" }}
            >
              Retry
            </button>
          </div>
        )}

        {/* Statistics Cards */}
        <section className="admin-stats-grid" aria-label="Review metrics">
          {loading ? (
            <>
              <div className="admin-stat-card admin-skeleton" style={{ height: 110 }} />
              <div className="admin-stat-card admin-skeleton" style={{ height: 110 }} />
              <div className="admin-stat-card admin-skeleton" style={{ height: 110 }} />
              <div className="admin-stat-card admin-skeleton" style={{ height: 110 }} />
            </>
          ) : (
            <>
              <div className="admin-stat-card">
                <div className="admin-stat-top">
                  <span className="admin-stat-label">Total Reviews</span>
                  <span className="admin-stat-icon-wrap">
                    <IconReviews size={16} />
                  </span>
                </div>
                <div className="admin-stat-value">{stats.total}</div>
                <div className="admin-stat-subtext">
                  <span>Submitted through portfolio</span>
                </div>
              </div>

              <div className="admin-stat-card">
                <div className="admin-stat-top">
                  <span className="admin-stat-label">Average Rating</span>
                  <span className="admin-stat-icon-wrap" style={{ color: "#d4ff00" }}>
                    <IconStar size={16} filled={true} />
                  </span>
                </div>
                <div className="admin-stat-value">
                  {stats.average}
                  {stats.total > 0 && <span style={{ fontSize: 16, color: "#888" }}>/ 5.0</span>}
                </div>
                <div className="admin-stat-subtext">
                  <span className="admin-stat-subtext-accent">
                    {"★".repeat(Math.round(Number(stats.average) || 0))}
                  </span>
                  <span>overall client score</span>
                </div>
              </div>

              <div className="admin-stat-card">
                <div className="admin-stat-top">
                  <span className="admin-stat-label">5-Star Reviews</span>
                  <span className="admin-stat-icon-wrap">
                    <IconStar size={16} filled={false} />
                  </span>
                </div>
                <div className="admin-stat-value">{stats.fiveStarCount}</div>
                <div className="admin-stat-subtext">
                  <span className="admin-stat-subtext-accent">{stats.fiveStarPercent}</span>
                  <span>of all submissions</span>
                </div>
              </div>

              <div className="admin-stat-card">
                <div className="admin-stat-top">
                  <span className="admin-stat-label">Latest Review</span>
                  <span className="admin-stat-icon-wrap">
                    <IconStar size={16} filled={false} />
                  </span>
                </div>
                <div className="admin-stat-value" style={{ fontSize: 20 }}>
                  {stats.latestDate}
                </div>
                <div className="admin-stat-subtext">
                  <span>Most recent submission</span>
                </div>
              </div>
            </>
          )}
        </section>

        {/* Search, Filter, and Sort Toolbar */}
        {!loading && reviews.length > 0 && (
          <section className="admin-toolbar" aria-label="Review filters">
            <div className="admin-search-wrap">
              <span className="admin-search-icon">
                <IconSearch size={15} />
              </span>
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search by reviewer, company, email, or message…"
                className="admin-search-input"
              />
              {searchQuery && (
                <button
                  type="button"
                  onClick={() => setSearchQuery("")}
                  className="admin-search-clear"
                  aria-label="Clear search"
                >
                  <IconClose size={14} />
                </button>
              )}
            </div>

            <div className="admin-filter-group">
              <select
                value={ratingFilter}
                onChange={(e) => setRatingFilter(e.target.value)}
                className="admin-select"
                aria-label="Filter by rating"
              >
                <option value="all">All Ratings</option>
                <option value="5">5 Stars only</option>
                <option value="4">4 Stars</option>
                <option value="3">3 Stars</option>
                <option value="2">2 Stars</option>
                <option value="1">1 Star</option>
              </select>

              <select
                value={sortBy}
                onChange={(e) => setSortBy(e.target.value)}
                className="admin-select"
                aria-label="Sort reviews"
              >
                <option value="newest">Sort: Newest First</option>
                <option value="oldest">Sort: Oldest First</option>
                <option value="highest">Sort: Highest Rating</option>
                <option value="lowest">Sort: Lowest Rating</option>
              </select>

              {hasActiveFilters && (
                <button
                  type="button"
                  onClick={clearFilters}
                  className="admin-reset-pill"
                >
                  <IconClose size={12} />
                  <span>Reset filters</span>
                </button>
              )}
            </div>
          </section>
        )}

        {/* Content Section: Table / Cards / States */}
        {loading ? (
          <div className="admin-table-container">
            <div style={{ padding: 24 }}>
              <div className="admin-skeleton" style={{ height: 44, marginBottom: 12 }} />
              <div className="admin-skeleton" style={{ height: 52, marginBottom: 10 }} />
              <div className="admin-skeleton" style={{ height: 52, marginBottom: 10 }} />
              <div className="admin-skeleton" style={{ height: 52 }} />
            </div>
          </div>
        ) : reviews.length === 0 ? (
          <div className="admin-table-container">
            <div className="admin-empty-state">
              <div className="admin-empty-icon">
                <IconReviews size={28} />
              </div>
              <h2 className="admin-empty-title">No reviews yet</h2>
              <p className="admin-empty-desc">
                Public reviews submitted by clients and collaborators through your portfolio will automatically appear here.
              </p>
              <a
                href="https://moazzam35.github.io/portfolio/reviews"
                target="_blank"
                rel="noreferrer"
                className="admin-btn-ghost"
              >
                <span>View Portfolio Review Section</span>
                <IconExternal size={13} />
              </a>
            </div>
          </div>
        ) : filteredReviews.length === 0 ? (
          <div className="admin-table-container">
            <div className="admin-empty-state">
              <div className="admin-empty-icon">
                <IconSearch size={28} />
              </div>
              <h2 className="admin-empty-title">No matching reviews</h2>
              <p className="admin-empty-desc">
                No reviews match your current search query or rating filter. Try adjusting or clearing your filters.
              </p>
              <button type="button" onClick={clearFilters} className="admin-btn-ghost">
                Reset all filters
              </button>
            </div>
          </div>
        ) : (
          <>
            {/* Desktop Table View */}
            <div className="admin-table-container">
              <div className="admin-table-scroll">
                <table className="admin-table">
                  <thead className="admin-thead">
                    <tr>
                      <th className="admin-th" style={{ width: "24%" }}>
                        Reviewer
                      </th>
                      <th className="admin-th" style={{ width: "16%" }}>
                        Rating
                      </th>
                      <th className="admin-th" style={{ width: "32%" }}>
                        Review Message
                      </th>
                      <th className="admin-th" style={{ width: "14%" }}>
                        Submitted
                      </th>
                      <th className="admin-th" style={{ width: "14%", textAlign: "right" }}>
                        Action
                      </th>
                    </tr>
                  </thead>
                  <tbody className="admin-tbody">
                    {filteredReviews.map((r) => {
                      const isExpanded = expandedIds.has(r.id);
                      const isLong = r.message.length > 110;
                      const displayMsg = !isLong || isExpanded
                        ? r.message
                        : `${r.message.slice(0, 110)}…`;

                      const dateStr = formatDate(r.createdAt);

                      return (
                        <tr key={r.id}>
                          {/* Reviewer */}
                          <td className="admin-td">
                            <div className="admin-author-cell">
                              <div className="admin-author-avatar">
                                {(r.name || "A").slice(0, 1).toUpperCase()}
                              </div>
                              <div className="admin-author-info">
                                <span className="admin-author-name">{r.name}</span>
                                <span className="admin-author-meta">
                                  {r.role && r.company
                                    ? `${r.role} · ${r.company}`
                                    : r.role || r.company || "Collaborator"}
                                  {r.email && (
                                    <span className="admin-author-email"> — {r.email}</span>
                                  )}
                                </span>
                              </div>
                            </div>
                          </td>

                          {/* Rating */}
                          <td className="admin-td">
                            <div className="admin-stars-row">
                              {[1, 2, 3, 4, 5].map((star) => (
                                <IconStar
                                  key={star}
                                  size={14}
                                  filled={star <= r.rating}
                                  style={{
                                    color: star <= r.rating ? "#d4ff00" : "#2a2a32",
                                  }}
                                />
                              ))}
                              <span className="admin-rating-badge">{r.rating}.0</span>
                            </div>
                          </td>

                          {/* Message */}
                          <td className="admin-td">
                            <div className="admin-msg-cell">
                              <span>&ldquo;{displayMsg}&rdquo;</span>
                              {isLong && (
                                <button
                                  type="button"
                                  onClick={() => toggleExpand(r.id)}
                                  className="admin-msg-expand-btn"
                                >
                                  {isExpanded ? "Show less" : "Read full"}
                                </button>
                              )}
                            </div>
                          </td>

                          {/* Date & Status */}
                          <td className="admin-td">
                            <div className="admin-date-cell">{dateStr}</div>
                            <div style={{ marginTop: 4 }}>
                              <span
                                className={r.verified ? "admin-live-pill" : "admin-pending-pill"}
                                title={
                                  r.verified
                                    ? "Verified by admin"
                                    : "Waiting for admin verification"
                                }
                              >
                                <span className="admin-status-dot" style={{ width: 5, height: 5 }} />
                                {r.verified ? "Verified" : "Pending"}
                              </span>
                            </div>
                          </td>

                          {/* Actions */}
                          <td className="admin-td" style={{ textAlign: "right" }}>
                            <div style={{ display: "inline-flex", gap: 6, alignItems: "center" }}>
                              <button
                                type="button"
                                onClick={() => handleToggleVerified(r)}
                                disabled={verifyingId === r.id}
                                className="admin-btn-verify"
                                title={
                                  r.verified
                                    ? "Remove verification (back to pending)"
                                    : "Verify this review"
                                }
                              >
                                {verifyingId === r.id ? (
                                  <IconSpinner size={13} />
                                ) : (
                                  <IconCheck size={13} />
                                )}
                                <span>{r.verified ? "Unverify" : "Verify"}</span>
                              </button>

                              <button
                                type="button"
                                onClick={() => setConfirmTarget(r)}
                                className="admin-btn-delete"
                                title="Delete this review permanently"
                              >
                                <IconTrash size={14} />
                                <span>Delete</span>
                              </button>
                            </div>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </div>

            {/* Mobile Stacked Cards View */}
            <div className="admin-mobile-cards">
              {filteredReviews.map((r) => {
                const isExpanded = expandedIds.has(r.id);
                const isLong = r.message.length > 120;
                const displayMsg = !isLong || isExpanded
                  ? r.message
                  : `${r.message.slice(0, 120)}…`;

                const dateStr = formatDate(r.createdAt);

                return (
                  <article key={r.id} className="admin-review-card">
                    <div className="admin-rc-header">
                      <div className="admin-author-cell">
                        <div className="admin-author-avatar">
                          {(r.name || "A").slice(0, 1).toUpperCase()}
                        </div>
                        <div className="admin-author-info">
                          <span className="admin-author-name">{r.name}</span>
                          <span className="admin-author-meta">
                            {r.role && r.company
                              ? `${r.role} at ${r.company}`
                              : r.role || r.company || "Collaborator"}
                            {r.email && <span className="admin-author-email"> — {r.email}</span>}
                          </span>
                        </div>
                      </div>
                      <span
                        className={r.verified ? "admin-live-pill" : "admin-pending-pill"}
                        title={
                          r.verified
                            ? "Verified by admin"
                            : "Waiting for admin verification"
                        }
                      >
                        <span className="admin-status-dot" style={{ width: 5, height: 5 }} />
                        {r.verified ? "Verified" : "Pending"}
                      </span>
                    </div>

                    <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between" }}>
                      <div className="admin-stars-row">
                        {[1, 2, 3, 4, 5].map((star) => (
                          <IconStar
                            key={star}
                            size={14}
                            filled={star <= r.rating}
                            style={{
                              color: star <= r.rating ? "#d4ff00" : "#2a2a32",
                            }}
                          />
                        ))}
                        <span className="admin-rating-badge">{r.rating}.0</span>
                      </div>
                      <span className="admin-date-cell">{dateStr}</span>
                    </div>

                    <div className="admin-rc-msg">
                      <span>&ldquo;{displayMsg}&rdquo;</span>
                      {isLong && (
                        <button
                          type="button"
                          onClick={() => toggleExpand(r.id)}
                          className="admin-msg-expand-btn"
                        >
                          {isExpanded ? "Show less" : "Read full"}
                        </button>
                      )}
                    </div>

                    <div className="admin-rc-footer">
                      <span style={{ fontSize: 12, color: "#71717a" }}>
                        ID #{r.id}
                      </span>
                      <div style={{ display: "inline-flex", gap: 6, alignItems: "center" }}>
                        <button
                          type="button"
                          onClick={() => handleToggleVerified(r)}
                          disabled={verifyingId === r.id}
                          className="admin-btn-verify"
                          title={
                            r.verified
                              ? "Remove verification (back to pending)"
                              : "Verify this review"
                          }
                        >
                          {verifyingId === r.id ? (
                            <IconSpinner size={13} />
                          ) : (
                            <IconCheck size={13} />
                          )}
                          <span>{r.verified ? "Unverify" : "Verify"}</span>
                        </button>

                        <button
                          type="button"
                          onClick={() => setConfirmTarget(r)}
                          className="admin-btn-delete"
                        >
                          <IconTrash size={14} />
                          <span>Delete Review</span>
                        </button>
                      </div>
                    </div>
                  </article>
                );
              })}
            </div>
          </>
        )}
      </main>

      {/* Delete Confirmation Modal */}
      {confirmTarget && (
        <div
          className="admin-modal-backdrop"
          role="dialog"
          aria-modal="true"
          aria-labelledby="delete-dialog-title"
          onClick={(e) => {
            if (e.target === e.currentTarget && !deletingId) {
              setConfirmTarget(null);
            }
          }}
        >
          <div className="admin-modal-dialog">
            <div className="admin-modal-top">
              <div className="admin-modal-icon-danger">
                <IconTrash size={20} />
              </div>
              <div>
                <h3 id="delete-dialog-title" className="admin-modal-title">
                  Delete Review
                </h3>
                <p className="admin-modal-desc">
                  Are you sure you want to permanently delete the review by{" "}
                  <strong style={{ color: "#fff" }}>{confirmTarget.name}</strong>? This action cannot be undone.
                </p>
              </div>
            </div>

            <div className="admin-modal-preview">
              &ldquo;{confirmTarget.message}&rdquo;
            </div>

            <div className="admin-modal-actions">
              <button
                type="button"
                onClick={() => setConfirmTarget(null)}
                disabled={Boolean(deletingId)}
                className="admin-btn-ghost"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleDeleteConfirm}
                disabled={Boolean(deletingId)}
                className="admin-btn-danger-solid"
              >
                {deletingId ? (
                  <>
                    <IconSpinner size={14} />
                    <span>Deleting…</span>
                  </>
                ) : (
                  <>
                    <IconTrash size={14} />
                    <span>Delete Review</span>
                  </>
                )}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Temporary Floating Toast Feedback */}
      {notice && (
        <div className="admin-toast-notice" role="status">
          <IconCheck size={16} />
          <span>{notice}</span>
        </div>
      )}
    </>
  );
}
