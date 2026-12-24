"use client";

import { BrandMark } from "./brand-mark";
import { useT } from "@/lib/i18n";

const features = [
  {
    title: "Riel & dollars",
    text: "KHR and USD together",
    icon: "M12 3v18m5-14.5c-.8-1-2.1-1.5-4-1.5-2.2 0-4 1.2-4 3s1.8 3 4 3 4 1.2 4 3-1.8 3-4 3c-1.9 0-3.2-.5-4-1.5",
  },
  {
    title: "Savings plans",
    text: "Small steps to your goal",
    icon: "M12 21s-8-4.5-8-11a4.5 4.5 0 0 1 8-2.8A4.5 4.5 0 0 1 20 10c0 6.5-8 11-8 11ZM12 9v5m-2.5-2.5h5",
  },
  {
    title: "Budgets & bills",
    text: "Never miss a due date",
    icon: "M4 20V10m5 10V4m6 16v-7m5 7V7M2 20h20",
  },
  {
    title: "Receipt upload",
    text: "Snap it, Sansom reads it",
    icon: "M12 3v12m-5-5 5 5 5-5M4 17v4h16v-4",
  },
  {
    title: "Daily AI tips",
    text: "One idea every morning",
    icon: "M4 19V5m0 14h16M8 15l3-4 3 2 5-7",
  },
  {
    title: "Telegram alerts",
    text: "Updates in your chat",
    icon: "M18 8a6 6 0 0 0-12 0c0 7-3 7-3 9h18c0-2-3-2-3-9M10 21h4",
  },
];

/** What Sansom is, for people who have not signed in yet and for search engines. The server renders it in English; the browser then shows the chosen language. */
export function PublicIntro() {
  const t = useT();
  return (
    <section aria-labelledby="public-intro-title" className="min-w-0">
      {/* Phones show the logo in the sign-in card just above. */}
      <div className="hidden items-center gap-3 lg:flex">
        <BrandMark className="size-12" />
        <p className="leading-tight">
          <span className="block text-lg font-bold tracking-tight text-slate-950">Sansom</span>
          <span className="block text-sm font-medium text-orange-700" lang="km">{t("សន្សំ · Personal finance")}</span>
        </p>
      </div>
      <h1 id="public-intro-title" className="text-4xl font-semibold leading-tight tracking-tight text-slate-950 sm:text-5xl lg:mt-8">
        {t("Save a little.")} <span className="text-orange-600">{t("Watch it grow.")}</span>
      </h1>
      <p className="mt-4 text-lg text-slate-600">{t("Track spending and save more, in riel and dollars.")}</p>
      <ul className="mt-8 grid grid-cols-2 gap-3 sm:grid-cols-3">
        {features.map((feature) => (
          <li key={feature.title} className="rounded-2xl border border-slate-200 bg-surface p-4 shadow-sm shadow-slate-200/40 transition duration-200 hover:-translate-y-1 hover:border-orange-200 hover:shadow-lg hover:shadow-orange-100 motion-reduce:transition-none motion-reduce:hover:translate-y-0">
            <span className="flex size-10 items-center justify-center rounded-xl bg-orange-50 text-orange-600 ring-1 ring-inset ring-orange-100">
              <svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" className="size-5">
                <path d={feature.icon} />
              </svg>
            </span>
            <span className="mt-3 block font-semibold text-slate-900">{t(feature.title)}</span>
            <span className="mt-0.5 block text-sm text-slate-500">{t(feature.text)}</span>
          </li>
        ))}
      </ul>
    </section>
  );
}
