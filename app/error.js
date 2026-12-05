"use client";

import { useEffect } from "react";
import Link from "next/link";
import { IconAlert, IconRefresh } from "./admin/components/icons";

export default function RootError({ error, reset }) {
  useEffect(() => {
    console.error("Root application error caught:", error);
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
            maxWidth: 440,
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
              width: 52,
              height: 52,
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
            <IconAlert size={26} />
          </div>

          <h2
            style={{
              fontSize: 18,
              fontWeight: 700,
              color: "var(--admin-text-primary)",
              marginBottom: 8,
            }}
          >
            System Recovery
          </h2>

          <p
            style={{
              fontSize: 13,
              color: "var(--admin-text-secondary)",
              lineHeight: 1.6,
              marginBottom: 24,
            }}
          >
            A temporary initialization error occurred. Please refresh the portal.
          </p>

          <div style={{ display: "flex", gap: 10 }}>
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
              <span>Reload Home</span>
            </Link>
          </div>
        </div>
      </main>
    </div>
  );
}
