"use client";

import { useT } from "@/lib/i18n";
import type { AuthMode } from "../auth-panel";
import { Icon } from "../line-icons";
import { PLANS, PRICING_NOTE } from "./content";
import { Reveal } from "./reveal";
import { SectionHeading } from "./section-heading";

/** Free today, and a Pro plan that is still to come. Both buttons open sign-up: there is nothing to pay yet. */
export function PricingSection({ onStart }: { onStart: (mode: AuthMode) => void }) {
  const t = useT();

  return (
    <section id="pricing" aria-labelledby="pricing-title" className="landing-anchor mx-auto w-full max-w-6xl px-4 py-16 sm:px-6 sm:py-24">
      <SectionHeading id="pricing-title" eyebrow="Pricing" title="Start free. Stay free." text={PRICING_NOTE} />

      <div className="mx-auto mt-12 grid max-w-4xl gap-5 md:grid-cols-2">
        {PLANS.map((plan, index) => {
          const free = plan.id === "free";
          return (
            <Reveal key={plan.id} delay={index * 140} from="zoom">
              <article
                data-tint={free ? "peach" : "lilac"}
                className={`relative flex h-full flex-col rounded-3xl border bg-surface p-7 sm:p-8 ${
                  free ? "landing-plan-main border-orange-300 shadow-xl shadow-orange-200/50" : "border-slate-200 shadow-sm"
                }`}
              >
                {free ? (
                  <span className="absolute -top-3 left-7 rounded-full bg-orange-500 px-3 py-1 text-xs font-semibold text-white shadow-sm">{t("Available now")}</span>
                ) : (
                  <span className="absolute -top-3 left-7 rounded-full border border-indigo-100 bg-indigo-100 px-3 py-1 text-xs font-semibold text-indigo-600">{t("Coming soon")}</span>
                )}
                <h3 className="text-lg font-semibold text-slate-950">{t(plan.name)}</h3>
                <p className="mt-3 flex items-baseline gap-1.5">
                  <span className={`font-semibold tracking-tight text-slate-950 ${free ? "text-5xl" : "text-3xl"}`}>{t(plan.price)}</span>
                  {plan.period && <span className="text-sm text-slate-500">{t(plan.period)}</span>}
                </p>
                <p className="mt-3 text-sm text-slate-600">{t(plan.text)}</p>
                <ul className="mt-6 flex-1 space-y-3">
                  {plan.features.map((feature) => (
                    <li key={feature} className="flex items-start gap-2.5 text-sm text-slate-700">
                      <span className={`mt-0.5 flex size-5 shrink-0 items-center justify-center rounded-full ${free ? "bg-orange-100 text-orange-700" : "bg-slate-100 text-slate-600"}`}>
                        <Icon name="check" className="size-3.5" />
                      </span>
                      {t(feature)}
                    </li>
                  ))}
                </ul>
                <button
                  type="button"
                  onClick={() => onStart("register")}
                  className={`mt-8 h-12 rounded-2xl text-sm font-semibold transition hover:-translate-y-0.5 focus-visible:outline-none focus-visible:ring-4 ${
                    free
                      ? "bg-orange-500 text-white shadow-lg shadow-orange-500/30 hover:bg-orange-600 focus-visible:ring-orange-300"
                      : "border border-slate-200 bg-surface text-slate-800 hover:border-orange-200 hover:text-orange-700 focus-visible:ring-orange-200"
                  }`}
                >
                  {t(plan.cta)}
                </button>
              </article>
            </Reveal>
          );
        })}
      </div>
    </section>
  );
}
