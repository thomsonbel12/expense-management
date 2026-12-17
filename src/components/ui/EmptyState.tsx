/**
 * Empty state: no panel, just the screen's small line engraving (ink strokes, one vermilion stroke),
 * a serif title and one sentence that invites the next step. Left-aligned on the page gutter.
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
    <section className={`px-6 py-8 ${className}`}>
      <div aria-hidden className="[&>svg]:h-16 [&>svg]:w-auto [&>svg]:[stroke-width:1.25]">
        {art}
      </div>
      <h2 className="mt-5 text-section">{title}</h2>
      <p className="mt-1.5 max-w-[34ch] text-body text-muted">{children}</p>
    </section>
  );
}
