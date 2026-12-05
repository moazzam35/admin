/** @type {import('next').NextConfig} */
const nextConfig = {
  // Never expose the Next.js version in the X-Powered-By header
  poweredByHeader: false,

  // No production source maps — keep internals private
  productionBrowserSourceMaps: false,

  // HTTP security headers on every response
  async headers() {
    return [
      {
        // Apply to ALL routes
        source: "/:path*",
        headers: [
          {
            key: "X-Content-Type-Options",
            value: "nosniff",
          },
          {
            key: "Referrer-Policy",
            value: "strict-origin-when-cross-origin",
          },
          {
            key: "Permissions-Policy",
            value: "camera=(), microphone=(), geolocation=(), interest-cohort=()",
          },
          {
            key: "X-Frame-Options",
            value: "DENY",
          },
        ],
      },
      {
        // Admin and login pages: noindex + no-frame + HSTS hint
        source: "/(admin|login)/:path*",
        headers: [
          {
            key: "X-Robots-Tag",
            value: "noindex, nofollow",
          },
          // Strict-Transport-Security — set here; must also be set at the
          // reverse-proxy / CDN level once deployed over HTTPS
          {
            key: "Strict-Transport-Security",
            value: "max-age=63072000; includeSubDomains; preload",
          },
          {
            key: "Content-Security-Policy",
            // Admin panel: same-origin only, no inline scripts (uses Next.js runtime)
            // 'unsafe-inline' is required by Next.js client components; acceptable for
            // an admin-only panel that is never embedded in a cross-origin context.
            value: [
              "default-src 'self'",
              "script-src 'self' 'unsafe-inline' 'unsafe-eval'",
              "style-src 'self' 'unsafe-inline'",
              "img-src 'self' data:",
              "font-src 'self'",
              "connect-src 'self'",
              "frame-src 'none'",
              "base-uri 'self'",
              "form-action 'self'",
              "frame-ancestors 'none'",
            ].join("; "),
          },
        ],
      },
      {
        // Public API routes: minimal headers, CORS is set per-handler
        source: "/api/:path*",
        headers: [
          {
            key: "X-Content-Type-Options",
            value: "nosniff",
          },
        ],
      },
    ];
  },

  // Disable the Next.js image optimization endpoint to avoid the
  // SVG RCE vector (GHSA-2464-fhr4-w9xw). The admin panel uses no <Image>.
  images: {
    unoptimized: true,
  },

  // Keep database and WebSocket native packages external to avoid Next.js bundling issues
  serverExternalPackages: [
    "@prisma/client",
    "@prisma/adapter-neon",
    "@neondatabase/serverless",
    "ws",
    "bufferutil",
    "utf-8-validate",
  ],
};

export default nextConfig;
