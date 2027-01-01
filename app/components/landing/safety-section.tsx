"use client";

import { useT } from "@/lib/i18n";
import { Icon } from "../line-icons";
import { SAFETY } from "./content";
import { Reveal } from "./reveal";
import { SectionHeading } from "./section-heading";

/** What Sansom does, and never does, with your money and data. */
export function SafetySection() {
  const t = useT();

  return (
    <section aria-labelledby="safety-title" className="mx-auto w-full max-w-6xl px-4 py-16 sm:px-6 sm:py-20">
      <div className="rounded-[2rem] border border-slate-200 bg-surface p-6 shadow-sm sm:p-10">
        <SectionHeading id="safety-title" eyebrow="Safe and private" title="Your money stays yours" />
        <ul className="mt-10 grid gap-6 md:grid-cols-3">
          {SAFETY.map((item, index) => (
            <Reveal as="li" key={item.title} delay={index * 110} className="text-center">
              <span className="landing-icon mx-auto flex size-14 items-center justify-center rounded-2xl border border-emerald-100 bg-emerald-50 text-emerald-700">
                <Icon name={item.icon} className="size-6" />
              </span>
              <h3 className="mt-4 font-semibold text-slate-950">{t(item.title)}</h3>
              <p className="mt-1.5 text-sm leading-6 text-slate-600">{t(item.text)}</p>
            </Reveal>
          ))}
        </ul>
      </div>
    </section>
  );
}
