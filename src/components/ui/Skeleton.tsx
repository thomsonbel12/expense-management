/**
 * Loading screens (loading.tsx): the screen's shape in shimmering blocks on the same glass-list panels,
 * so the switch to the real content does not jump. Reduced motion: still blocks, no shimmer.
 */
export function Bone({ className = "" }: { className?: string }) {
  return <span aria-hidden className={`skeleton block ${className}`} />;
}

/** Screen title on the sky, like ScreenHeader. */
export function SkeletonTitle({ wide = false }: { wide?: boolean }) {
  return (
    <div className="px-6 pb-4 pt-[calc(1.5rem+env(safe-area-inset-top))]">
      <Bone className={`h-9 rounded-xl ${wide ? "w-56" : "w-36"}`} />
    </div>
  );
}

/** A panel of list rows: tile, two lines, an amount. */
export function SkeletonRows({ rows = 5, className = "" }: { rows?: number; className?: string }) {
  return (
    <div className={`glass-list mx-4 rounded-panel px-4 py-3 ${className}`}>
      <Bone className="mb-3 h-6 w-24 rounded-full" />
      {Array.from({ length: rows }, (_, i) => (
        <div key={i} className="flex min-h-16 items-center gap-3">
          <Bone className="size-10 shrink-0 rounded-tile" />
          <span className="flex-1 space-y-2">
            <Bone className="h-4 w-2/5" />
            <Bone className="h-3 w-1/4" />
          </span>
          <Bone className="h-4 w-20" />
        </div>
      ))}
    </div>
  );
}

/** One glass-list card holding a few bars of text. */
export function SkeletonCard({ className = "", lines = 2 }: { className?: string; lines?: number }) {
  return (
    <div className={`glass-list rounded-card px-4 py-4 ${className}`}>
      <Bone className="h-4 w-1/3" />
      {Array.from({ length: lines - 1 }, (_, i) => (
        <Bone key={i} className="mt-3 h-7 w-1/2" />
      ))}
    </div>
  );
}

/** Wrapper: announces the loading once for screen readers. */
export function SkeletonScreen({ children }: { children: React.ReactNode }) {
  return (
    <div role="status" aria-label="Đang tải">
      {children}
    </div>
  );
}
