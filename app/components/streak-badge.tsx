"use client";

import { useEffect, useState } from "react";
import { localDateKey } from "@/lib/dates";
import { useT } from "@/lib/i18n";
import { KM_DAY_INITIALS, showingKhmer } from "@/lib/language";
import { STREAK_MILESTONES, type Streak } from "@/lib/streak";
import { ConfettiBurst } from "./panda";

const CHEER_KEY = "sansom_streak_cheer";
const EN_DAY_INITIALS = ["S", "M", "T", "W", "T", "F", "S"];

/** The milestone cheered last, so a reload does not cheer it again. */
function lastCheered(): string | null {
  try {
    return localStorage.getItem(CHEER_KEY);
  } catch {
    return null;
  }
}

/** Days in a row with something recorded, with the last week as dots. */
export function StreakBadge({ streak }: { streak: Streak }) {
  const t = useT();
  const count = streak.current;
  const milestone = streak.recordedToday && STREAK_MILESTONES.includes(count);
  const cheerKey = milestone ? `${localDateKey()}:${count}` : null;
  // Read once: a milestone reached while the page is open is still cheered.
  const [cheeredBefore] = useState(() => (typeof window === "undefined" ? null : lastCheered()));
  const [finished, setFinished] = useState<string | null>(null);
  const cheer = cheerKey !== null && cheerKey !== cheeredBefore && cheerKey !== finished;

  useEffect(() => {
    if (!cheer || !cheerKey) return;
    try {
      localStorage.setItem(CHEER_KEY, cheerKey);
    } catch {
      // Private browsing: it may cheer again next time, which is harmless.
    }
    const timer = window.setTimeout(() => setFinished(cheerKey), 2400);
    return () => window.clearTimeout(timer);
  }, [cheer, cheerKey]);

  const hint = streak.recordedToday
    ? milestone
      ? t("{count} days in a row! 🎉", { count })
      : t("Done for today. See you tomorrow!")
    : streak.current > 0
      ? t("Record one today to keep your streak")
      : t("Record one today to start a streak");
  const label = t(streak.current === 1 ? "{count} day" : "{count} days", { count: streak.current });

  return (
    <div
      data-tint="peach"
      className={`tint-card relative flex items-center gap-3 rounded-2xl border px-3.5 py-2 shadow-sm ${
        streak.recordedToday ? "border-orange-200 bg-orange-50/70" : "border-slate-200 bg-surface"
      }`}
      title={t("Best streak: {count} days", { count: streak.best })}
    >
      {cheer && <ConfettiBurst />}
      <span
        aria-hidden="true"
        className={`text-2xl leading-none ${streak.recordedToday ? "" : "opacity-40 grayscale"}`}
      >
        🔥
      </span>
      <div className="min-w-0">
        <p className="flex items-baseline gap-1.5">
          <span className="text-lg font-bold tabular-nums text-slate-900">{label}</span>
          <span className="text-xs text-slate-500">{t("streak")}</span>
        </p>
        <p className="text-xs text-slate-500">{hint}</p>
      </div>
      <ol aria-label={t("The last 7 days")} className="ml-1 flex gap-1">
        {streak.week.map(({ date, recorded }, index) => {
          const today = index === streak.week.length - 1;
          return (
            <li key={localDateKey(date)} className="flex flex-col items-center gap-0.5">
              <span
                aria-label={recorded ? t("Recorded") : t("Not recorded")}
                className={`block size-3 rounded-full ${
                  recorded ? "bg-orange-500" : today ? "border-2 border-dashed border-orange-300" : "bg-slate-200"
                }`}
              />
              <span aria-hidden="true" className={`text-[10px] leading-none ${today ? "font-semibold text-orange-700" : "text-slate-400"}`}>
                {(showingKhmer() ? KM_DAY_INITIALS : EN_DAY_INITIALS)[date.getDay()]}
              </span>
            </li>
          );
        })}
      </ol>
    </div>
  );
}
