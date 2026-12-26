"use client";

import { useSyncExternalStore, type ReactNode } from "react";
import { DEFAULT_THEME, getTheme, setTheme, subscribeToTheme, type Theme } from "@/lib/theme";
import { useT } from "@/lib/i18n";

export function useTheme(): Theme {
  return useSyncExternalStore(subscribeToTheme, getTheme, () => DEFAULT_THEME);
}

const svgProps = {
  "aria-hidden": true,
  viewBox: "0 0 24 24",
  fill: "none",
  stroke: "currentColor",
  strokeWidth: 1.8,
  strokeLinecap: "round" as const,
  strokeLinejoin: "round" as const,
  className: "size-[18px]",
};

const OPTIONS: { theme: Theme; label: string; icon: ReactNode }[] = [
  {
    theme: "sweet",
    label: "Sweet",
    icon: (
      <svg {...svgProps}>
        <path d="M12 9.2a2.6 2.6 0 1 1 0-5.2 2.6 2.6 0 0 1 0 5.2ZM12 20a2.6 2.6 0 1 1 0-5.2 2.6 2.6 0 0 1 0 5.2ZM9.2 12a2.6 2.6 0 1 1-5.2 0 2.6 2.6 0 0 1 5.2 0ZM20 12a2.6 2.6 0 1 1-5.2 0 2.6 2.6 0 0 1 5.2 0Z" />
        <circle cx="12" cy="12" r="1.6" fill="currentColor" stroke="none" />
      </svg>
    ),
  },
  {
    theme: "light",
    label: "Light",
    icon: (
      <svg {...svgProps}>
        <path d="M12 8a4 4 0 1 0 0 8 4 4 0 0 0 0-8ZM12 2.5v2M12 19.5v2M4.2 4.2l1.5 1.5M18.3 18.3l1.5 1.5M2.5 12h2M19.5 12h2M4.2 19.8l1.5-1.5M18.3 5.7l1.5-1.5" />
      </svg>
    ),
  },
  {
    theme: "dark",
    label: "Dark",
    icon: (
      <svg {...svgProps}>
        <path d="M20.5 14.2A8.5 8.5 0 1 1 9.8 3.5a6.8 6.8 0 0 0 10.7 10.7Z" />
      </svg>
    ),
  },
];

/** Three small buttons, one per theme; the chosen one is filled in. */
export function ThemeToggle() {
  const t = useT();
  const theme = useTheme();

  return (
    <div role="radiogroup" aria-label={t("Theme")} className="flex h-10 shrink-0 items-center gap-0.5 rounded-xl border border-slate-200 bg-surface p-1 shadow-sm">
      {OPTIONS.map((option) => {
        const checked = theme === option.theme;
        return (
          <button
            key={option.theme}
            type="button"
            role="radio"
            aria-checked={checked}
            aria-label={t(option.label)}
            title={t(option.label)}
            onClick={() => setTheme(option.theme)}
            data-theme-option={option.theme}
            className={`flex size-8 items-center justify-center rounded-lg transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-orange-300 ${
              checked ? "bg-orange-50 text-orange-600 ring-1 ring-inset ring-orange-200" : "text-slate-400 hover:bg-slate-50 hover:text-slate-700"
            }`}
          >
            {option.icon}
          </button>
        );
      })}
    </div>
  );
}
