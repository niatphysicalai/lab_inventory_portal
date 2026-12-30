import type { NextConfig } from 'next';

const isDev = process.env.NODE_ENV !== 'production';
// Headers are fixed at build time. Production builds always send HSTS: production must be served over https
// (the start-up check refuses a non-https APP_ORIGIN), and the build environment may not have APP_ORIGIN at all.
// Browsers ignore HSTS on plain-http responses, so a local `next start` over http is unaffected.
const https = !isDev || (process.env.APP_ORIGIN ?? '').startsWith('https://');

/**
 * Security headers on every response (security audit S5).
 * CSP: same-origin only; no plugins, no foreign scripts, no framing. Next.js injects inline bootstrap scripts
 * and styles, so 'unsafe-inline' is still allowed for them (a nonce-based policy is a recorded follow-up).
 * Development adds 'unsafe-eval' and websocket connections for hot reload. Camera is allowed for this origin
 * only (photo steps, PRD §5). HSTS in every production build (see `https` above).
 */
const csp = [
  "default-src 'self'",
  `script-src 'self' 'unsafe-inline'${isDev ? " 'unsafe-eval'" : ''}`,
  "style-src 'self' 'unsafe-inline'",
  "img-src 'self' data: blob:",
  "font-src 'self'",
  `connect-src 'self'${isDev ? ' ws: wss:' : ''}`,
  "media-src 'self' blob:",
  "object-src 'none'",
  "base-uri 'self'",
  "form-action 'self'",
  "frame-ancestors 'none'",
].join('; ');

const securityHeaders = [
  { key: 'Content-Security-Policy', value: csp },
  { key: 'X-Frame-Options', value: 'DENY' },
  { key: 'X-Content-Type-Options', value: 'nosniff' },
  { key: 'Referrer-Policy', value: 'same-origin' },
  { key: 'Permissions-Policy', value: 'camera=(self), microphone=(), geolocation=(), payment=()' },
  ...(https
    ? [{ key: 'Strict-Transport-Security', value: 'max-age=31536000; includeSubDomains' }]
    : []),
];

const replitDevOrigins = [
  ...(process.env.REPLIT_DEV_DOMAIN ? [process.env.REPLIT_DEV_DOMAIN] : []),
  ...(process.env.REPLIT_DOMAINS
    ? process.env.REPLIT_DOMAINS.split(',')
        .map((s) => s.trim())
        .filter(Boolean)
    : []),
];

const nextConfig: NextConfig = {
  reactStrictMode: true,
  poweredByHeader: false,
  experimental: {
    // Prevents Next.js 16 Turbopack's persistent dev cache from getting stuck in a
    // reload loop after editing files between dev-server restarts.
    turbopackFileSystemCacheForDev: false,
  },
  ...(isDev && replitDevOrigins.length > 0 ? { allowedDevOrigins: replitDevOrigins } : {}),
  async headers() {
    return [{ source: '/:path*', headers: securityHeaders }];
  },
};

export default nextConfig;
