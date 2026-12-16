// Kept apart from theme.ts: the server layout imports this, and theme.ts holds a React hook (client only).
export const THEME_KEY = "vhy-theme";

/** Runs in <head> before first paint; self-contained (cannot import anything). */
export const THEME_INIT_SCRIPT = `(function(){try{var p=null;try{p=localStorage.getItem(${JSON.stringify(THEME_KEY)})}catch(e){}var t=p==="light"||p==="dark"?p:(window.matchMedia("(prefers-color-scheme: dark)").matches?"dark":"light");var d=document.documentElement;d.dataset.theme=t;d.style.colorScheme=t}catch(e){}})();`;
