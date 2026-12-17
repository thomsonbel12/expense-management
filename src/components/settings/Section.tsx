import type { LucideIcon } from "lucide-react";

/**
 * Section of the settings page: one glass panel with an icon tile and a 20px title, an optional
 * one-line explanation, then its content.
 */
export function Section({
  id,
  title,
  icon: Icon,
  intro,
  children,
}: {
  id: string;
  title: string;
  icon?: LucideIcon;
  intro?: string;
  children: React.ReactNode;
}) {
  return (
    <section id={id} aria-labelledby={`${id}-h`} className="glass-list mx-4 mt-4 scroll-mt-4 rounded-panel py-4">
      <div className="px-4">
        <h2 id={`${id}-h`} className="flex items-center gap-3 text-section font-semibold tracking-[-0.01em]">
          {Icon && (
            <span
              aria-hidden
              style={{ "--tint": "var(--accent-line-a)" } as React.CSSProperties}
              className="tile grid size-9 shrink-0 place-items-center rounded-tile"
            >
              <Icon size={18} strokeWidth={2} />
            </span>
          )}
          {title}
        </h2>
        {intro && <p className="mt-2 text-body text-muted">{intro}</p>}
      </div>
      <div className="mt-3">{children}</div>
    </section>
  );
}
