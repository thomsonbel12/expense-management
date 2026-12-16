import { THEME_INIT_SCRIPT } from "@/lib/theme-script";

/** Sets data-theme on <html> before first paint so there is no light/dark flash. */
export default function ThemeScript() {
  return <script dangerouslySetInnerHTML={{ __html: THEME_INIT_SCRIPT }} />;
}
