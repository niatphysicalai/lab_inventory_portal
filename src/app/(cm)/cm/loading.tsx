/** Skeleton while a Central Manager page loads. Subtle, layout-stable, respects reduced motion. */
export default function Loading() {
  return (
    <div aria-busy="true" aria-label="Loading">
      <div className="mb-2 h-3.5 w-36 rounded-sm bg-subtle" />
      <div className="mb-5 h-7 w-56 rounded-md bg-subtle" />
      <div className="overflow-hidden rounded-lg border border-line bg-surface shadow-card">
        <div className="h-10 border-b border-line bg-subtle" />
        {Array.from({ length: 6 }, (_, i) => (
          <div
            key={i}
            className="flex h-12 items-center gap-4 border-b border-line px-4 last:border-b-0"
          >
            <div className="h-3 w-1/4 rounded-sm bg-subtle" />
            <div className="h-3 w-12 rounded-sm bg-subtle" />
            <div className="h-3 w-1/6 rounded-sm bg-subtle" />
            <div className="h-3 w-1/5 rounded-sm bg-subtle" />
          </div>
        ))}
      </div>
      <span className="sr-only" role="status">
        Loading…
      </span>
    </div>
  );
}
