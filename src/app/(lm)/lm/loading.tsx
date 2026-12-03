/** Skeleton while a Central Manager page loads (COMPONENT_SPECIFICATIONS §19). No spinner, no shimmer. */
export default function Loading() {
  return (
    <div aria-busy="true" aria-label="Loading">
      <div className="mb-2 h-4 w-40 rounded-sm bg-subtle" />
      <div className="mb-6 h-7 w-64 rounded-sm bg-subtle" />
      <div className="overflow-hidden rounded-md border border-line bg-surface">
        <div className="h-9 border-b border-line bg-subtle" />
        {Array.from({ length: 6 }, (_, i) => (
          <div
            key={i}
            className="flex h-11 items-center gap-4 border-b border-line px-3 last:border-b-0"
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
