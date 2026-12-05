"use client";

import { useEffect } from "react";
import Link from "next/link";
import { IconAlert, IconRefresh, IconArrowLeft } from "./components/icons";

export default function AdminError({ error, reset }) {
  useEffect(() => {
    console.error("Admin route error boundary caught:", error);
  }, [error]);

  return (
    <div className="admin-shell">
      <main
        style={{
          minHeight: "100vh",
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          padding: "24px 16px",
        }}
      >
        <div
          style={{
            maxWidth: 480,
            width: "100%",
            backgroundColor: "var(--admin-bg-surface)",
            border: "1px solid var(--admin-border-default)",
            borderRadius: "var(--admin-radius-lg)",
            padding: 32,
            textAlign: "center",
            boxShadow: "var(--admin-shadow-elevated)",
          }}
        >
          <div
            style={{
              width: 56,
              height: 56,
              borderRadius: "50%",
              backgroundColor: "rgba(239, 68, 68, 0.12)",
              border: "1px solid rgba(239, 68, 68, 0.3)",
              color: "#ef4444",
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
              margin: "0 auto 20px",
            }}
          >
            <IconAlert size={28} />
          </div>

          <h2
            style={{
              fontSize: 20,
              fontWeight: 700,
              color: "var(--admin-text-primary)",
              marginBottom: 8,
              letterSpacing: "-0.3px",
            }}
          >
            Console Temporarily Unavailable
          </h2>

          <p
            style={{
              fontSize: 13,
              color: "var(--admin-text-secondary)",
              lineHeight: 1.6,
              marginBottom: 24,
            }}
          >
            {error?.message ||
              "An unexpected error occurred while loading this administrative view. Your session and backend data remain safe."}
          </p>

          <div style={{ display: "flex", gap: 10, justifyContent: "center" }}>
            <button
              type="button"
              onClick={() => reset()}
              className="admin-btn-primary"
              style={{ flex: 1, justifyContent: "center" }}
            >
              <IconRefresh size={14} />
              <span>Retry</span>
            </button>
            <Link
              href="/"
              className="admin-btn-secondary"
              style={{ flex: 1, justifyContent: "center", textDecoration: "none" }}
            >
              <IconArrowLeft size={14} />
              <span>Login Portal</span>
            </Link>
          </div>
        </div>
      </main>
    </div>
  );
}
