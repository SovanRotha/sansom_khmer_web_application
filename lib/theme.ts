/** "sweet" is the colourful default; "light" is the original plain look, and "dark" is for night. */
export type Theme = "sweet" | "light" | "dark";

export const THEMES: Theme[] = ["sweet", "light", "dark"];
export const DEFAULT_THEME: Theme = "sweet";

const THEME_KEY = "sansom_theme";
const listeners = new Set<() => void>();

function toTheme(value: unknown): Theme {
  return THEMES.includes(value as Theme) ? (value as Theme) : DEFAULT_THEME;
}

/** Runs in <head> before the first paint so a saved theme never flashes the default one. */
export const themeScript = `try{var t=localStorage.getItem("${THEME_KEY}");if(t==="light"||t==="dark")document.documentElement.dataset.theme=t}catch(e){}`;

export function getTheme(): Theme {
  return toTheme(document.documentElement.dataset.theme);
}

function applyTheme(theme: Theme): void {
  document.documentElement.dataset.theme = theme;
  listeners.forEach((listener) => listener());
}

export function setTheme(theme: Theme): void {
  try {
    window.localStorage.setItem(THEME_KEY, theme);
  } catch {
    // The theme still applies for this visit if browser storage is unavailable.
  }
  applyTheme(theme);
}

/** Turns a saved setting (from the account, or an older version of the site) into a theme. */
export function parseTheme(value: unknown): Theme {
  return toTheme(value);
}

export function subscribeToTheme(listener: () => void): () => void {
  // Keeps other open tabs in step.
  const onStorage = (event: StorageEvent) => {
    if (event.key === THEME_KEY) {
      applyTheme(toTheme(event.newValue));
    }
  };
  listeners.add(listener);
  window.addEventListener("storage", onStorage);
  return () => {
    listeners.delete(listener);
    window.removeEventListener("storage", onStorage);
  };
}
