/**
 * Empty state on one glass-list panel: the screen's line-art drawing (1.5px ink strokes, one mực tím accent)
 * on a soft accent tile, a short title, then one sentence that invites the next step.
 */
export default function EmptyState({
  art,
  title,
  children,
  className = "",
}: {
  art: React.ReactNode;
  title: string;
  children: React.ReactNode;
  className?: string;
}) {
  return (
    <section className={`glass-list rounded-panel p-5 ${className}`}>
      <div
        aria-hidden
        style={{ "--tint": "var(--accent-line-a)" } as React.CSSProperties}
        className="tile grid size-24 place-items-center rounded-[1.5rem] [&>svg]:h-16 [&>svg]:w-auto"
      >
        {art}
      </div>
      <h2 className="mt-4 text-row font-semibold text-ink">{title}</h2>
      <p className="mt-1 max-w-[34ch] text-body text-muted">{children}</p>
    </section>
  );
}
