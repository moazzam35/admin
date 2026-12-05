"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import {
  IconPlus,
  IconEdit,
  IconTrash,
  IconFolder,
  IconArrowUp,
  IconArrowDown,
  IconSearch,
  IconRefresh,
  IconAlert,
  IconCheck,
  IconClose,
  IconSpinner,
  IconCode,
  IconLink,
} from "../components/icons";

const EMPTY_FORM = {
  title: "",
  year: new Date().getFullYear().toString(),
  role: "",
  desc: "",
  tags: [],
  demo: "",
  code: "",
  num: "01",
  color: "#d4ff00",
  image: "",
  published: true,
  position: "",
};

const HEX_COLOR_RE = /^#([0-9a-f]{3}|[0-9a-f]{6})$/i;

/** Thumbnail with a colored-initials fallback when no image URL is set. */
function ProjectThumb({ project, size = 40 }) {
  const [broken, setBroken] = useState(false);
  const title = project?.title?.trim() || "Project";
  const initials = title
    .split(/\s+/)
    .slice(0, 2)
    .map((word) => word.charAt(0))
    .join("")
    .toUpperCase();
  const color = HEX_COLOR_RE.test(project?.color || "") ? project.color : "#d4ff00";

  if (project?.image && !broken) {
    return (
      <img
        src={project.image}
        alt=""
        width={size}
        height={size}
        loading="lazy"
        className="admin-project-thumb"
        onError={() => setBroken(true)}
      />
    );
  }

  return (
    <span
      className="admin-project-thumb admin-project-thumb--fallback"
      style={{ width: size, height: size, color, borderColor: `${color}55`, background: `${color}1a` }}
      aria-hidden="true"
    >
      {initials || "P"}
    </span>
  );
}

