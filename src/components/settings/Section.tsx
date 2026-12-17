/** Section of the settings page: a serif title over a rule, an optional italic line of explanation, then its content. */
export function Section({ id, title, intro, children }: { id: string; title: string; intro?: string; children: React.ReactNode }) {
  return (
    <section id={id} aria-labelledby={`${id}-h`} className="mt-9 scroll-mt-4">
      <div className="px-6">
        <h2 id={`${id}-h`} className="border-b border-rule pb-2 text-section">
          {title}
        </h2>
        {intro && <p className="mt-2 text-caption italic text-muted">{intro}</p>}
      </div>
      <div className="mt-4">{children}</div>
    </section>
  );
}
