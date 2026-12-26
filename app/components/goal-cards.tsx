"use client";

import { useState } from "react";
import type { Goal } from "@/lib/api";
import { localDateKey, parseRecordDate } from "@/lib/dates";
import { PandaEmpty } from "./panda";
import { goalMoney, SavingPlanDialog } from "./saving-plan";
import { useT, type Translate } from "@/lib/i18n";
import { formatDate } from "@/lib/language";
import { recordTint } from "@/lib/tints";

const focusRing = "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-orange-400";

function timeLeft(goal: Goal, t: Translate): string {
  if (!goal.target_date) return t("No target date");
  const date = parseRecordDate(goal.target_date);
  const days = Math.round((date.getTime() - parseRecordDate(localDateKey()).getTime()) / 86_400_000);
  const when = formatDate(date, { month: "short", day: "numeric", year: "numeric" });
  if (days < 0) return t("Was due {date}", { date: when });
  if (days === 0) return t("Due today, {date}", { date: when });
  return t(days === 1 ? "By {date} · {days} day left" : "By {date} · {days} days left", { date: when, days });
}

function GoalCard({ goal, onPlan, onEdit, onDelete }: { goal: Goal; onPlan: () => void; onEdit: () => void; onDelete: () => void }) {
  const t = useT();
  const target = Number(goal.target_amount) || 0;
  const saved = Number(goal.current_amount) || 0;
  const progress = target > 0 ? Math.min(100, (saved / target) * 100) : 0;
  const reached = target > 0 && saved >= target;
  const color = /^#[0-9a-f]{6}$/i.test(goal.color ?? "") ? goal.color! : "#f97316";

  return (
    <article aria-label={goal.name} data-tint={recordTint(goal.id)} className="flex flex-col gap-4 rounded-2xl border border-slate-200 bg-surface p-5 shadow-sm">
      <header className="flex items-center gap-3">
        <span aria-hidden="true" className="flex size-11 shrink-0 items-center justify-center rounded-xl text-xl" style={{ backgroundColor: `${color}1f` }}>
          {reached ? "🏆" : "🎯"}
        </span>
        <div className="min-w-0 flex-1">
          <h3 className="truncate font-semibold text-slate-950">{goal.name}</h3>
          <p className="truncate text-xs capitalize text-slate-500">{[t(goal.status), goal.account?.name, goal.reminder_mode === "daily" ? t("daily reminders") : null].filter(Boolean).join(" · ")}</p>
        </div>
        <div className="flex shrink-0 gap-0.5">
          <button type="button" onClick={onEdit} aria-label={t("Edit {name}", { name: goal.name })} title={t("Edit")} className={`flex size-9 items-center justify-center rounded-lg text-slate-500 transition hover:bg-slate-100 hover:text-slate-900 ${focusRing}`}>
            <svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" className="size-4.5"><path d="M4 20h4L19 9l-4-4L4 16zM13 7l4 4" /></svg>
          </button>
          <button type="button" onClick={onDelete} aria-label={t("Delete {name}", { name: goal.name })} title={t("Delete")} className={`flex size-9 items-center justify-center rounded-lg text-slate-500 transition hover:bg-red-50 hover:text-red-600 ${focusRing}`}>
            <svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" className="size-4.5"><path d="M5 7h14M10 7V4h4v3M7 7l1 13h8l1-13" /></svg>
          </button>
        </div>
      </header>

      <div>
        <p className="flex flex-wrap items-baseline gap-x-2">
          <span className="text-3xl font-semibold tracking-tight tabular-nums text-slate-950">{goalMoney(saved, goal.currency)}</span>
          <span className="text-sm text-slate-500">{t("of {amount}", { amount: goalMoney(target, goal.currency) })}</span>
        </p>
        <div className="mt-3 h-2 overflow-hidden rounded-full bg-slate-100" role="progressbar" aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(progress)} aria-label={`${goal.name} saved`}>
          <div className="bar-grow h-full rounded-full" style={{ width: `${progress}%`, backgroundColor: color }} />
        </div>
        <p className="mt-2 flex justify-between gap-2 text-xs text-slate-500">
          <span>{timeLeft(goal, t)}</span>
          <span className="font-medium tabular-nums">{Math.floor(progress)}%</span>
        </p>
      </div>

      {goal.description && <p className="line-clamp-2 text-sm text-slate-600">{goal.description}</p>}

      <button
        type="button"
        onClick={onPlan}
        className={`mt-auto rounded-xl px-4 py-2.5 text-sm font-semibold transition ${focusRing} ${
          goal.plan_frequency ? "bg-orange-50 text-orange-800 hover:bg-orange-100" : "bg-orange-500 text-white hover:bg-orange-600"
        }`}
      >
        {goal.plan_frequency ? t("Open saving plan") : reached ? t("Goal reached") : t("Make a saving plan")}
      </button>
    </article>
  );
}

/** Every goal as a card with its progress, and a saving plan to reach it. */
export function GoalCards({
  goals,
  onEdit,
  onDelete,
  onChanged,
}: {
  goals: Goal[];
  onEdit: (goalId: number) => void;
  onDelete: (goalId: number) => void;
  onChanged: () => void;
}) {
  const t = useT();
  const [planFor, setPlanFor] = useState<Goal | null>(null);

  return (
    <>
      {goals.length === 0 ? (
        <PandaEmpty title={t("No goals yet")} className="rounded-2xl border border-dashed border-slate-300 p-8">
          {t("Add one, then make a plan to reach it.")}
        </PandaEmpty>
      ) : (
        <div className="grid grid-cols-[repeat(auto-fill,minmax(min(100%,19rem),1fr))] gap-4">
          {goals.map((goal) => (
            <GoalCard key={goal.id} goal={goal} onPlan={() => setPlanFor(goal)} onEdit={() => onEdit(goal.id)} onDelete={() => onDelete(goal.id)} />
          ))}
        </div>
      )}
      {planFor && <SavingPlanDialog goal={planFor} onClose={() => setPlanFor(null)} onChanged={onChanged} />}
    </>
  );
}
