"use client";

import { setLanguage, useLanguage } from "@/lib/i18n";

/** Switches the site between English and Khmer. It shows the language you would switch to, in that language. */
export function LanguageToggle({ className = "" }: { className?: string }) {
  const language = useLanguage();
  const next = language === "km" ? "en" : "km";
  const label = next === "km" ? "ប្ដូរទៅភាសាខ្មែរ" : "Switch to English";

  return (
    <button
      type="button"
      onClick={() => setLanguage(next)}
      aria-label={label}
      title={label}
      lang={next}
      className={`flex h-10 min-w-10 shrink-0 items-center justify-center rounded-xl border border-slate-200 bg-surface px-2.5 text-sm font-semibold text-slate-600 shadow-sm transition hover:border-orange-200 hover:bg-orange-50 hover:text-orange-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-orange-300 ${className}`}
    >
      {next === "km" ? "ខ្មែរ" : "EN"}
    </button>
  );
}
