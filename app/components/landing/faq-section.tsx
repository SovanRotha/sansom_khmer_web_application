"use client";

import { useLanguage } from "@/lib/i18n";
import { QUESTIONS } from "./content";
import { Reveal } from "./reveal";
import { SectionHeading } from "./section-heading";

/**
 * Questions that open and close. Each answer is in the page in both Khmer and English,
 * so search engines read both; the language being shown comes first.
 */
export function FaqSection() {
  const language = useLanguage();

  return (
    <section id="questions" aria-labelledby="questions-title" className="landing-anchor mx-auto w-full max-w-3xl px-4 py-16 sm:px-6 sm:py-24">
      <SectionHeading id="questions-title" eyebrow="Questions" title="Questions people ask" />
      <div className="mt-10 space-y-3">
        {QUESTIONS.map((question, index) => {
          const first = language === "km" ? { q: question.km, a: question.answerKm, lang: "km" } : { q: question.en, a: question.answerEn, lang: "en" };
          const second = language === "km" ? { q: question.en, a: question.answerEn, lang: "en" } : { q: question.km, a: question.answerKm, lang: "km" };
          return (
            <Reveal key={question.en} delay={Math.min(index, 4) * 60}>
              <details className="landing-faq group rounded-2xl border border-slate-200 bg-surface shadow-sm open:shadow-md">
                <summary className="flex cursor-pointer list-none items-center justify-between gap-4 rounded-2xl p-5 font-semibold text-slate-950 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-orange-400 [&::-webkit-details-marker]:hidden">
                  <span>
                    <span lang={first.lang} className="block">{first.q}</span>
                    <span lang={second.lang} className="block text-sm font-medium text-slate-500">{second.q}</span>
                  </span>
                  <span aria-hidden="true" className="flex size-8 shrink-0 items-center justify-center rounded-full bg-orange-50 text-orange-600 transition-transform duration-300 group-open:rotate-45">
                    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" className="size-4"><path d="M12 5v14M5 12h14" /></svg>
                  </span>
                </summary>
                <div className="landing-faq-answer px-5 pb-5 text-sm leading-6">
                  <p lang={first.lang} className="text-slate-700">{first.a}</p>
                  <p lang={second.lang} className="mt-1.5 text-slate-500">{second.a}</p>
                </div>
              </details>
            </Reveal>
          );
        })}
      </div>
    </section>
  );
}
