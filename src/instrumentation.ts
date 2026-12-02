/**
 * Runs once when the Next.js server starts (not during `next build`). The Node.js-only check lives in
 * instrumentation-node.ts (Next.js pattern: keeps Node APIs out of the Edge bundle).
 */
export async function register() {
  if (process.env.NEXT_RUNTIME === 'nodejs') await import('./instrumentation-node');
}
