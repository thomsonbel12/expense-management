/**
 * Empty state on one glass-list panel: the screen's line drawing (1.5px ink strokes, one mực tím accent),
 * a short title, then one sentence that invites the next step. Left-aligned, no decoration around the art.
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
    <section className={`glass-list rounded-panel px-5 py-6 ${className}`}>
      <div aria-hidden className="[&>svg]:h-20 [&>svg]:w-auto">
        {art}
      </div>
      <h2 className="mt-4 text-row font-semibold text-ink">{title}</h2>
      <p className="mt-1 max-w-[34ch] text-body text-muted">{children}</p>
    </section>
  );
}
