"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import {
  IconLogo,
  IconDashboard,
  IconReviews,
  IconFolder,
  IconExternal,
  IconLogout,
} from "./icons";

export default function AdminNav() {
  const pathname = usePathname();
  const router = useRouter();

  // Do not render navbar on login screen
  if (pathname === "/admin/login") {
    return null;
  }

  async function handleLogout() {
    try {
      await fetch("/api/auth/logout", { method: "POST" });
    } finally {
      router.replace("/");
    }
  }

  const isOverview = pathname === "/admin";
  const isReviews = pathname?.startsWith("/admin/reviews");
  const isProjects = pathname?.startsWith("/admin/projects");

  return (
    <nav className="admin-navbar">
      <div className="admin-navbar-inner">
        <div className="admin-nav-left">
          <Link href="/admin" className="admin-brand-link">
            <IconLogo size={28} />
            <span className="admin-brand-title">
              Moazzam
              <span className="admin-brand-sep">/</span>
              <span className="admin-brand-section">Admin Console</span>
            </span>
          </Link>

          <div className="admin-nav-tabs">
            <Link
              href="/admin"
              className={`admin-nav-tab ${isOverview ? "admin-nav-tab--active" : ""}`}
            >
              <IconDashboard size={14} />
              <span>Overview</span>
            </Link>
            <Link
              href="/admin/reviews"
              className={`admin-nav-tab ${isReviews ? "admin-nav-tab--active" : ""}`}
            >
              <IconReviews size={14} />
              <span>Reviews</span>
            </Link>
            <Link
              href="/admin/projects"
              className={`admin-nav-tab ${isProjects ? "admin-nav-tab--active" : ""}`}
            >
              <IconFolder size={14} />
              <span>Projects</span>
            </Link>
          </div>
        </div>

        <div className="admin-nav-right">
          <a
            href="https://moazzam35.github.io/portfolio/"
            target="_blank"
            rel="noreferrer"
            className="admin-btn-ghost"
            title="Open public portfolio"
          >
            <span>View Portfolio</span>
            <IconExternal size={13} />
          </a>

          <div className="admin-user-pill">
            <span className="admin-user-avatar">M</span>
            <span>Moazzam</span>
          </div>

          <button
            type="button"
            onClick={handleLogout}
            className="admin-btn-ghost"
            title="Sign out of admin"
          >
            <IconLogout size={14} />
            <span>Log out</span>
          </button>
        </div>
      </div>
    </nav>
  );
}
