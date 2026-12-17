/**
 * Loading screens (loading.tsx): the screen's shape as thin rule-colored bars on the same ruled
 * layout, so the switch to the real content does not jump. Reduced motion: still bars, no pulse.
 */
export function Bone({ className = "" }: { className?: string }) {
  return <span aria-hidden className={`skeleton block ${className}`} />;
}

/** Screen title over its rule, like ScreenHeader. */
export function SkeletonTitle({ wide = false, children }: { wide?: boolean; children?: React.ReactNode }) {
  return (
    <div className="border-b border-rule px-6 pb-4 pt-[calc(2rem+env(safe-area-inset-top))]">
      <Bone className={`h-9 ${wide ? "w-52" : "w-36"}`} />
      {children}
    </div>
  );
}

/** A day heading and ruled rows: glyph, two lines, an amount. */
export function SkeletonRows({ rows = 5, className = "" }: { rows?: number; className?: string }) {
  return (
    <div className={className}>
      <div className="mx-6 border-b border-rule pb-2 pt-6">
        <Bone className="h-3 w-24" />
      </div>
      {Array.from({ length: rows }, (_, i) => (
        <div key={i} className="mx-6 flex min-h-[4.25rem] items-center gap-3.5 border-b border-rule">
          <Bone className="size-5 shrink-0" />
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

/** A label over one figure, the shape of a ruled statement cell. */
export function SkeletonCell({ className = "", lines = 2 }: { className?: string; lines?: number }) {
  return (
    <div className={`py-4 ${className}`}>
      <Bone className="h-3 w-1/3" />
      {Array.from({ length: lines - 1 }, (_, i) => (
        <Bone key={i} className="mt-3 h-6 w-1/2" />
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
