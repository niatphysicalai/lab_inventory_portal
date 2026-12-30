/** Skeleton while a Central Manager page loads. Subtle, layout-stable, respects reduced motion. */
export default function Loading() {
  return (
    <div aria-busy="true" aria-label="Loading">
      <div className="mb-3 h-8 w-56 rounded-full bg-subtle" />
      <div className="mb-6 h-4 w-80 rounded-full bg-subtle" />
      <div className="space-y-3 rounded-lg border border-line bg-surface p-5 shadow-card">
        <div className="mb-5 size-11 rounded-2xl bg-subtle" />
        {Array.from({ length: 6 }, (_, i) => (
          <div key={i} className="flex h-14 items-center gap-4 rounded-2xl bg-brand-surface px-4">
            <div className="h-3 w-1/4 rounded-full bg-subtle" />
            <div className="h-3 w-12 rounded-full bg-subtle" />
            <div className="h-3 w-1/6 rounded-full bg-subtle" />
            <div className="h-3 w-1/5 rounded-full bg-subtle" />
          </div>
        ))}
      </div>
      <span className="sr-only" role="status">
        Loading…
      </span>
    </div>
  );
}
