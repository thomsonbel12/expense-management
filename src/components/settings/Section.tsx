/** Section of the settings page: a 20px title, an optional one-line explanation, then its content. */
export function Section({ id, title, intro, children }: { id: string; title: string; intro?: string; children: React.ReactNode }) {
  return (
    <section id={id} aria-labelledby={`${id}-h`} className="mt-8 scroll-mt-4">
      <div className="px-5">
        <h2 id={`${id}-h`} className="text-section font-semibold">
          {title}
        </h2>
        {intro && <p className="mt-1 text-body text-muted">{intro}</p>}
      </div>
      <div className="mt-3">{children}</div>
    </section>
  );
}
