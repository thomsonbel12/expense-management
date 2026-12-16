// Illustrated forest behind the whole app (backgrounds supplied by the project owner).
// Fixed, inset-0, cover. The theme picks day or night through CSS on <html data-theme>
// (see .scene-img in globals.css), so there is no JS and no flash. The webp is a
// background layer stacked over the generated svg, which shows until the webp loads.
// Background images are never lazy, and only the active theme's files are fetched.
// The scrim is a gradient under the hero text only (see --hero-scrim).
export default function Scene() {
  return (
    <div aria-hidden className="pointer-events-none fixed inset-0 -z-10 overflow-hidden">
      <div className="scene-img absolute inset-0" />
      <div className="scene-scrim absolute inset-x-0 top-0" />
    </div>
  );
}
