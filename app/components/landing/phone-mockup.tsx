"use client";

import { useEffect, useRef, useState } from "react";
import { useT } from "@/lib/i18n";
import { Icon, type IconName } from "../line-icons";
import { PandaFace } from "../panda";

/** Made-up entries that take turns arriving at the top of the phone’s list. */
const SAMPLE = [
  { icon: "list" as IconName, name: "Iced coffee", account: "Cash", amount: -2.5 },
  { icon: "home" as IconName, name: "Rent · Room 3", account: "ABA", amount: 120 },
  { icon: "send" as IconName, name: "Tuk-tuk", account: "Cash", amount: -1.5 },
  { icon: "wallet" as IconName, name: "Salary", account: "ACLEDA", amount: 450 },
  { icon: "receipt" as IconName, name: "Lunch", account: "Wing", amount: -3.75 },
  { icon: "bolt" as IconName, name: "Electricity", account: "ABA", amount: -18 },
];

const START_BALANCE = 1280.4;
const money = (value: number) => `$${value.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

/**
 * A number that glides to each new value. It starts at its value, so the page the server sends
 * matches the first paint in the browser.
 */
function GlidingNumber({ value, format }: { value: number; format: (value: number) => string }) {
  const [shown, setShown] = useState(value);
  const from = useRef(value);

  useEffect(() => {
    const begin = from.current;
    if (begin === value) return;
    const start = performance.now();
    let frame = 0;
    const tick = (now: number) => {
      const progress = Math.min(1, (now - start) / 700);
      const next = begin + (value - begin) * (1 - Math.pow(1 - progress, 3));
      from.current = next;
      setShown(next);
      if (progress < 1) frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, [value]);

  return <>{format(shown)}</>;
}

/** A phone showing Sansom: the balance, a savings goal filling up, and new entries sliding in every few seconds. */
export function PhoneMockup() {
  const t = useT();
  // How many sample entries have arrived; the newest three show.
  const [count, setCount] = useState(3);

  useEffect(() => {
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const timer = window.setInterval(() => setCount((current) => current + 1), 2800);
    return () => window.clearInterval(timer);
  }, []);

  const shown = [0, 1, 2].map((back) => ({ key: count - 1 - back, ...SAMPLE[(count - 1 - back) % SAMPLE.length] }));
  const balance = START_BALANCE + Array.from({ length: count - 3 }, (_, index) => SAMPLE[(index + 3) % SAMPLE.length].amount).reduce((sum, amount) => sum + amount, 0);

  return (
    <div className="relative mx-auto w-full max-w-[20rem]">
      {/* Floating cards around the phone. */}
      <div aria-hidden="true" className="landing-float absolute -left-14 top-[15.5rem] z-20 hidden w-44 rounded-2xl border border-slate-200 bg-surface p-3 shadow-xl shadow-slate-300/40 sm:block" style={{ animationDelay: "-1.2s" }}>
        <p className="text-[11px] font-medium text-slate-500">{t("Telegram")}</p>
        <p className="mt-1 w-fit rounded-xl rounded-br-sm bg-sky-100 px-2.5 py-1 text-xs font-medium text-sky-800">coffee 2.5</p>
        <p className="mt-1.5 text-xs font-semibold text-emerald-700">✅ {t("Recorded $2.50")}</p>
      </div>
      <div aria-hidden="true" className="landing-float absolute -right-12 top-56 z-20 hidden w-40 rounded-2xl border border-slate-200 bg-surface p-3 shadow-xl shadow-slate-300/40 sm:block">
        <div className="flex items-center gap-2">
          <span className="flex size-7 items-center justify-center rounded-lg bg-amber-50 text-amber-700">
            <Icon name="flame" className="size-4" />
          </span>
          <div>
            <p className="text-sm font-semibold text-slate-900">{t("12 days")}</p>
            <p className="text-[11px] text-slate-500">{t("Recording streak")}</p>
          </div>
        </div>
      </div>
      <div aria-hidden="true" className="landing-float absolute -left-6 bottom-10 z-20 hidden rounded-2xl border border-slate-200 bg-surface px-3 py-2.5 shadow-xl shadow-slate-300/40 sm:block" style={{ animationDelay: "-2.2s" }}>
        <p className="text-[11px] text-slate-500">{t("Rent received")}</p>
        <p className="text-sm font-semibold text-emerald-700">+$120.00</p>
      </div>

      {/* The phone. */}
      <div
        role="img"
        aria-label={t("The Sansom app on a phone, showing a balance, a savings goal and recent spending")}
        className="landing-phone relative rounded-[2.75rem] border-[10px] border-slate-900 bg-slate-50 shadow-2xl shadow-orange-900/20"
      >
        <div aria-hidden="true" className="absolute left-1/2 top-2 z-10 h-5 w-24 -translate-x-1/2 rounded-full bg-slate-900" />
        <div aria-hidden="true" className="overflow-hidden rounded-[2rem] px-4 pb-5 pt-9">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-[11px] text-slate-500">{t("Good morning")}</p>
              <p className="text-sm font-semibold text-slate-900">{t("Total balance")}</p>
            </div>
            <PandaFace happy className="size-9" />
          </div>
          <p className="mt-1 text-3xl font-semibold tracking-tight text-slate-950 tabular-nums">
            <GlidingNumber value={balance} format={money} />
          </p>
          <p className="text-[11px] text-slate-500">≈ {Math.round(balance * 4100).toLocaleString("en-US")} ៛</p>

          <div className="mt-4 rounded-2xl bg-orange-500 p-3 text-white shadow-lg shadow-orange-500/30">
            <div className="flex items-center justify-between text-xs">
              <span className="font-semibold">{t("New phone")}</span>
              <span>68%</span>
            </div>
            <div className="mt-2 h-2 overflow-hidden rounded-full bg-white/30">
              <div className="landing-goal h-full w-[68%] rounded-full bg-white" />
            </div>
            <p className="mt-2 text-[11px] text-white/90">{t("Save $12 a week to reach it by June")}</p>
          </div>

          <div className="mt-4 flex items-end gap-1.5" >
            {[38, 62, 45, 80, 52, 70, 58].map((height, index) => (
              <span
                key={index}
                className="landing-bar flex-1 rounded-t-md bg-orange-200"
                style={{ height: `${height * 0.6}px`, animationDelay: `${index * 90}ms` }}
              />
            ))}
          </div>

          <p className="mt-4 text-xs font-semibold text-slate-700">{t("Latest")}</p>
          <ul className="mt-2 space-y-2">
            {shown.map((entry, index) => (
              <li
                key={entry.key}
                className={`flex items-center gap-2.5 rounded-xl bg-surface p-2 shadow-sm ${index === 0 && count > 3 ? "landing-slide-in" : ""}`}
              >
                <span className="flex size-8 items-center justify-center rounded-lg bg-slate-100 text-slate-600">
                  <Icon name={entry.icon} className="size-4" />
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-xs font-medium text-slate-900">{t(entry.name)}</span>
                  <span className="block text-[11px] text-slate-500">{entry.account}</span>
                </span>
                <span className={`text-xs font-semibold tabular-nums ${entry.amount > 0 ? "text-emerald-700" : "text-rose-700"}`}>
                  {entry.amount > 0 ? "+" : "−"}
                  {money(Math.abs(entry.amount))}
                </span>
              </li>
            ))}
          </ul>
        </div>
      </div>
    </div>
  );
}
