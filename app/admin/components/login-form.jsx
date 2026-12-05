"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import {
  IconLogo,
  IconLock,
  IconMail,
  IconEye,
  IconEyeOff,
  IconAlert,
  IconShield,
  IconSpinner,
  IconArrowLeft,
} from "./icons";

export default function LoginForm() {
  const router = useRouter();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  // If already authenticated, forward silently to /admin
  useEffect(() => {
    let active = true;
    fetch("/api/auth/session", { cache: "no-store" })
      .then((res) => res.json())
      .then((data) => {
        if (active && data && data.authenticated) {
          router.replace("/admin");
        }
      })
      .catch(() => {});

    return () => {
      active = false;
    };
  }, [router]);

  async function handleSubmit(e) {
    e.preventDefault();
    if (!email.trim() || !password) return;
    setError("");
    setBusy(true);

    try {
      const res = await fetch("/api/auth/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email: email.trim(), password }),
      });
      const data = await res.json().catch(() => ({}));

      if (res.ok) {
        router.replace("/admin");
      } else {
        setError(data.error || "Invalid administrator email or password.");
        setBusy(false);
      }
    } catch {
      setError("Network error. Please check your connection and try again.");
      setBusy(false);
    }
  }

  return (
    <main className="admin-login-viewport">
      <a
        href="https://moazzam35.github.io/portfolio/"
        target="_blank"
        rel="noreferrer"
        className="admin-login-top-link"
        title="Return to public portfolio website"
      >
        <IconArrowLeft size={14} />
        <span>Back to Portfolio</span>
      </a>

      <div className="admin-login-card">
        <div className="admin-login-header">
          <div className="admin-login-brand-row">
            <IconLogo size={34} />
            <div className="admin-badge">
              <span className="admin-badge-dot" aria-hidden="true" />
              <span>Admin Terminal</span>
            </div>
          </div>
          <h1 className="admin-login-title">
            Welcome <span>MOAZZAM</span>
          </h1>
          <p className="admin-login-subtitle">
            Restricted administrative gateway. Sign in with your credentials to access the portfolio
            management console.
          </p>
        </div>

        {error && (
          <div className="admin-alert-error" role="alert">
            <IconAlert size={18} />
            <span>{error}</span>
          </div>
        )}

        <form onSubmit={handleSubmit} noValidate>
          <div className="admin-form-group">
            <label className="admin-label" htmlFor="admin-email">
              Admin Email
            </label>
            <div className="admin-input-wrap">
              <span className="admin-input-icon">
                <IconMail size={16} />
              </span>
              <input
                id="admin-email"
                type="email"
                name="email"
                autoComplete="username"
                required
                placeholder="admin@example.com"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                className="admin-input"
                disabled={busy}
              />
            </div>
          </div>

          <div className="admin-form-group">
            <label className="admin-label" htmlFor="admin-password">
              Master Password
            </label>
            <div className="admin-input-wrap">
              <span className="admin-input-icon">
                <IconLock size={16} />
              </span>
              <input
                id="admin-password"
                type={showPassword ? "text" : "password"}
                name="password"
                autoComplete="current-password"
                required
                placeholder="••••••••••••"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                className="admin-input"
                style={{ paddingRight: 42 }}
                disabled={busy}
              />
              <button
                type="button"
                onClick={() => setShowPassword((prev) => !prev)}
                className="admin-password-toggle"
                aria-label={showPassword ? "Hide password" : "Show password"}
                tabIndex={0}
              >
                {showPassword ? <IconEyeOff size={16} /> : <IconEye size={16} />}
              </button>
            </div>
          </div>

          <button
            type="submit"
            disabled={busy || !email || !password}
            className="admin-btn-primary"
            style={{ marginTop: 10, width: "100%" }}
          >
            {busy ? (
              <>
                <IconSpinner size={16} />
                <span>Signing in…</span>
              </>
            ) : (
              <span>Sign in</span>
            )}
          </button>
        </form>

        <div className="admin-login-footer">
          <IconShield size={14} />
          <span>Authorized administrator only</span>
        </div>
      </div>
    </main>
  );
}
