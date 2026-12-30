export type Theme = "light" | "dark";
export type Accent = "blue" | "rose" | "green" | "violet" | "amber" | "teal";
export type StylePreset = "minimal" | "bento" | "neobrutalism";

export const ACCENT_OPTIONS: Accent[] = ["blue", "rose", "green", "violet", "amber", "teal"];
export const THEME_OPTIONS: Theme[] = ["light", "dark"];
export const STYLE_OPTIONS: StylePreset[] = ["minimal", "bento", "neobrutalism"];
export const THEME_LABELS: Record<Theme, string> = {
  light: "Light",
  dark: "Dark",
};
export const STYLE_LABELS: Record<StylePreset, string> = {
  minimal: "Minimal",
  bento: "Bento",
  neobrutalism: "Neubrutalism",
};
export const THEME_SETTING = "mykeep.theme";
export const ACCENT_SETTING = "mykeep.accent";
export const STYLE_SETTING = "mykeep.style";
const LEGACY_DARK_SETTING = "mykeep.darkMode";

export function savedTheme(): Theme {
  try {
    const value = localStorage.getItem(THEME_SETTING);
    if (THEME_OPTIONS.includes(value as Theme)) return value as Theme;
    if (value === "dotted-dark" || value === "midnight" || value === "nord"
      || localStorage.getItem(LEGACY_DARK_SETTING) === "true") return "dark";
  } catch {}
  return "light";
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
    if (value && STYLE_OPTIONS.includes(value as StylePreset)) return value as StylePreset;
    if (value === "neumorphism" || value === "glassmorphism") return "minimal";
  } catch {}
  return "neobrutalism";
}

export function applyTheme(theme: Theme) {
  document.documentElement.dataset.theme = theme;
  document.documentElement.dataset.mode = theme === "dark" ? "dark" : "light";
}

export function applyAccent(accent: Accent) {
  document.documentElement.dataset.accent = accent;
}

export function applyStyle(style: StylePreset) {
  document.documentElement.dataset.style = style;
}