export default function AdminProjectsPage() {
  const router = useRouter();
  const [projects, setProjects] = useState([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [saving, setSaving] = useState(false);
  const [reordering, setReordering] = useState(false);
  const [deletingId, setDeletingId] = useState(null);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  // Search & Filter state
  const [searchQuery, setSearchQuery] = useState("");

  // Modal form state (null = closed, "new" = create, object = edit)
  const [formModal, setFormModal] = useState(null);
  const [formData, setFormData] = useState(EMPTY_FORM);
  const [tagInput, setTagInput] = useState("");
  const [formErrors, setFormErrors] = useState({});

  // Delete modal state
  const [deleteTarget, setDeleteTarget] = useState(null);

  // Load projects from API
  const loadProjects = useCallback(async (isManual = false) => {
    if (isManual) setRefreshing(true);
    setError("");

    try {
      const res = await fetch("/api/admin/projects", { cache: "no-store" });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || "Failed to load projects.");
      setProjects(Array.isArray(data.projects) ? data.projects : []);
    } catch (err) {
      setError(
        err?.message || "Failed to load projects. Please check your network connection."
      );
    } finally {
      setLoading(false);
      if (isManual) setRefreshing(false);
    }
  }, []);

  // Auth guard: check session token before displaying projects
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
        if (active) loadProjects();
      } catch {
        if (active) router.replace("/");
      }
    })();

    return () => {
      active = false;
    };
  }, [router, loadProjects]);

  // Open Create Modal
  function handleOpenCreate() {
    setFormData({
      ...EMPTY_FORM,
      num: String(projects.length + 1).padStart(2, "0"),
      position: String(projects.length + 1),
    });
    setTagInput("");
    setFormErrors({});
    setFormModal("new");
  }

  // Open Edit Modal
  function handleOpenEdit(project) {
    const index = projects.findIndex((p) => p.id === project.id);
    setFormData({
      title: project.title || "",
      year: project.year || "",
      role: project.role || "",
      desc: project.desc || "",
      tags: Array.isArray(project.tags) ? [...project.tags] : [],
      demo: project.demo || "",
      code: project.code || "",
      num: String(index >= 0 ? index + 1 : 1).padStart(2, "0"),
      color: project.color || "#d4ff00",
      image: project.image || "",
      published: project.published !== false,
      position: String(index >= 0 ? index + 1 : 1),
    });
    setTagInput("");
    setFormErrors({});
    setFormModal(project);
  }

  // Tag chip operations
  function handleAddTag() {
    const trimmed = tagInput.trim();
    if (!trimmed) return;
    if (formData.tags.includes(trimmed)) {
      setTagInput("");
      return;
    }
    setFormData((prev) => ({
      ...prev,
      tags: [...prev.tags, trimmed],
    }));
    setTagInput("");
  }

  function handleRemoveTag(tagToRemove) {
    setFormData((prev) => ({
      ...prev,
      tags: prev.tags.filter((t) => t !== tagToRemove),
    }));
  }

  function handleTagKeyDown(e) {
    if (e.key === "Enter" || e.key === ",") {
      e.preventDefault();
      handleAddTag();
    }
  }

  // Validate form
  function validateForm() {
    const errs = {};
    if (!formData.title.trim()) errs.title = "Project title is required.";
    if (!formData.year.trim()) errs.year = "Year is required.";
    if (!formData.role.trim()) errs.role = "Role/category is required.";
    if (!formData.desc.trim()) errs.desc = "Description is required.";

    const urlPattern = /^(https?:\/\/|\/|#)/i;
    if (formData.demo.trim() && !urlPattern.test(formData.demo.trim())) {
      errs.demo = "Must be a valid URL starting with http://, https://, or /";
    }
    if (formData.code.trim() && !urlPattern.test(formData.code.trim())) {
      errs.code = "Must be a valid URL starting with http:// or https://";
    }
    if (formData.image.trim() && !/^(https?:\/\/|\/)/i.test(formData.image.trim())) {
      errs.image = "Must be a valid URL starting with http://, https://, or /";
    }

    const maxPosition = formModal === "new" ? projects.length + 1 : projects.length;
    if (formData.position !== "") {
      const position = Number(formData.position);
      if (!Number.isInteger(position) || position < 1 || position > maxPosition) {
        errs.position = `Position must be a whole number between 1 and ${maxPosition}.`;
      }
    }

    setFormErrors(errs);
    return Object.keys(errs).length === 0;
  }

  // Save Project (Create or Edit)
  async function handleSaveProject(e) {
    e.preventDefault();
    if (!validateForm()) return;

    setSaving(true);
    setError("");

    const isEdit = formModal !== "new";
    const url = isEdit ? `/api/admin/projects/${formModal.id}` : "/api/admin/projects";
    const method = isEdit ? "PATCH" : "POST";

    const { position, ...fields } = formData;
    const payload = {
      ...fields,
      ...(position === "" ? {} : { position: Number(position) }),
    };

    try {
      const res = await fetch(url, {
        method,
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });

      const data = await res.json().catch(() => ({}));

      if (res.ok) {
        setFormModal(null);
        setNotice(
          isEdit
            ? `Project "${formData.title}" updated successfully.`
            : `Project "${formData.title}" added to portfolio.`
        );
        await loadProjects();
        setTimeout(() => setNotice(""), 4500);
      } else if (res.status === 401) {
        router.replace("/");
      } else {
        setFormErrors((prev) => ({
          ...prev,
          server: data.error || "Failed to save project.",
        }));
      }
    } catch {
      setFormErrors((prev) => ({
        ...prev,
        server: "Network error while saving project.",
      }));
    } finally {
      setSaving(false);
    }
  }

  // Delete Project
  async function handleDeleteConfirm() {
    if (!deleteTarget) return;
    const targetId = deleteTarget.id;
    setDeletingId(targetId);
    setError("");

    try {
      const res = await fetch(`/api/admin/projects/${targetId}`, { method: "DELETE" });
      const data = await res.json().catch(() => ({}));

      if (res.ok) {
        setDeleteTarget(null);
        setNotice(`Project "${deleteTarget.title}" deleted.`);
        await loadProjects();
        setTimeout(() => setNotice(""), 4500);
      } else if (res.status === 401) {
        router.replace("/");
      } else {
        setError(data.error || "Failed to delete project.");
        setDeleteTarget(null);
      }
    } catch {
      setError("Network error while attempting deletion.");
      setDeleteTarget(null);
    } finally {
      setDeletingId(null);
    }
  }

  // Reorder Projects (Move Up / Move Down)
  async function handleMove(index, direction) {
    if (reordering) return;
    const targetIndex = index + direction;
    if (targetIndex < 0 || targetIndex >= projects.length) return;

    const reordered = [...projects];
    const [moved] = reordered.splice(index, 1);
    reordered.splice(targetIndex, 0, moved);

    // Optimistically update UI
    setProjects(reordered);
    setReordering(true);

    try {
      const order = reordered.map((p) => p.id);
      const res = await fetch("/api/admin/projects/reorder", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ order }),
      });

      if (res.ok) {
        setNotice(`Order updated: "${moved.title}" moved to position #${targetIndex + 1}.`);
        setTimeout(() => setNotice(""), 3500);
      } else {
        setError("Failed to persist project order. Rolling back.");
        await loadProjects();
      }
    } catch {
      setError("Network error while saving order. Rolling back.");
      await loadProjects();
    } finally {
      setReordering(false);
    }
  }

  // Client-side search
  const filteredProjects = useMemo(() => {
    if (!searchQuery.trim()) return projects;
    const q = searchQuery.toLowerCase().trim();
    return projects.filter(
      (p) =>
        p.title?.toLowerCase().includes(q) ||
        p.role?.toLowerCase().includes(q) ||
        p.desc?.toLowerCase().includes(q) ||
        p.tags?.some((t) => t.toLowerCase().includes(q))
    );
  }, [projects, searchQuery]);

  // Authoritative 1-based position per project (independent of the search filter).
  const positionById = useMemo(
    () => new Map(projects.map((p, index) => [p.id, index + 1])),
    [projects]
  );

  // Metrics
  const metrics = useMemo(() => {
    const total = projects.length;
    const published = projects.filter((p) => p.published !== false).length;
    const liveDemos = projects.filter((p) => Boolean(p.demo)).length;
    const withCode = projects.filter((p) => Boolean(p.code)).length;
    const latestYear = projects.length
      ? Math.max(...projects.map((p) => parseInt(p.year, 10) || 0))
      : "—";
    return { total, published, liveDemos, withCode, latestYear };
  }, [projects]);

  return (
    <>
      {/* Main Dashboard Container */}
      <main className="admin-main-wrap">
        {/* Header Row */}
        <header className="admin-header-row">
          <div>
            <h1 className="admin-page-title">
              Projects
              {!loading && (
                <span className="admin-count-tag">
                  {projects.length} {projects.length === 1 ? "project" : "projects"}
                </span>
              )}
            </h1>
            <p className="admin-page-desc">
              Manage, reorder, and curate the projects rendered on your live portfolio.
            </p>
          </div>

          <div className="admin-header-actions">
            <button
              type="button"
              onClick={handleOpenCreate}
              className="admin-btn-primary"
              style={{ width: "auto", padding: "8px 16px" }}
            >
              <IconPlus size={15} />
              <span>Add Project</span>
            </button>

            <button
              type="button"
              onClick={() => loadProjects(true)}
              disabled={refreshing || loading}
              className="admin-btn-ghost"
              title="Refresh projects list"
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
              onClick={() => loadProjects(true)}
              className="admin-btn-ghost"
              style={{ padding: "4px 10px", fontSize: 12, height: "auto" }}
            >
              Retry
            </button>
          </div>
        )}

        {/* Statistics Cards */}
        <section className="admin-stats-grid" aria-label="Project metrics">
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
                  <span className="admin-stat-label">Total Projects</span>
                  <span className="admin-stat-icon-wrap">
                    <IconFolder size={16} />
                  </span>
                </div>
                <div className="admin-stat-value">{metrics.total}</div>
                <div className="admin-stat-subtext">
                  <span>{metrics.published} visible on portfolio</span>
                </div>
              </div>

              <div className="admin-stat-card">
                <div className="admin-stat-top">
                  <span className="admin-stat-label">Live Deployments</span>
                  <span className="admin-stat-icon-wrap" style={{ color: "#d4ff00" }}>
                    <IconLink size={16} />
                  </span>
                </div>
                <div className="admin-stat-value">{metrics.liveDemos}</div>
                <div className="admin-stat-subtext">
                  <span className="admin-stat-subtext-accent">
                    {metrics.total > 0
                      ? `${Math.round((metrics.liveDemos / metrics.total) * 100)}%`
                      : "0%"}
                  </span>
                  <span>have live demo links</span>
                </div>
              </div>

              <div className="admin-stat-card">
                <div className="admin-stat-top">
                  <span className="admin-stat-label">Open Source</span>
                  <span className="admin-stat-icon-wrap">
                    <IconCode size={16} />
                  </span>
                </div>
                <div className="admin-stat-value">{metrics.withCode}</div>
                <div className="admin-stat-subtext">
                  <span>with GitHub repositories</span>
                </div>
              </div>

              <div className="admin-stat-card">
                <div className="admin-stat-top">
                  <span className="admin-stat-label">Latest Year</span>
                  <span className="admin-stat-icon-wrap">
                    <IconFolder size={16} />
                  </span>
                </div>
                <div className="admin-stat-value">{metrics.latestYear}</div>
                <div className="admin-stat-subtext">
                  <span>Most recent shipped year</span>
                </div>
              </div>
            </>
          )}
        </section>

        {/* Search Toolbar */}
        {!loading && projects.length > 0 && (
          <section className="admin-toolbar" aria-label="Project search">
            <div className="admin-search-wrap">
              <span className="admin-search-icon">
                <IconSearch size={15} />
              </span>
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search projects by title, category, or technology…"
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

            {searchQuery && (
              <button
                type="button"
                onClick={() => setSearchQuery("")}
                className="admin-reset-pill"
              >
                <IconClose size={12} />
                <span>Reset search</span>
              </button>
            )}
          </section>
        )}

        {/* Content Section: Table / Cards */}
        {loading ? (
          <div className="admin-table-container">
            <div style={{ padding: 24 }}>
              <div className="admin-skeleton" style={{ height: 44, marginBottom: 12 }} />
              <div className="admin-skeleton" style={{ height: 52, marginBottom: 10 }} />
              <div className="admin-skeleton" style={{ height: 52, marginBottom: 10 }} />
              <div className="admin-skeleton" style={{ height: 52 }} />
            </div>
          </div>
        ) : projects.length === 0 ? (
          <div className="admin-table-container">
            <div className="admin-empty-state">
              <div className="admin-empty-icon">
                <IconFolder size={28} />
              </div>
              <h2 className="admin-empty-title">No projects found</h2>
              <p className="admin-empty-desc">
                Add your first project to have it dynamically featured on your public portfolio.
              </p>
              <button type="button" onClick={handleOpenCreate} className="admin-btn-primary" style={{ width: "auto" }}>
                <IconPlus size={15} />
                <span>Add Project</span>
              </button>
            </div>
          </div>
        ) : filteredProjects.length === 0 ? (
          <div className="admin-table-container">
            <div className="admin-empty-state">
              <div className="admin-empty-icon">
                <IconSearch size={28} />
              </div>
              <h2 className="admin-empty-title">No matching projects</h2>
              <p className="admin-empty-desc">
                No projects matched your search query. Try another term.
              </p>
              <button type="button" onClick={() => setSearchQuery("")} className="admin-btn-ghost">
                Reset search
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
                      <th className="admin-th" style={{ width: "10%" }}>
                        Order
                      </th>
                      <th className="admin-th" style={{ width: "24%" }}>
                        Project
                      </th>
                      <th className="admin-th" style={{ width: "18%" }}>
                        Category / Role
                      </th>
                      <th className="admin-th" style={{ width: "26%" }}>
                        Technologies
                      </th>
                      <th className="admin-th" style={{ width: "12%" }}>
                        Links
                      </th>
                      <th className="admin-th" style={{ width: "10%", textAlign: "right" }}>
                        Actions
                      </th>
                    </tr>
                  </thead>
                  <tbody className="admin-tbody">
                    {filteredProjects.map((p) => {
                      const position = positionById.get(p.id) ?? 1;
                      const isFirst = position === 1;
                      const isLast = position === projects.length;
                      const isSearching = searchQuery.trim() !== "";

                      return (
                        <tr key={p.id}>
                          {/* Order / Reorder */}
                          <td className="admin-td">
                            <div className="admin-reorder-cell">
                              <span className="admin-order-badge">#{position}</span>
                              {!isSearching && (
                                <div className="admin-reorder-btns">
                                  <button
                                    type="button"
                                    onClick={() => handleMove(position - 1, -1)}
                                    disabled={isFirst || reordering}
                                    className="admin-btn-icon-subtle"
                                    title="Move up (appear earlier in portfolio)"
                                  >
                                    <IconArrowUp size={12} />
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => handleMove(position - 1, 1)}
                                    disabled={isLast || reordering}
                                    className="admin-btn-icon-subtle"
                                    title="Move down (appear later in portfolio)"
                                  >
                                    <IconArrowDown size={12} />
                                  </button>
                                </div>
                              )}
                            </div>
                          </td>

                          {/* Project Name & Year */}
                          <td className="admin-td">
                            <div className="admin-project-title-row">
                              <ProjectThumb project={p} />
                              <div>
                                <span className="admin-author-name">{p.title}</span>
                                <div className="admin-author-meta">
                                  <span>{p.year}</span>
                                  <span> · No. {String(position).padStart(2, "0")}</span>
                                  <span
                                    className={`admin-status-badge ${
                                      p.published !== false
                                        ? "admin-status-badge--live"
                                        : "admin-status-badge--hidden"
                                    }`}
                                  >
                                    {p.published !== false ? "Published" : "Hidden"}
                                  </span>
                                </div>
                              </div>
                            </div>
                          </td>

                          {/* Role / Category */}
                          <td className="admin-td">
                            <span style={{ color: "var(--admin-text-secondary)", fontSize: 13 }}>
                              {p.role}
                            </span>
                          </td>

                          {/* Tags */}
                          <td className="admin-td">
                            <div className="admin-tags-wrap">
                              {(p.tags || []).slice(0, 4).map((tag) => (
                                <span key={tag} className="admin-tag-pill">
                                  {tag}
                                </span>
                              ))}
                              {(p.tags || []).length > 4 && (
                                <span className="admin-tag-pill" style={{ opacity: 0.6 }}>
                                  +{p.tags.length - 4}
                                </span>
                              )}
                            </div>
                          </td>

                          {/* Links */}
                          <td className="admin-td">
                            <div className="admin-link-badges">
                              {p.demo && (
                                <a
                                  href={p.demo}
                                  target="_blank"
                                  rel="noreferrer"
                                  className="admin-link-badge"
                                  title="Open live demo"
                                >
                                  <IconLink size={12} />
                                  <span>Live</span>
                                </a>
                              )}
                              {p.code && (
                                <a
                                  href={p.code}
                                  target="_blank"
                                  rel="noreferrer"
                                  className="admin-link-badge"
                                  title="View GitHub code"
                                >
                                  <IconCode size={12} />
                                  <span>Code</span>
                                </a>
                              )}
                            </div>
                          </td>

                          {/* Actions */}
                          <td className="admin-td" style={{ textAlign: "right" }}>
                            <div style={{ display: "inline-flex", gap: 6, alignItems: "center" }}>
                              <button
                                type="button"
                                onClick={() => handleOpenEdit(p)}
                                className="admin-btn-edit"
                                title="Edit project"
                              >
                                <IconEdit size={13} />
                                <span>Edit</span>
                              </button>
                              <button
                                type="button"
                                onClick={() => setDeleteTarget(p)}
                                className="admin-btn-delete"
                                title="Delete project"
                              >
                                <IconTrash size={13} />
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
              {filteredProjects.map((p) => {
                const position = positionById.get(p.id) ?? 1;
                const isFirst = position === 1;
                const isLast = position === projects.length;
                const isSearching = searchQuery.trim() !== "";

                return (
                  <article key={p.id} className="admin-review-card">
                    <div className="admin-rc-header">
                      <div className="admin-project-title-row">
                        <ProjectThumb project={p} />
                        <div>
                          <span className="admin-author-name">{p.title}</span>
                          <span className="admin-author-meta">
                            {p.year} · {p.role}
                          </span>
                          <span
                            className={`admin-status-badge ${
                              p.published !== false
                                ? "admin-status-badge--live"
                                : "admin-status-badge--hidden"
                            }`}
                          >
                            {p.published !== false ? "Published" : "Hidden"}
                          </span>
                        </div>
                      </div>

                      <div style={{ display: "flex", alignItems: "center", gap: 6 }}>
                        <span className="admin-order-badge">#{position}</span>
                        {!isSearching && (
                          <div className="admin-reorder-btns" style={{ flexDirection: "row" }}>
                            <button
                              type="button"
                              onClick={() => handleMove(position - 1, -1)}
                              disabled={isFirst || reordering}
                              className="admin-btn-icon-subtle"
                            >
                              <IconArrowUp size={12} />
                            </button>
                            <button
                              type="button"
                              onClick={() => handleMove(position - 1, 1)}
                              disabled={isLast || reordering}
                              className="admin-btn-icon-subtle"
                            >
                              <IconArrowDown size={12} />
                            </button>
                          </div>
                        )}
                      </div>
                    </div>

                    <p style={{ fontSize: 13, color: "var(--admin-text-secondary)", margin: 0, lineHeight: 1.55 }}>
                      {p.desc}
                    </p>

                    <div className="admin-tags-wrap">
                      {(p.tags || []).map((t) => (
                        <span key={t} className="admin-tag-pill">
                          {t}
                        </span>
                      ))}
                    </div>

                    <div className="admin-rc-footer">
                      <div className="admin-link-badges">
                        {p.demo && (
                          <a href={p.demo} target="_blank" rel="noreferrer" className="admin-link-badge">
                            <IconLink size={12} />
                            <span>Live Demo</span>
                          </a>
                        )}
                        {p.code && (
                          <a href={p.code} target="_blank" rel="noreferrer" className="admin-link-badge">
                            <IconCode size={12} />
                            <span>Code</span>
                          </a>
                        )}
                      </div>

                      <div style={{ display: "inline-flex", gap: 6 }}>
                        <button
                          type="button"
                          onClick={() => handleOpenEdit(p)}
                          className="admin-btn-edit"
                        >
                          <IconEdit size={13} />
                          <span>Edit</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => setDeleteTarget(p)}
                          className="admin-btn-delete"
                        >
                          <IconTrash size={13} />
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

      {/* Add / Edit Project Modal */}
      {formModal && (
        <div
          className="admin-modal-backdrop"
          role="dialog"
          aria-modal="true"
          aria-labelledby="project-modal-title"
          onClick={(e) => {
            if (e.target === e.currentTarget && !saving) {
              setFormModal(null);
            }
          }}
        >
          <div className="admin-modal-dialog admin-modal-dialog-large">
            <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", marginBottom: 20 }}>
              <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
                <span className="admin-stat-icon-wrap" style={{ color: "#d4ff00" }}>
                  <IconFolder size={18} />
                </span>
                <div>
                  <h3 id="project-modal-title" className="admin-modal-title">
                    {formModal === "new" ? "Add New Project" : `Edit Project: ${formData.title}`}
                  </h3>
                  <p style={{ margin: 0, fontSize: 13, color: "var(--admin-text-muted)" }}>
                    {formModal === "new"
                      ? "Create a new project to feature on your public portfolio."
                      : "Update project details, links, or technologies."}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setFormModal(null)}
                disabled={saving}
                className="admin-btn-icon-subtle"
                style={{ width: 30, height: 30 }}
              >
                <IconClose size={16} />
              </button>
            </div>

            <form onSubmit={handleSaveProject} noValidate>
              <div className="admin-form-grid-3" style={{ marginBottom: 14 }}>
                <div>
                  <label className="admin-label" htmlFor="proj-title">
                    Project Title *
                  </label>
                  <input
                    id="proj-title"
                    type="text"
                    required
                    placeholder="e.g. Resumate"
                    value={formData.title}
                    onChange={(e) => setFormData({ ...formData, title: e.target.value })}
                    className="admin-input"
                    style={{ paddingLeft: 14 }}
                  />
                  {formErrors.title && (
                    <span style={{ color: "var(--admin-danger)", fontSize: 12, marginTop: 4, display: "block" }}>
                      {formErrors.title}
                    </span>
                  )}
                </div>

                <div>
                  <label className="admin-label" htmlFor="proj-year">
                    Year *
                  </label>
                  <input
                    id="proj-year"
                    type="text"
                    required
                    placeholder="2026"
                    value={formData.year}
                    onChange={(e) => setFormData({ ...formData, year: e.target.value })}
                    className="admin-input"
                    style={{ paddingLeft: 14 }}
                  />
                  {formErrors.year && (
                    <span style={{ color: "var(--admin-danger)", fontSize: 12, marginTop: 4, display: "block" }}>
                      {formErrors.year}
                    </span>
                  )}
                </div>

                <div>
                  <label className="admin-label" htmlFor="proj-num">
                    Display No. (auto)
                  </label>
                  <input
                    id="proj-num"
                    type="text"
                    readOnly
                    placeholder="01"
                    value={formData.num}
                    className="admin-input"
                    style={{ paddingLeft: 14, opacity: 0.75 }}
                    title="Generated from the portfolio position"
                  />
                  <span className="admin-field-hint">Follows the position.</span>
                </div>
              </div>

              <div className="admin-form-grid-3" style={{ marginBottom: 14 }}>
                <div>
                  <label className="admin-label" htmlFor="proj-role">
                    Role / Category *
                  </label>
                  <input
                    id="proj-role"
                    type="text"
                    required
                    placeholder="e.g. Full Stack AI Project"
                    value={formData.role}
                    onChange={(e) => setFormData({ ...formData, role: e.target.value })}
                    className="admin-input"
                    style={{ paddingLeft: 14 }}
                  />
                  {formErrors.role && (
                    <span style={{ color: "var(--admin-danger)", fontSize: 12, marginTop: 4, display: "block" }}>
                      {formErrors.role}
                    </span>
                  )}
                </div>

                <div>
                  <label className="admin-label" htmlFor="proj-color">
                    Accent Color
                  </label>
                  <div className="admin-color-picker-row">
                    <input
                      id="proj-color"
                      type="color"
                      value={formData.color || "#d4ff00"}
                      onChange={(e) => setFormData({ ...formData, color: e.target.value })}
                      className="admin-color-swatch-input"
                    />
                    <input
                      type="text"
                      placeholder="#5B4B8A"
                      value={formData.color}
                      onChange={(e) => setFormData({ ...formData, color: e.target.value })}
                      className="admin-input"
                      style={{ paddingLeft: 14, flex: 1 }}
                    />
                  </div>
                </div>

                <div>
                  <label className="admin-label" htmlFor="proj-position">
                    Position in Portfolio
                  </label>
                  <input
                    id="proj-position"
                    type="number"
                    min={1}
                    max={formModal === "new" ? projects.length + 1 : projects.length}
                    value={formData.position}
                    onChange={(e) => setFormData({ ...formData, position: e.target.value })}
                    placeholder={String(projects.length + 1)}
                    className="admin-input"
                    style={{ paddingLeft: 14 }}
                  />
                  <span className="admin-field-hint">
                    {formModal === "new"
                      ? `1–${projects.length + 1}. Later projects shift down. Empty = end.`
                      : `1–${projects.length}. Moving shifts the others.`}
                  </span>
                  {formErrors.position && (
                    <span className="admin-field-error">{formErrors.position}</span>
                  )}
                </div>
              </div>

              <div className="admin-form-group">
                <label className="admin-label" htmlFor="proj-desc">
                  Project Description *
                </label>
                <textarea
                  id="proj-desc"
                  required
                  rows={3}
                  placeholder="Detailed description of what you built, architecture, and features..."
                  value={formData.desc}
                  onChange={(e) => setFormData({ ...formData, desc: e.target.value })}
                  className="admin-textarea"
                />
                {formErrors.desc && (
                  <span style={{ color: "var(--admin-danger)", fontSize: 12, marginTop: 4, display: "block" }}>
                    {formErrors.desc}
                  </span>
                )}
              </div>

              {/* Technologies / Tags */}
              <div className="admin-form-group">
                <label className="admin-label">
                  Technology & Feature Tags ({formData.tags.length})
                </label>
                <div className="admin-tag-input-container">
                  {formData.tags.map((tag) => (
                    <span key={tag} className="admin-tag-chip">
                      <span>{tag}</span>
                      <button
                        type="button"
                        onClick={() => handleRemoveTag(tag)}
                        className="admin-tag-chip-remove"
                        aria-label={`Remove tag ${tag}`}
                      >
                        <IconClose size={12} />
                      </button>
                    </span>
                  ))}
                  <input
                    type="text"
                    value={tagInput}
                    onChange={(e) => setTagInput(e.target.value)}
                    onKeyDown={handleTagKeyDown}
                    placeholder="Type tag & press Enter (e.g. Next.js, AI, Tailwind)..."
                    className="admin-tag-bare-input"
                  />
                  {tagInput.trim() && (
                    <button
                      type="button"
                      onClick={handleAddTag}
                      className="admin-btn-ghost"
                      style={{ padding: "3px 8px", fontSize: 11 }}
                    >
                      Add
                    </button>
                  )}
                </div>
              </div>

              {/* Thumbnail */}
              <div className="admin-form-group">
                <label className="admin-label" htmlFor="proj-image">
                  Project Thumbnail URL (Optional)
                </label>
                <div className="admin-image-row">
                  <div style={{ flex: 1 }}>
                    <input
                      id="proj-image"
                      type="url"
                      placeholder="https://.../project-thumb.png"
                      value={formData.image}
                      onChange={(e) => setFormData({ ...formData, image: e.target.value })}
                      className="admin-input"
                      style={{ paddingLeft: 14 }}
                    />
                    {formErrors.image && (
                      <span className="admin-field-error">{formErrors.image}</span>
                    )}
                  </div>
                  <ProjectThumb project={formData} size={56} />
                </div>
              </div>

              {/* Visibility */}
              <label className="admin-checkbox-row" htmlFor="proj-published">
                <input
                  id="proj-published"
                  type="checkbox"
                  className="admin-checkbox"
                  checked={formData.published}
                  onChange={(e) =>
                    setFormData({ ...formData, published: e.target.checked })
                  }
                />
                <span>
                  <strong>Visible on public portfolio</strong>
                  <span className="admin-checkbox-hint">
                    Leave unchecked to keep this project in the admin panel but hide it from the live site.
                  </span>
                </span>
              </label>

              {/* Links */}
              <div className="admin-form-grid-2" style={{ marginBottom: 14 }}>
                <div>
                  <label className="admin-label" htmlFor="proj-demo">
                    Live Demo URL (Optional)
                  </label>
                  <div className="admin-input-wrap">
                    <span className="admin-input-icon">
                      <IconLink size={15} />
                    </span>
                    <input
                      id="proj-demo"
                      type="url"
                      placeholder="https://myproject.vercel.app"
                      value={formData.demo}
                      onChange={(e) => setFormData({ ...formData, demo: e.target.value })}
                      className="admin-input"
                    />
                  </div>
                  {formErrors.demo && (
                    <span style={{ color: "var(--admin-danger)", fontSize: 12, marginTop: 4, display: "block" }}>
                      {formErrors.demo}
                    </span>
                  )}
                </div>

                <div>
                  <label className="admin-label" htmlFor="proj-code">
                    GitHub Code Repository (Optional)
                  </label>
                  <div className="admin-input-wrap">
                    <span className="admin-input-icon">
                      <IconCode size={15} />
                    </span>
                    <input
                      id="proj-code"
                      type="url"
                      placeholder="https://github.com/moazzam35/myproject"
                      value={formData.code}
                      onChange={(e) => setFormData({ ...formData, code: e.target.value })}
                      className="admin-input"
                    />
                  </div>
                  {formErrors.code && (
                    <span style={{ color: "var(--admin-danger)", fontSize: 12, marginTop: 4, display: "block" }}>
                      {formErrors.code}
                    </span>
                  )}
                </div>
              </div>

              {/* Live Preview Card */}
              <div className="admin-project-preview-card">
                <div className="admin-preview-header">
                  <span>Card Preview in Portfolio</span>
                </div>
                <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", marginBottom: 8 }}>
                  <span style={{ fontFamily: "var(--admin-font-mono)", fontSize: 13, color: formData.color || "#d4ff00" }}>
                    {formData.num || "01"}
                  </span>
                  <span style={{ fontSize: 11, background: "rgba(255,255,255,0.06)", padding: "2px 8px", borderRadius: 4, color: "#ccc" }}>
                    {formData.role || "Project Role"}
                  </span>
                </div>
                <h4 style={{ fontSize: 18, margin: "0 0 4px", color: "#fff", fontWeight: 700 }}>
                  {formData.title || "Project Title"}
                </h4>
                <div style={{ fontSize: 12, color: "var(--admin-text-muted)", marginBottom: 8 }}>
                  {formData.year || "2026"}
                </div>
                <p style={{ fontSize: 13, color: "var(--admin-text-secondary)", margin: "0 0 10px", lineHeight: 1.5 }}>
                  {formData.desc || "Description preview will appear here..."}
                </p>
                <div className="admin-tags-wrap">
                  {(formData.tags.length ? formData.tags : ["Tag 1", "Tag 2"]).map((t) => (
                    <span key={t} className="admin-tag-pill">
                      {t}
                    </span>
                  ))}
                </div>
              </div>

              {formErrors.server && (
                <div className="admin-alert-error" role="alert" style={{ marginBottom: 16 }}>
                  <IconAlert size={16} />
                  <span style={{ flex: 1 }}>{formErrors.server}</span>
                </div>
              )}

              {/* Modal Actions */}
              <div className="admin-modal-actions">
                <button
                  type="button"
                  onClick={() => setFormModal(null)}
                  disabled={saving}
                  className="admin-btn-ghost"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="admin-btn-primary"
                  style={{ width: "auto" }}
                >
                  {saving ? (
                    <>
                      <IconSpinner size={14} />
                      <span>Saving…</span>
                    </>
                  ) : (
                    <span>{formModal === "new" ? "Create Project" : "Save Changes"}</span>
                  )}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Delete Confirmation Modal */}
      {deleteTarget && (
        <div
          className="admin-modal-backdrop"
          role="dialog"
          aria-modal="true"
          aria-labelledby="delete-project-title"
          onClick={(e) => {
            if (e.target === e.currentTarget && !deletingId) {
              setDeleteTarget(null);
            }
          }}
        >
          <div className="admin-modal-dialog">
            <div className="admin-modal-top">
              <div className="admin-modal-icon-danger">
                <IconTrash size={20} />
              </div>
              <div>
                <h3 id="delete-project-title" className="admin-modal-title">
                  Delete Project
                </h3>
                <p className="admin-modal-desc">
                  Are you sure you want to permanently delete{" "}
                  <strong style={{ color: "#fff" }}>{deleteTarget.title}</strong>? This action will remove it from your live public portfolio immediately.
                </p>
              </div>
            </div>

            <div className="admin-modal-preview">
              &ldquo;{deleteTarget.desc}&rdquo;
            </div>

            <div className="admin-modal-actions">
              <button
                type="button"
                onClick={() => setDeleteTarget(null)}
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
                    <span>Delete Project</span>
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
