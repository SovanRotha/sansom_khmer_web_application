"use client";

import { setLanguage, useLanguage, type Language } from "@/lib/i18n";
import { KM_PATH, SITE_TITLE, SITE_TITLE_KM } from "@/lib/site";

/** On the welcome page, shows the address of its copy in the chosen language, so a shared link opens in it too. */
function followAddress(language: Language): void {
  const { pathname, search, hash } = window.location;
  if (pathname !== "/" && pathname !== KM_PATH) return;
  const target = language === "km" ? KM_PATH : "/";
  if (target === pathname) return;
  window.history.replaceState(window.history.state, "", target + search + hash);
  document.title = language === "km" ? SITE_TITLE_KM : SITE_TITLE;
}

/** Switches the site between English and Khmer. It shows the language you would switch to, in that language. */
export function LanguageToggle({ className = "" }: { className?: string }) {
  const language = useLanguage();
  const next = language === "km" ? "en" : "km";
  const label = next === "km" ? "ប្ដូរទៅភាសាខ្មែរ" : "Switch to English";

  return (
    <button
      type="button"
      onClick={() => {
        setLanguage(next);
        followAddress(next);
      }}
      aria-label={label}
      title={label}
      lang={next}
      className={`flex h-10 min-w-10 shrink-0 items-center justify-center rounded-xl border border-slate-200 bg-surface px-2.5 text-sm font-semibold text-slate-600 shadow-sm transition hover:border-orange-200 hover:bg-orange-50 hover:text-orange-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-orange-300 ${className}`}
    >
      {next === "km" ? "ខ្មែរ" : "EN"}
    </button>
  );
}
