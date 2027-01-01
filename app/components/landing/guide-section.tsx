"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";
import { useT } from "@/lib/i18n";
import { Icon } from "../line-icons";
import { PandaFace } from "../panda";
import { GUIDE_STEPS } from "./content";
import { Reveal, useInView } from "./reveal";
import { SectionHeading } from "./section-heading";

const STEP_TIME = 5000;

/** A walk through the first minutes in Sansom. It moves to the next step by itself; choosing a step stops that. */
export function GuideSection() {
  const t = useT();
  const ref = useRef<HTMLDivElement>(null);
  const inView = useInView(ref);
  const [active, setActive] = useState(0);
  const [auto, setAuto] = useState(true);
  const [hovering, setHovering] = useState(false);
  const playing = inView && auto && !hovering;

  useEffect(() => {
    if (!playing || window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const timer = window.setTimeout(() => setActive((current) => (current + 1) % GUIDE_STEPS.length), STEP_TIME);
    return () => window.clearTimeout(timer);
  }, [playing, active]);

  function choose(index: number) {
    setActive(index);
    setAuto(false);
  }

  return (
    <section id="guide" aria-labelledby="guide-title" className="landing-anchor mx-auto w-full max-w-6xl px-4 py-16 sm:px-6 sm:py-24">
      <SectionHeading id="guide-title" eyebrow="How it works" title="Start in four steps" text="Here is what your first few minutes in Sansom look like." />

      <div ref={ref} className="mt-12 grid items-center gap-8 lg:grid-cols-[22rem_minmax(0,1fr)] lg:gap-12" onMouseEnter={() => setHovering(true)} onMouseLeave={() => setHovering(false)}>
        <div role="tablist" aria-label={t("Steps")} aria-orientation="vertical" className="grid gap-2.5">
          {GUIDE_STEPS.map((step, index) => {
            const selected = index === active;
            return (
              <Reveal key={step.title} delay={index * 90} from="left">
                <button
                  type="button"
                  role="tab"
                  id={`guide-tab-${index}`}
                  aria-selected={selected}
                  aria-controls="guide-panel"
                  tabIndex={selected ? 0 : -1}
                  onClick={() => choose(index)}
                  onKeyDown={(event) => {
                    const move = event.key === "ArrowDown" || event.key === "ArrowRight" ? 1 : event.key === "ArrowUp" || event.key === "ArrowLeft" ? -1 : 0;
                    if (!move) return;
                    event.preventDefault();
                    const next = (index + move + GUIDE_STEPS.length) % GUIDE_STEPS.length;
                    choose(next);
                    document.getElementById(`guide-tab-${next}`)?.focus();
                  }}
                  className={`relative flex w-full items-center gap-3.5 overflow-hidden rounded-2xl border p-4 text-left transition duration-300 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-orange-400 ${
                    selected ? "border-orange-300 bg-surface shadow-lg shadow-orange-200/40" : "border-slate-200 bg-surface/60 hover:border-orange-200"
                  }`}
                >
                  <span
                    className={`flex size-10 shrink-0 items-center justify-center rounded-full text-sm font-bold transition-colors duration-300 ${
                      selected ? "bg-orange-500 text-white" : "bg-slate-100 text-slate-500"
                    }`}
                  >
                    {index + 1}
                  </span>
                  <span className="min-w-0">
                    <span className="block font-semibold text-slate-950">{t(step.title)}</span>
                    <span className={`block text-sm leading-6 text-slate-600 ${selected ? "" : "line-clamp-1"}`}>{t(step.text)}</span>
                  </span>
                  {selected && playing && (
                    <span key={active} aria-hidden="true" className="landing-progress absolute inset-x-0 bottom-0 h-1 origin-left bg-orange-400" style={{ animationDuration: `${STEP_TIME}ms` }} />
                  )}
                </button>
              </Reveal>
            );
          })}
        </div>

        <Reveal from="zoom">
          <div
            id="guide-panel"
            role="tabpanel"
            aria-labelledby={`guide-tab-${active}`}
            className="landing-guide-stage relative flex min-h-[22rem] items-center justify-center overflow-hidden rounded-[2rem] border border-slate-200 bg-slate-50 p-6 sm:p-10"
          >
            <div aria-hidden="true" className="absolute -right-16 -top-16 size-56 rounded-full bg-orange-200/50 blur-3xl" />
            <div aria-hidden="true" className="absolute -bottom-20 -left-10 size-56 rounded-full bg-amber-200/50 blur-3xl" />
            <div key={active} className="landing-scene relative w-full max-w-sm">
              {SCENES[active](t)}
            </div>
          </div>
        </Reveal>
      </div>
    </section>
  );
}

type T = ReturnType<typeof useT>;

function Card({ children }: { children: ReactNode }) {
  return <div className="rounded-3xl border border-slate-200 bg-surface p-5 shadow-xl shadow-slate-200/60">{children}</div>;
}

/** A small picture of the app for each step. */
const SCENES: ((t: T) => ReactNode)[] = [
  (t) => (
    <Card>
      <div className="flex items-center gap-3">
        <PandaFace happy className="size-10" />
        <p className="font-semibold text-slate-950">{t("Create your account")}</p>
      </div>
      {[t("Name"), t("Email"), t("Password")].map((label, index) => (
        <div key={label} className="landing-scene-item mt-3" style={{ animationDelay: `${150 + index * 160}ms` }}>
          <p className="text-xs font-medium text-slate-500">{label}</p>
          <div className="mt-1 h-10 rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-sm text-slate-700">
            {index === 0 ? "Sokha" : index === 1 ? "sokha@example.com" : "••••••••"}
          </div>
        </div>
      ))}
      <div className="landing-scene-item mt-4 flex h-11 items-center justify-center rounded-xl bg-orange-500 text-sm font-semibold text-white" style={{ animationDelay: "650ms" }}>
        {t("Register")}
      </div>
    </Card>
  ),
  (t) => (
    <div className="space-y-3">
      {[
        { name: "Cash", amount: "85,000 ៛", icon: "wallet" as const, tone: "bg-amber-50 text-amber-700" },
        { name: "ABA", amount: "$640.00", icon: "swap" as const, tone: "bg-sky-50 text-sky-800" },
        { name: "ACLEDA", amount: "$520.00", icon: "savings" as const, tone: "bg-emerald-50 text-emerald-700" },
      ].map((account, index) => (
        <div key={account.name} className="landing-scene-item flex items-center gap-3 rounded-2xl border border-slate-200 bg-surface p-4 shadow-lg shadow-slate-200/50" style={{ animationDelay: `${index * 180}ms` }}>
          <span className={`flex size-11 items-center justify-center rounded-xl ${account.tone}`}>
            <Icon name={account.icon} className="size-5" />
          </span>
          <span className="flex-1 font-semibold text-slate-900">{t(account.name)}</span>
          <span className="font-semibold tabular-nums text-slate-950">{account.amount}</span>
        </div>
      ))}
      <p className="landing-scene-item text-center text-sm font-medium text-slate-600" style={{ animationDelay: "600ms" }}>
        {t("Total")} <span className="font-semibold text-slate-950">≈ $1,180.73</span>
      </p>
    </div>
  ),
  (t) => (
    <Card>
      <p className="text-sm font-semibold text-slate-950">{t("Add spending")}</p>
      <div className="mt-3 flex h-11 items-center rounded-xl border border-orange-300 bg-surface px-3 text-sm text-slate-900 ring-4 ring-orange-100">
        <span className="landing-typewriter overflow-hidden whitespace-nowrap">{t("Lunch 3.75")}</span>
        <span className="landing-caret ml-0.5 h-5 w-0.5 bg-orange-500" />
      </div>
      <div className="landing-scene-item mt-4 flex items-center gap-3 rounded-xl bg-slate-50 p-3" style={{ animationDelay: "1500ms" }}>
        <span className="flex size-9 items-center justify-center rounded-lg bg-rose-50 text-rose-700">
          <Icon name="receipt" className="size-4" />
        </span>
        <span className="flex-1">
          <span className="block text-sm font-medium text-slate-900">{t("Lunch")}</span>
          <span className="block text-xs text-slate-500">{t("Food & drink")} · {t("Cash")}</span>
        </span>
        <span className="text-sm font-semibold text-rose-700">−$3.75</span>
      </div>
      <p className="landing-scene-item mt-3 flex items-center justify-center gap-1.5 text-xs font-semibold text-emerald-700" style={{ animationDelay: "1800ms" }}>
        <Icon name="check" className="size-4" /> {t("Recorded. Streak: 5 days")}
      </p>
    </Card>
  ),
  (t) => (
    <Card>
      <div className="flex items-center gap-4">
        <svg aria-hidden="true" viewBox="0 0 80 80" className="size-24 shrink-0 -rotate-90">
          <circle cx="40" cy="40" r="32" fill="none" strokeWidth="9" className="stroke-slate-100" />
          <circle cx="40" cy="40" r="32" fill="none" strokeWidth="9" strokeLinecap="round" pathLength={100} strokeDasharray="100" className="landing-ring stroke-orange-500" />
        </svg>
        <div>
          <p className="text-xs font-medium text-slate-500">{t("Goal")}</p>
          <p className="text-lg font-semibold text-slate-950">{t("New phone")}</p>
          <p className="text-sm text-slate-600">$204 / $300</p>
        </div>
      </div>
      <div className="landing-scene-item mt-5 rounded-2xl bg-orange-50 p-4" style={{ animationDelay: "500ms" }}>
        <p className="text-sm font-semibold text-orange-800">{t("Save $12 a week to reach it by June")}</p>
        <p className="mt-1 text-xs text-orange-700">{t("You are ahead of plan. Keep going!")}</p>
      </div>
    </Card>
  ),
];
