"use client";

import { useT } from "@/lib/i18n";
import { BrandMark } from "../brand-mark";
import { NAV_LINKS } from "./content";

export function LandingFooter() {
  const t = useT();

  return (
    <footer className="border-t border-slate-200 bg-surface/70">
      <div className="mx-auto flex w-full max-w-6xl flex-col gap-6 px-4 py-10 sm:flex-row sm:items-start sm:justify-between sm:px-6">
        <div className="max-w-xs">
          <div className="flex items-center gap-2.5">
            <BrandMark className="size-8" />
            <span className="font-semibold text-slate-950">
              {t("Sansom")} <span lang="km">សន្សំ</span>
            </span>
          </div>
          <p className="mt-3 text-sm text-slate-500">{t("A Khmer money app for saving, spending and rent, in riel and dollars.")}</p>
        </div>
        <nav aria-label={t("Footer")}>
          <ul className="grid grid-cols-2 gap-x-10 gap-y-2 text-sm">
            {NAV_LINKS.map((link) => (
              <li key={link.href}>
                <a href={link.href} className="text-slate-600 hover:text-orange-700">{t(link.label)}</a>
              </li>
            ))}
          </ul>
        </nav>
      </div>
      <p className="border-t border-slate-100 py-5 text-center text-xs text-slate-400">
        © {t("Sansom Finance")}
      </p>
    </footer>
  );
}
