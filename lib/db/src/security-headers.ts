/** Original security policy, with framing permitted only for Replit's development preview. */
export function securityHeaders(development = false, https = true): Record<string, string> {
  const csp = [
    "default-src 'self'",
    `script-src 'self' 'unsafe-inline'${development ? " 'unsafe-eval'" : ''}`,
    "style-src 'self' 'unsafe-inline'", "img-src 'self' data: blob:",
    "font-src 'self'", `connect-src 'self'${development ? ' ws: wss:' : ''}`,
    "media-src 'self' blob:", "object-src 'none'", "base-uri 'self'", "form-action 'self'",
    ...(!development ? ["frame-ancestors 'none'"] : []),
  ].join('; ');
  return {
    'Content-Security-Policy': csp,
    ...(!development ? { 'X-Frame-Options': 'DENY' } : {}),
    'X-Content-Type-Options': 'nosniff',
    'Referrer-Policy': 'same-origin',
    'Permissions-Policy': 'camera=(self), microphone=(), geolocation=(), payment=()',
    ...(https ? { 'Strict-Transport-Security': 'max-age=31536000; includeSubDomains' } : {}),
  };
}
