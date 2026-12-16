// Progressive refraction for the two small floating surfaces (nav pill, entry bar: .glass-refract).
// The filter below bends the art behind a surface near its edges, like the rim of a glass lens. Only
// Chromium renders an SVG filter in backdrop-filter, so a tiny script sets `has-refraction` on <html>
// where the browser is Chromium (it has navigator.userAgentData), and runs at 1x pixel density. Safari and Firefox never get the class, so they keep plain frosted glass. Panels with
// money never use it. The 1x limit is deliberate: in headless Chromium at 2x the SVG backdrop filter came out
// wrong (the unblurred backdrop showed through, offset inside the pill), at 1x it renders correctly, so the
// bending is only switched on where it was seen working (verify on a real 2x desktop before widening it).
//
// Displacement map (stretched over the element, so band widths are proportional): R carries the x
// shift, G the y shift, 128 (mid grey) means "no shift"; only the outer bands deviate. Built with
// screen blending: (R,0,0) + (0,G,0) + (0,0,128).
const MAP = [
  `<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 100 100' preserveAspectRatio='none'>`,
  `<defs>`,
  `<linearGradient id='x' x1='0' x2='1' y1='0' y2='0'><stop offset='0' stop-color='rgb(255,0,0)'/><stop offset='.14' stop-color='rgb(128,0,0)'/><stop offset='.86' stop-color='rgb(128,0,0)'/><stop offset='1' stop-color='rgb(0,0,0)'/></linearGradient>`,
  `<linearGradient id='y' x1='0' x2='0' y1='0' y2='1'><stop offset='0' stop-color='rgb(0,255,0)'/><stop offset='.35' stop-color='rgb(0,128,0)'/><stop offset='.65' stop-color='rgb(0,128,0)'/><stop offset='1' stop-color='rgb(0,0,0)'/></linearGradient>`,
  `</defs>`,
  `<rect width='100' height='100' fill='url(%23x)'/>`,
  `<rect width='100' height='100' fill='url(%23y)' style='mix-blend-mode:screen'/>`,
  `<rect width='100' height='100' fill='rgb(0,0,128)' style='mix-blend-mode:screen'/>`,
  `</svg>`,
].join("");

// Chromium only (navigator.userAgentData). The url() backdrop filter is not feature-tested through CSS.supports:
// it parses in every engine, so that check says nothing. Re-evaluated when the pixel density changes (window
// moved between screens, browser zoom), because the filter is only switched on at 1x.
const FEATURE_TEST = `(function(){try{var h=document.documentElement,m=window.matchMedia("(resolution: 1dppx)");function f(){h.classList.toggle("has-refraction",!!navigator.userAgentData&&m.matches)}f();m.addEventListener("change",f)}catch(e){}})();`;

export default function LiquidGlass() {
  return (
    <>
      <svg aria-hidden focusable="false" width="0" height="0" style={{ position: "absolute" }}>
        <filter id="liquid-glass" x="0" y="0" width="100%" height="100%" colorInterpolationFilters="sRGB">
          <feImage href={`data:image/svg+xml,${MAP}`} x="0" y="0" width="100%" height="100%" preserveAspectRatio="none" result="map" />
          <feDisplacementMap in="SourceGraphic" in2="map" scale="140" xChannelSelector="R" yChannelSelector="G" />
        </filter>
      </svg>
      <script dangerouslySetInnerHTML={{ __html: FEATURE_TEST }} />
    </>
  );
}
