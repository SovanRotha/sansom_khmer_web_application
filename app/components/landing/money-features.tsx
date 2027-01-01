"use client";

import { useT } from "@/lib/i18n";
import { Icon } from "../line-icons";
import { MONEY_FEATURES, type Tint } from "./content";
import { Reveal } from "./reveal";
import { SectionHeading } from "./section-heading";

/** Icon colours in the light and dark themes; the pink theme uses each card’s tint instead. */
const TILE: Record<Tint, string> = {
  peach: "border-orange-100 bg-orange-50 text-orange-600",
  sky: "border-sky-100 bg-sky-50 text-sky-800",
  lilac: "border-indigo-100 bg-indigo-100 text-indigo-600",
  pink: "border-rose-100 bg-rose-50 text-rose-700",
  lemon: "border-amber-200 bg-amber-50 text-amber-700",
  mint: "border-emerald-100 bg-emerald-50 text-emerald-700",
};

/** Everything Sansom does for your own money, one card each. */
export function MoneyFeatures() {
  const t = useT();

  return (
    <section id="features" aria-labelledby="features-title" className="landing-anchor mx-auto w-full max-w-6xl px-4 py-16 sm:px-6 sm:py-20">
      <SectionHeading
        id="features-title"
        eyebrow="Your money"
        title="Everything you need to save"
        text="From a coffee to a new phone: record it, plan it and watch it grow."
      />
      <ul className="mt-12 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {MONEY_FEATURES.map((feature, index) => (
          <Reveal as="li" key={feature.title} delay={(index % 3) * 90}>
            <article data-tint={feature.tint} className="landing-card group h-full rounded-3xl border border-slate-200 bg-surface p-6 shadow-sm shadow-slate-200/40">
              <span className={`tint-tile landing-icon flex size-11 items-center justify-center rounded-2xl border ${TILE[feature.tint]}`}>
                <Icon name={feature.icon} className="size-5" />
              </span>
              <h3 className="mt-4 font-semibold text-slate-950">{t(feature.title)}</h3>
              <p className="mt-1.5 text-sm leading-6 text-slate-600">{t(feature.text)}</p>
            </article>
          </Reveal>
        ))}
      </ul>
    </section>
  );
}
