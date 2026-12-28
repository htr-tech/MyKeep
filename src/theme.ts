export type Theme = "light" | "dark" | "system";
export type Accent = "green" | "blue" | "purple" | "amber" | "rose";
export type StylePreset = "default" | "minimal";

export const ACCENT_OPTIONS: Accent[] = ["rose", "green", "blue", "purple", "amber"];
export const THEME_SETTING = "mykeep.theme";
export const ACCENT_SETTING = "mykeep.accent";
export const STYLE_SETTING = "mykeep.style";
const LEGACY_DARK_SETTING = "mykeep.darkMode";

export function savedTheme(): Theme {
  try {
    const value = localStorage.getItem(THEME_SETTING);
    if (value === "light" || value === "dark" || value === "system") return value;
    if (localStorage.getItem(LEGACY_DARK_SETTING) === "true") return "dark";
  } catch {}
  return "system";
}

export function savedAccent(): Accent {
  try {
    const value = localStorage.getItem(ACCENT_SETTING);
    if (value && ACCENT_OPTIONS.includes(value as Accent)) return value as Accent;
  } catch {}
  return "rose";
}

export function savedStyle(): StylePreset {
  try {
    const value = localStorage.getItem(STYLE_SETTING);
    if (value === "default" || value === "minimal") return value;
  } catch {}
  return "default";
}

export function resolveTheme(theme: Theme): "light" | "dark" {
  if (theme !== "system") return theme;
  try { return matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light"; }
  catch { return "light"; }
}

export function applyTheme(theme: Theme) {
  document.documentElement.dataset.theme = resolveTheme(theme);
}

export function applyAccent(accent: Accent) {
  document.documentElement.dataset.accent = accent;
}

export function applyStyle(style: StylePreset) {
  document.documentElement.dataset.style = style;
}
