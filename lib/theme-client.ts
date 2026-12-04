import type { Theme } from "@/lib/theme";

/** Browser side of lib/theme.ts: the theme cookie, read on the device. */
export function getTheme(): Theme {
  if (typeof document === "undefined") return "system";
  const value = document.cookie.match(/(?:^|;\s*)smartsafe_theme=(\w+)/)?.[1];
  return value === "light" || value === "dark" ? value : "system";
}
