"use client";

import { useEffect, useRef, useState } from "react";
import { useT } from "@/lib/i18n";
import { Icon } from "../line-icons";
import { RENTAL_POINTS, RENTAL_STEPS } from "./content";
import { Reveal, useInView } from "./reveal";
import { SectionHeading } from "./section-heading";

/** A made-up bill for the picture. */
const BILL = [
  { label: "Rent", detail: "", amount: 100 },
  { label: "Water", detail: "5 m³", amount: 2.5 },
  { label: "Electricity", detail: "60 kWh", amount: 15 },
];
const BILL_TOTAL = BILL.reduce((sum, line) => sum + line.amount, 0);
const PAID_PART = 50;
const usd = (value: number) => `$${value.toFixed(2)}`;

/** The rent cycle from rooms to profit. Once on screen it lights up one step after another, and the bill follows along. */
export function RentalsSection() {
  const t = useT();
  const stepsRef = useRef<HTMLOListElement>(null);
  const inView = useInView(stepsRef);
  const [step, setStep] = useState(0);
  const [paused, setPaused] = useState(false);

  useEffect(() => {
    if (!inView || paused || window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const timer = window.setInterval(() => setStep((current) => (current + 1) % RENTAL_STEPS.length), 2400);
    return () => window.clearInterval(timer);
  }, [inView, paused]);

  // What the bill card shows at each step.
  const paid = step >= 5 ? BILL_TOTAL : step >= 3 ? PAID_PART : 0;
  const owed = BILL_TOTAL - paid;

  return (
    <section id="rentals" aria-labelledby="rentals-title" className="landing-anchor relative overflow-hidden py-16 sm:py-24">
      <div aria-hidden="true" className="landing-band absolute inset-0 -z-10" />
      <div className="mx-auto w-full max-w-6xl px-4 sm:px-6">
        <SectionHeading
          id="rentals-title"
          eyebrow="Rentals"
          title="Rent out rooms? Sansom does the sums."
          text="From the meter reading to the profit at the end of the year, every step in one place."
        />

        <div className="mt-14 grid items-start gap-10 lg:grid-cols-[minmax(0,1fr)_22rem] lg:gap-14">
          <ol
            ref={stepsRef}
            className="grid gap-3 sm:grid-cols-2"
            onMouseEnter={() => setPaused(true)}
            onMouseLeave={() => setPaused(false)}
          >
            {RENTAL_STEPS.map((item, index) => {
              const active = index === step;
              const done = index < step;
              return (
                <Reveal as="li" key={item.title} delay={index * 80}>
                  <button
                    type="button"
                    onClick={() => setStep(index)}
                    aria-pressed={active}
                    className={`landing-step relative flex h-full w-full items-start gap-3.5 rounded-2xl border p-4 text-left transition duration-300 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-orange-400 ${
                      active
                        ? "border-orange-300 bg-surface shadow-lg shadow-orange-200/50"
                        : "border-slate-200 bg-surface/70 hover:border-orange-200"
                    }`}
                  >
                    <span
                      className={`flex size-10 shrink-0 items-center justify-center rounded-xl transition-colors duration-300 ${
                        active ? "bg-orange-500 text-white" : done ? "bg-emerald-100 text-emerald-700" : "bg-slate-100 text-slate-500"
                      }`}
                    >
                      {done ? <Icon name="check" className="size-5" /> : <Icon name={item.icon} className="size-5" />}
                    </span>
                    <span>
                      <span className="block text-xs font-semibold text-slate-400">{t("Step {number}", { number: index + 1 })}</span>
                      <span className="block font-semibold text-slate-950">{t(item.title)}</span>
                      <span className="mt-1 block text-sm leading-6 text-slate-600">{t(item.text)}</span>
                    </span>
                    {active && <span aria-hidden="true" className="landing-step-timer absolute inset-x-4 bottom-0 h-0.5 origin-left rounded-full bg-orange-400" data-paused={paused || undefined} />}
                  </button>
                </Reveal>
              );
            })}
          </ol>

          <Reveal from="zoom" className="lg:sticky lg:top-24">
            <div className="rounded-3xl border border-slate-200 bg-surface p-5 shadow-xl shadow-slate-200/60">
              <div className="flex items-start justify-between gap-3">
                <div>
                  <p className="text-xs font-semibold uppercase tracking-wider text-slate-400">{step >= 4 ? t("Receipt") : t("Bill")}</p>
                  <p className="mt-1 text-lg font-semibold text-slate-950">{t("Room 3 · January")}</p>
                  <p className="text-sm text-slate-500">{t("Riverside Rooms")}</p>
                </div>
                <span
                  className={`rounded-full px-2.5 py-1 text-xs font-semibold transition-colors duration-300 ${
                    owed === 0 ? "bg-emerald-100 text-emerald-800" : paid > 0 ? "bg-amber-50 text-amber-800" : "bg-slate-100 text-slate-600"
                  }`}
                >
                  {owed === 0 ? t("Paid in full") : paid > 0 ? t("Part paid") : t("Unpaid")}
                </span>
              </div>

              <dl className="mt-5 space-y-2.5 text-sm">
                {BILL.map((line, index) => (
                  <div
                    key={line.label}
                    className={`flex justify-between gap-3 transition duration-500 ${step >= 1 || index === 0 ? "opacity-100" : "opacity-30"}`}
                  >
                    <dt className="text-slate-600">
                      {t(line.label)} {line.detail && <span className="text-slate-400">· {line.detail}</span>}
                    </dt>
                    <dd className="font-medium tabular-nums text-slate-900">{usd(line.amount)}</dd>
                  </div>
                ))}
                <div className="flex justify-between gap-3 border-t border-dashed border-slate-200 pt-2.5 text-base font-semibold">
                  <dt className="text-slate-900">{t("Total")}</dt>
                  <dd className="tabular-nums text-slate-950">{usd(BILL_TOTAL)}</dd>
                </div>
              </dl>

              <div className="mt-4 h-2 overflow-hidden rounded-full bg-slate-100">
                <div className="h-full rounded-full bg-emerald-600 transition-[width] duration-700 ease-out" style={{ width: `${(paid / BILL_TOTAL) * 100}%` }} />
              </div>
              <p className="mt-2 flex justify-between text-xs text-slate-500">
                <span>{t("Paid {amount}", { amount: usd(paid) })}</span>
                <span className={owed > 0 ? "font-semibold text-rose-700" : "font-semibold text-emerald-700"}>
                  {owed > 0 ? t("Owes {amount}", { amount: usd(owed) }) : "🎉 " + t("Thank you!")}
                </span>
              </p>

              <div className={`mt-4 flex items-center gap-3 rounded-2xl bg-slate-50 p-3 transition duration-500 ${step >= 2 && owed > 0 ? "opacity-100" : "opacity-40"}`}>
                <span className="flex size-14 shrink-0 items-center justify-center rounded-xl border border-slate-200 bg-surface text-slate-800">
                  <Icon name="qr" className="size-9" />
                </span>
                <p className="text-xs leading-5 text-slate-600">{t("Your own payment QR goes on every bill, so tenants can pay straight away.")}</p>
              </div>

              {step === 5 && (
                <div className="landing-pop mt-4 grid grid-cols-3 gap-2 text-center">
                  {[
                    ["Rent in", "$1,240", "text-emerald-700"],
                    ["Costs", "$186", "text-rose-700"],
                    ["Profit", "$1,054", "text-slate-950"],
                  ].map(([label, value, tone]) => (
                    <div key={label} className="rounded-xl bg-slate-50 p-2">
                      <p className="text-[11px] text-slate-500">{t(label)}</p>
                      <p className={`text-sm font-semibold tabular-nums ${tone}`}>{value}</p>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </Reveal>
        </div>

        <ul className="mt-10 grid gap-3 sm:grid-cols-3">
          {RENTAL_POINTS.map((point, index) => (
            <Reveal as="li" key={point} delay={index * 100} className="flex items-start gap-2.5 rounded-2xl border border-slate-200 bg-surface/80 p-4 text-sm text-slate-700">
              <span className="mt-0.5 flex size-5 shrink-0 items-center justify-center rounded-full bg-orange-100 text-orange-700">
                <Icon name="check" className="size-3.5" />
              </span>
              {t(point)}
            </Reveal>
          ))}
        </ul>
      </div>
    </section>
  );
}
