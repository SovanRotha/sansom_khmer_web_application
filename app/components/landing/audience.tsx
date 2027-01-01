"use client";

import { useT } from "@/lib/i18n";
import { Icon } from "../line-icons";
import { AUDIENCES } from "./content";
import { Reveal } from "./reveal";
import { SectionHeading } from "./section-heading";

/** Who Sansom is for: people watching their own money, and people renting out rooms. */
export function Audience() {
  const t = useT();

  return (
    <section aria-labelledby="audience-title" className="mx-auto w-full max-w-6xl px-4 py-16 sm:px-6 sm:py-20">
      <SectionHeading id="audience-title" eyebrow="Who it’s for" title="One app for two kinds of money" text="Use the part you need. Many people use both." />
      <div className="mt-12 grid gap-5 md:grid-cols-2">
        {AUDIENCES.map((audience, index) => (
          <Reveal key={audience.title} delay={index * 120} from={index === 0 ? "left" : "right"}>
            <article
              data-tint={audience.tint}
              className="landing-card group h-full rounded-3xl border border-slate-200 bg-surface p-7 shadow-sm shadow-slate-200/50 sm:p-8"
            >
              <span className={`tint-tile flex size-12 items-center justify-center rounded-2xl border ${index === 0 ? "border-orange-100 bg-orange-50 text-orange-600" : "border-emerald-100 bg-emerald-50 text-emerald-700"}`}>
                <Icon name={audience.icon} className="size-6" />
              </span>
              <h3 className="mt-5 text-xl font-semibold text-slate-950">{t(audience.title)}</h3>
              <p className="mt-2 text-slate-600">{t(audience.text)}</p>
              <ul className="mt-5 space-y-2.5">
                {audience.points.map((point) => (
                  <li key={point} className="flex items-start gap-2.5 text-sm text-slate-700">
                    <span className="mt-0.5 flex size-5 shrink-0 items-center justify-center rounded-full bg-emerald-100 text-emerald-700">
                      <Icon name="check" className="size-3.5" />
                    </span>
                    {t(point)}
                  </li>
                ))}
              </ul>
              <a href={audience.href} className="mt-6 inline-flex items-center gap-1.5 rounded-lg text-sm font-semibold text-orange-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-orange-400">
                {t(audience.link)}
                <span aria-hidden="true" className="transition group-hover:translate-x-1">→</span>
              </a>
            </article>
          </Reveal>
        ))}
      </div>
    </section>
  );
}
