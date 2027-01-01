"use client";

import { useT } from "@/lib/i18n";
import type { AuthMode } from "../auth-panel";
import { PandaPeek } from "../panda";
import { FINAL_CTA } from "./content";
import { Reveal } from "./reveal";

/** The last push to sign up, with the panda peeking over the top. */
export function FinalCta({ onStart }: { onStart: (mode: AuthMode) => void }) {
  const t = useT();

  return (
    <section aria-labelledby="final-title" className="mx-auto w-full max-w-6xl px-4 pb-20 pt-24 sm:px-6">
      <Reveal from="zoom">
        <div className="landing-cta relative rounded-[2rem] bg-orange-500 px-6 py-14 text-center text-white shadow-2xl shadow-orange-500/30 sm:px-12">
          <PandaPeek className="absolute -top-[74px] left-1/2 w-32 -translate-x-1/2" />
          <h2 id="final-title" className="text-3xl font-semibold tracking-tight sm:text-4xl">{t(FINAL_CTA.title)}</h2>
          <p className="mx-auto mt-3 max-w-xl text-base text-white/90 sm:text-lg">{t(FINAL_CTA.text)}</p>
          <div className="mt-8 flex flex-col items-center justify-center gap-3 sm:flex-row">
            <button
              type="button"
              onClick={() => onStart("register")}
              className="h-12 w-full rounded-2xl bg-white px-7 text-base font-semibold text-orange-700 shadow-lg transition hover:-translate-y-0.5 focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-white/60 sm:w-auto"
            >
              {t(FINAL_CTA.button)}
            </button>
            <button
              type="button"
              onClick={() => onStart("login")}
              className="h-12 w-full rounded-2xl border border-white/50 px-7 text-base font-semibold text-white transition hover:bg-white/10 focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-white/60 sm:w-auto"
            >
              {t("I already have an account")}
            </button>
          </div>
        </div>
      </Reveal>
    </section>
  );
}
