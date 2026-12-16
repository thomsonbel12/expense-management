// Forest scene behind the whole app. Fixed, bottom-anchored, cover. The theme picks
// which image shows through CSS on <html data-theme> (see .scene-day / .scene-night),
// so there is no JS and no flash.

// A handful of stars above the open sky that twinkle (opacity only), night only.
const TWINKLE_STARS = [
  [48, 36], [122, 70], [205, 24], [268, 78], [24, 346], [296, 66], [372, 212],
  [330, 300], [60, 380], [180, 410], [250, 360], [350, 430],
] as const;

export default function Scene() {
  const img = "absolute inset-0 size-full object-cover object-bottom";
  return (
    <div aria-hidden className="pointer-events-none fixed inset-0 -z-10 overflow-hidden">
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img className={`${img} scene-day`} src="/scenes/day.svg" alt="" decoding="async" loading="lazy" />
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img className={`${img} scene-night`} src="/scenes/night.svg" alt="" decoding="async" loading="lazy" />
      <svg
        className={`${img} scene-night`}
        viewBox="0 0 390 844"
        preserveAspectRatio="xMidYMax slice"
      >
        {TWINKLE_STARS.map(([x, y], i) => (
          <circle
            key={i}
            className="twinkle"
            cx={x}
            cy={y}
            r="1.4"
            fill="#fff"
            style={{ animationDelay: `${(i % 6) * -1.3}s` }}
          />
        ))}
      </svg>
    </div>
  );
}
