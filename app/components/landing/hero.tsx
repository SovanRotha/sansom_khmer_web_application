"use client";

import { useT } from "@/lib/i18n";
import type { AuthMode } from "../auth-panel";
import { Icon } from "../line-icons";
import { HERO } from "./content";
import { PhoneMockup } from "./phone-mockup";

/** The first screen: what Sansom is, the two ways in, and the phone. */
export function Hero({ onStart }: { onStart: (mode: AuthMode) => void }) {
  const t = useT();

  return (
    <section aria-labelledby="hero-title" className="relative mx-auto grid w-full max-w-6xl items-center gap-14 px-4 pb-20 pt-10 sm:px-6 sm:pt-16 lg:grid-cols-[minmax(0,1fr)_24rem] lg:gap-10 lg:pb-28">
      <div className="landing-hero-text text-center lg:text-left">
        <p className="inline-flex items-center gap-2 rounded-full border border-orange-200 bg-orange-50 px-3 py-1 text-xs font-semibold text-orange-700">
          <span className="landing-pulse size-2 rounded-full bg-orange-500" />
          {t(HERO.badge)}
        </p>
        <h1 id="hero-title" className="mt-6 text-4xl font-semibold leading-[1.1] tracking-tight text-slate-950 sm:text-6xl">
          {t(HERO.title)}
          <span className="landing-gradient-text mt-1 block">{t(HERO.titleAccent)}</span>
        </h1>
        <p className="mx-auto mt-6 max-w-xl text-lg leading-8 text-slate-600 lg:mx-0">{t(HERO.text)}</p>

        <div className="mt-8 flex flex-col items-center justify-center gap-3 sm:flex-row lg:justify-start">
          <button
            type="button"
            onClick={() => onStart("register")}
            className="landing-shine group relative flex h-12 w-full items-center justify-center gap-2 overflow-hidden rounded-2xl bg-orange-500 px-6 text-base font-semibold text-white shadow-lg shadow-orange-500/30 transition hover:-translate-y-0.5 hover:bg-orange-600 focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-orange-300 sm:w-auto"
          >
            {t(HERO.primary)}
            <span aria-hidden="true" className="transition group-hover:translate-x-1">→</span>
          </button>
          <a
            href="#guide"
            className="flex h-12 w-full items-center justify-center gap-2 rounded-2xl border border-slate-200 bg-surface px-6 text-base font-semibold text-slate-700 shadow-sm transition hover:-translate-y-0.5 hover:border-orange-200 hover:text-orange-700 focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-orange-200 sm:w-auto"
          >
            <span className="flex size-6 items-center justify-center rounded-full bg-orange-100 text-orange-700">
              <svg aria-hidden="true" viewBox="0 0 24 24" className="size-3.5" fill="currentColor"><path d="M8 5.5v13l10.5-6.5Z" /></svg>
            </span>
            {t(HERO.secondary)}
          </a>
        </div>
        <p className="mt-4 text-sm text-slate-500">{t(HERO.note)}</p>

        <ul className="mt-8 flex flex-wrap justify-center gap-x-6 gap-y-2 text-sm font-medium text-slate-600 lg:justify-start">
          {HERO.points.map((point) => (
            <li key={point} className="flex items-center gap-1.5">
              <span className="flex size-5 items-center justify-center rounded-full bg-emerald-100 text-emerald-700">
                <Icon name="check" className="size-3.5" />
              </span>
              {t(point)}
            </li>
          ))}
        </ul>
      </div>

      <div className="landing-hero-phone">
        <PhoneMockup />
      </div>
    </section>
  );
}
