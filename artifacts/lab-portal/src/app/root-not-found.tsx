/** Outside /cm there is no custom not-found file in the original app; this mirrors the framework default. */
export function RootNotFound() {
  return (
    <div className="grid min-h-dvh place-items-center">
      <div className="flex items-center gap-5">
        <h1 className="border-r border-line pr-5 text-2xl font-semibold">404</h1>
        <h2 className="text-sm">This page could not be found.</h2>
      </div>
    </div>
  );
}
