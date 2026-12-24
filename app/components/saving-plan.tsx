"use client";

import { useEffect, useMemo, useState } from "react";
import {
  ApiError,
  financialAccountsApi,
  goalContributionsApi,
  savingPlansApi,
  type Currency,
  type FinancialAccount,
  type Goal,
  type GoalPlanStep,
  type SavingPlan,
  type SavingPlanFrequency,
} from "@/lib/api";
import { formatAccountMoney } from "@/lib/accounts";
import { localDateKey, parseRecordDate } from "@/lib/dates";
import { DateField } from "./date-field";
import { Skeleton } from "./motion";
import { PandaLoader } from "./panda-loader";
import { useT } from "@/lib/i18n";
import { formatDate } from "@/lib/language";

type Frequency = Exclude<SavingPlanFrequency, "recommended">;

const focusRing = "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-orange-400";
const HEXAGON = "polygon(50% 0, 100% 25%, 100% 75%, 50% 100%, 0 75%, 0 25%)";
const FREQUENCY_TEXT: Record<Frequency, { label: string; each: string; unit: string }> = {
  daily: { label: "Every day", each: "a day", unit: "day" },
  weekly: { label: "Every week", each: "a week", unit: "week" },
  monthly: { label: "Every month", each: "a month", unit: "month" },
};

/** Such as $5, $2.50 or ៛40K: short enough for a step. */
export function goalMoney(amount: number, currency?: Currency | null, short = false): string {
  const decimals = currency?.decimal_places ?? 2;
  const compact = short && Math.abs(amount) >= 10_000;
  const text = amount.toLocaleString(undefined, {
    notation: compact ? "compact" : "standard",
    minimumFractionDigits: compact || Number.isInteger(amount) ? 0 : decimals,
    maximumFractionDigits: compact ? 1 : decimals,
  });
  return `${currency?.symbol || `${currency?.code ?? ""} `}${text}`;
}

function shortDate(value: string): string {
  return formatDate(parseRecordDate(value), { month: "short", day: "numeric" });
}

function longDate(value: string): string {
  return formatDate(parseRecordDate(value), { month: "long", day: "numeric", year: "numeric" });
}

/** Days from today to the date, counting both, as the plan does. */
function daysUntil(dateKey: string, today: string): number {
  const ms = parseRecordDate(dateKey).getTime() - parseRecordDate(today).getTime();
  return Math.round(ms / 86_400_000) + 1;
}

/** The same choice the server makes, to explain it before the plan is made. */
function recommendFor(days: number): Frequency {
  return days <= 60 ? "daily" : days <= 420 ? "weekly" : "monthly";
}

/** Roughly how many steps a plan will have, to preview it. */
function estimateSteps(days: number, frequency: Frequency, left: number, currency?: Currency | null): number {
  const count = frequency === "daily" ? days : frequency === "weekly" ? Math.floor((days - 1) / 7) + 1 : Math.floor((days - 1) / 30.44) + 1;
  const smallest = (currency?.decimal_places ?? 2) > 0 ? 1 : 100;
  return Math.max(1, Math.min(count, 400, Math.floor(left / smallest)));
}

function errorText(error: unknown, fallback: string): string {
  if (error instanceof ApiError) {
    const messages = Object.values(error.errors ?? {}).flat();
    return messages.length ? messages.join(" ") : error.message;
  }
  return fallback;
}

function PlanSetup({
  goal,
  plan,
  busy,
  onMake,
  onCancel,
}: {
  goal: Goal;
  plan: SavingPlan | null;
  busy: boolean;
  onMake: (input: { frequency: SavingPlanFrequency; target_amount: number; target_date: string }) => void;
  onCancel?: () => void;
}) {
  const t = useT();
  const today = localDateKey();
  const currency = goal.currency;
  const [amount, setAmount] = useState(String(Number(goal.target_amount) || ""));
  const [date, setDate] = useState(goal.target_date ? goal.target_date.slice(0, 10) : "");
  const [frequency, setFrequency] = useState<SavingPlanFrequency>(goal.plan_frequency ?? "recommended");
  const saved = Number(goal.current_amount) || 0;
  const target = Number(amount) || 0;
  const left = Math.max(0, target - saved);
  const days = date && date >= today ? daysUntil(date, today) : 0;
  const recommended = recommendFor(days);
  const chosen = frequency === "recommended" ? recommended : frequency;
  const steps = days > 0 && left > 0 ? estimateSteps(days, chosen, left, currency) : 0;
  const savedSteps = plan?.steps.filter((step) => step.goal_contribution_id !== null).length ?? 0;
  const problem =
    target <= 0 ? "Enter how much you want to save."
      : !date ? "Choose the date you want to reach it by."
        : date < today ? "Choose a date from today on."
          : left <= 0 ? "You have already saved enough for this target."
            : null;

  return (
    <form
      onSubmit={(event) => {
        event.preventDefault();
        if (!problem) onMake({ frequency, target_amount: target, target_date: date });
      }}
      className="space-y-5"
    >
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <label className="text-sm font-semibold text-slate-700">
          {t("I want to save")}
          <span className="mt-1.5 flex items-center rounded-lg border border-slate-200 bg-surface focus-within:ring-2 focus-within:ring-orange-400">
            <span className="pl-3 text-slate-500">{currency?.symbol || currency?.code}</span>
            <input
              type="number"
              min="0"
              step="any"
              inputMode="decimal"
              value={amount}
              onChange={(event) => setAmount(event.target.value)}
              className="w-full rounded-lg bg-transparent px-2 py-2.5 font-normal text-slate-900 outline-none"
            />
          </span>
        </label>
        <label className="text-sm font-semibold text-slate-700">
          {t("By")}
          <DateField value={date} onChange={setDate} className="mt-1.5" inputClassName="block w-full rounded-lg border border-slate-200 bg-surface px-3 py-2.5 font-normal text-slate-900" />
        </label>
      </div>

      {saved > 0 && target > 0 && (
        <p className="text-sm text-slate-600">
          {t("You have saved {saved} already, so the plan covers the {left} left.", { saved: goalMoney(saved, currency), left: goalMoney(left, currency) })}
          {savedSteps > 0 && ` ${t(savedSteps === 1 ? "The {count} step you saved stays as it is." : "The {count} steps you saved stay as they are.", { count: savedSteps })}`}
        </p>
      )}

      <fieldset>
        <legend className="text-sm font-semibold text-slate-700">{t("How often")}</legend>
        <div className="mt-1.5 grid grid-cols-2 gap-2 sm:grid-cols-4">
          {(["recommended", "daily", "weekly", "monthly"] as const).map((value) => (
            <label
              key={value}
              className={`cursor-pointer rounded-xl border px-3 py-2.5 text-sm transition has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-orange-400 ${
                frequency === value ? "border-orange-400 bg-orange-50 text-orange-900" : "border-slate-200 text-slate-700 hover:bg-slate-50"
              }`}
            >
              <input type="radio" name="frequency" value={value} checked={frequency === value} onChange={() => setFrequency(value)} className="sr-only" />
              <span className="block font-semibold">{value === "recommended" ? t("Recommended") : t(FREQUENCY_TEXT[value].label)}</span>
              {value === "recommended" && days > 0 && (
                <span className="block text-xs text-slate-500">{t(days === 1 ? "{frequency} for {days} day" : "{frequency} for {days} days", { frequency: t(FREQUENCY_TEXT[recommended].label).toLowerCase(), days })}</span>
              )}
            </label>
          ))}
        </div>
      </fieldset>

      <p role="status" className={`rounded-xl px-4 py-3 text-sm ${problem ? "bg-slate-50 text-slate-600" : "bg-orange-50 text-orange-950"}`}>
        {problem ? t(problem) : t(
          "{about}, {each}, of around {amount} each. The amounts change from step to step and start a little smaller, and together they make exactly {total} by {date}.",
          {
            about: t(steps === 1 ? "About {steps} step" : "About {steps} steps", { steps }),
            each: t(`one ${FREQUENCY_TEXT[chosen].each}`),
            amount: goalMoney(Math.round(left / steps), currency),
            total: goalMoney(left, currency),
            date: longDate(date),
          },
        )}
      </p>

      <div className="flex flex-wrap justify-end gap-3">
        {onCancel && (
          <button type="button" onClick={onCancel} className={`rounded-lg border border-slate-200 px-4 py-2.5 text-sm font-semibold text-slate-700 hover:bg-slate-50 ${focusRing}`}>
            {t("Back to plan")}
          </button>
        )}
        <button type="submit" disabled={busy || problem !== null} className={`rounded-lg bg-orange-500 px-4 py-2.5 text-sm font-semibold text-white hover:bg-orange-600 disabled:cursor-not-allowed disabled:opacity-50 ${focusRing}`}>
          {busy ? t("Making your plan…") : plan?.steps.length ? t("Make a new plan") : t("Make my plan")}
        </button>
      </div>
    </form>
  );
}

function Hexagon({
  step,
  currency,
  today,
  selected,
  onSelect,
}: {
  step: GoalPlanStep;
  currency?: Currency | null;
  today: string;
  selected: boolean;
  onSelect: () => void;
}) {
  const t = useT();
  const saved = step.goal_contribution_id !== null;
  const due = !saved && step.due_date <= today;
  const isToday = step.due_date === today;
  const amount = goalMoney(Number(step.amount), currency, true);
  const edge = selected ? "bg-orange-600" : saved ? "bg-orange-500" : due ? "bg-amber-400" : "bg-slate-300";
  const fill = saved ? "bg-orange-500 text-white" : due ? "bg-amber-50 text-amber-950" : "bg-surface text-slate-800";

  return (
    <button
      type="button"
      onClick={onSelect}
      aria-pressed={selected}
      aria-label={t(saved ? "{amount} for {date}, saved" : due ? "{amount} for {date}, due" : "{amount} for {date}", { amount, date: longDate(step.due_date) })}
      className={`group relative mx-auto block aspect-[866/1000] w-full max-w-[5.5rem] transition hover:-translate-y-0.5 ${focusRing} focus-visible:rounded-lg`}
    >
      <span aria-hidden="true" className={`absolute inset-0 ${edge}`} style={{ clipPath: HEXAGON }} />
      <span
        aria-hidden="true"
        className={`absolute flex flex-col items-center justify-center leading-tight ${selected ? "inset-[3px]" : "inset-[1.5px]"} ${fill}`}
        style={{ clipPath: HEXAGON }}
      >
        {saved && (
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" className="size-3.5">
            <path d="m5 12 4.5 4.5L19 7" />
          </svg>
        )}
        <span className="text-[0.95rem] font-bold tabular-nums sm:text-base">{amount}</span>
        <span className={`text-[0.65rem] font-medium ${saved ? "text-orange-100" : "text-slate-500"}`}>{isToday ? t("Today") : shortDate(step.due_date)}</span>
      </span>
    </button>
  );
}

function Tracker({
  plan,
  accounts,
  busy,
  from,
  onFromChange,
  onSave,
  onUndo,
}: {
  plan: SavingPlan;
  accounts: FinancialAccount[];
  busy: boolean;
  /** The account the money comes from, or "" for new money. */
  from: string;
  onFromChange: (accountId: string) => void;
  onSave: (step: GoalPlanStep, fromAccountId: number | null) => void;
  onUndo: (step: GoalPlanStep) => void;
}) {
  const t = useT();
  const { goal, steps } = plan;
  const currency = goal.currency;
  const today = localDateKey();
  const firstOpen = steps.find((step) => step.goal_contribution_id === null);
  const [selectedId, setSelectedId] = useState<number | null>(firstOpen?.id ?? null);
  const selected = steps.find((step) => step.id === selectedId) ?? firstOpen ?? null;
  const savedSteps = steps.filter((step) => step.goal_contribution_id !== null);
  const behind = steps
    .filter((step) => step.goal_contribution_id === null && step.due_date < today)
    .reduce((sum, step) => sum + Number(step.amount), 0);
  const target = Number(goal.target_amount);
  const saved = Number(goal.current_amount);
  const progress = target > 0 ? Math.min(100, (saved / target) * 100) : 0;
  const sources = accounts.filter((account) => account.id !== goal.account_id && account.is_active);

  return (
    <div className="space-y-4">
      <section aria-label={t("Saving challenge")} className="rounded-2xl border border-orange-200 bg-gradient-to-b from-orange-50 to-surface p-3 sm:p-6">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div>
            <p className="text-xs font-semibold uppercase tracking-[0.16em] text-orange-700">{t("Savings challenge tracker")}</p>
            <h4 className="mt-1 text-xl font-bold text-slate-950">{goal.name}</h4>
          </div>
          <p className="text-sm text-slate-600 sm:text-right">
            <span className="block text-lg font-bold tabular-nums text-slate-950">
              {goalMoney(saved, currency)} <span className="text-sm font-medium text-slate-500">{t("of {amount}", { amount: goalMoney(target, currency) })}</span>
            </span>
            {t("{saved} of {total} steps saved", { saved: savedSteps.length, total: steps.length })}
          </p>
        </div>
        <div className="mt-3 h-2 overflow-hidden rounded-full bg-orange-100" role="progressbar" aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(progress)} aria-label={t("Saved so far")}>
          <div className="bar-grow h-full rounded-full bg-orange-500 transition-[width]" style={{ width: `${progress}%` }} />
        </div>
        {behind > 0 && (
          <p className="mt-3 text-sm text-amber-900">
            {t("{amount} from earlier days is still waiting. The amber steps show which.", { amount: goalMoney(behind, currency) })}
          </p>
        )}

        <div className="mt-5 grid grid-cols-4 gap-x-1.5 gap-y-1 sm:gap-x-2 pb-[2.75rem] sm:grid-cols-6 lg:grid-cols-8 [&>*:nth-child(even)]:translate-y-1/2">
          {steps.map((step) => (
            <Hexagon key={step.id} step={step} currency={currency} today={today} selected={selected?.id === step.id} onSelect={() => setSelectedId(step.id)} />
          ))}
        </div>

        <p className="mt-2 text-right text-sm font-bold uppercase tracking-wider text-orange-800">{t("Save {amount}", { amount: goalMoney(target, currency) })}</p>
      </section>

      {selected && (
        <div className="sticky bottom-0 flex flex-col gap-3 rounded-2xl border border-slate-200 bg-surface p-3 shadow-lg shadow-black/5 sm:flex-row sm:items-center sm:p-4">
          <div className="min-w-0 sm:flex-1">
            <p className="font-semibold text-slate-950">
              {goalMoney(Number(selected.amount), currency)} · {selected.due_date === today ? "today" : longDate(selected.due_date)}
            </p>
            <p className="text-sm text-slate-500">
              {selected.goal_contribution_id !== null
                ? t("Saved. Undo it if it was a mistake: the money goes back.")
                : goal.account
                  ? t("Goes into {name}.", { name: goal.account.name })
                  : t("Recorded on the goal.")}
            </p>
          </div>
          {selected.goal_contribution_id !== null ? (
            <button type="button" disabled={busy} onClick={() => onUndo(selected)} className={`rounded-lg border border-slate-200 px-4 py-2.5 text-sm font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-50 ${focusRing}`}>
              {busy ? t("Undoing…") : t("Undo")}
            </button>
          ) : (
            <div className="flex items-end gap-2">
              {goal.account_id !== null && (
                <label className="min-w-0 flex-1 text-xs font-semibold text-slate-600 sm:flex-none">
                  {t("Money from")}
                  <select value={from} onChange={(event) => onFromChange(event.target.value)} className="mt-1 block w-full rounded-lg border border-slate-200 bg-surface px-2.5 py-2 text-sm font-normal text-slate-900 sm:w-52">
                    <option value="">{t("New money")}</option>
                    {sources.map((account) => (
                      <option key={account.id} value={account.id}>
                        {account.name}
                        {typeof account.current_balance === "number" ? ` · ${formatAccountMoney(account.current_balance, account)}` : ""}
                      </option>
                    ))}
                  </select>
                </label>
              )}
              <button
                type="button"
                disabled={busy}
                onClick={() => onSave(selected, from ? Number(from) : null)}
                className={`shrink-0 rounded-lg bg-orange-500 px-4 py-2.5 text-sm font-semibold text-white hover:bg-orange-600 disabled:opacity-50 ${focusRing} ${goal.account_id === null ? "w-full sm:w-auto" : ""}`}
              >
                {busy ? t("Saving…") : t("Save {amount}", { amount: goalMoney(Number(selected.amount), currency) })}
              </button>
            </div>
          )}
        </div>
      )}
    </div>
  );
}

/** The back of the card: every amount saved to the goal and the balance after it. */
function BudgetSheet({ goal }: { goal: Goal }) {
  const t = useT();
  const currency = goal.currency;
  const contributions = goal.contributions ?? [];
  const fromContributions = contributions.reduce((sum, item) => sum + Number(item.amount), 0);
  const before = Math.round((Number(goal.current_amount) - fromContributions) * 10_000) / 10_000;
  const entries = [
    ...(before !== 0 ? [{ key: "before", date: "", description: t("Saved before"), amount: before }] : []),
    ...contributions.map((item) => ({ key: String(item.id), date: item.contribution_date, description: item.notes || t("Saved"), amount: Number(item.amount) })),
  ];
  const rows = entries.map((entry, index) => ({
    ...entry,
    balance: entries.slice(0, index + 1).reduce((sum, { amount }) => sum + amount, 0),
  }));

  return (
    <section aria-label={t("Budget sheet")} className="rounded-2xl border border-orange-200 bg-orange-50/60 p-3 sm:p-6">
      <h4 className="text-center text-lg font-bold uppercase tracking-wide text-slate-950 sm:text-xl">{t("Budget sheet")}</h4>
      <p className="text-center text-sm text-slate-600">{goal.name} · {t("savings challenge tracker")}</p>
      <div className="mt-4 relative overflow-x-auto rounded-xl border border-slate-300 bg-surface">
        <table className="w-full text-xs sm:text-sm [&_td]:px-2 [&_td]:py-2 [&_th]:px-2 [&_th]:py-2 sm:[&_td]:px-3 sm:[&_th]:px-3">
          <thead>
            <tr className="border-b border-slate-300 text-left text-xs text-slate-600">
              <th className="font-semibold">{t("Date")}</th>
              <th className="border-l border-slate-200 font-semibold">{t("Description")}</th>
              <th className="border-l border-slate-200 text-right font-semibold"><span className="sm:hidden">+/−</span><span className="hidden sm:inline">{t("+/− Amount")}</span></th>
              <th className="border-l border-slate-200 text-right font-semibold">{t("Balance")}</th>
            </tr>
          </thead>
          <tbody>
            {rows.length === 0 ? (
              <tr>
                <td colSpan={4} className="py-6 text-center text-slate-500">{t("Nothing saved yet. Save your first step on the tracker.")}</td>
              </tr>
            ) : (
              rows.map((row) => (
                <tr key={row.key} className="border-b border-slate-200 last:border-0">
                  <td className="whitespace-nowrap text-slate-600">{row.date ? shortDate(row.date) : "—"}</td>
                  <td className="break-words border-l border-slate-200 text-slate-800">{row.description}</td>
                  <td className={`border-l border-slate-200 text-right font-medium tabular-nums ${row.amount < 0 ? "text-red-600" : "text-emerald-700"}`}>
                    {row.amount < 0 ? "−" : "+"}
                    {goalMoney(Math.abs(row.amount), currency)}
                  </td>
                  <td className="border-l border-slate-200 text-right font-semibold tabular-nums text-slate-900">{goalMoney(row.balance, currency)}</td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>
    </section>
  );
}

/** Make a plan for a goal, tick off its steps as money is saved, and see what was saved. */
export function SavingPlanDialog({ goal: start, onClose, onChanged }: { goal: Goal; onClose: () => void; onChanged: () => void }) {
  const t = useT();
  const [plan, setPlan] = useState<SavingPlan | null>(null);
  const [accounts, setAccounts] = useState<FinancialAccount[]>([]);
  const [view, setView] = useState<"setup" | "tracker" | "sheet">("tracker");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [from, setFrom] = useState("");
  const goal = plan?.goal ?? start;

  useEffect(() => {
    let active = true;
    savingPlansApi
      .get(start.id)
      .then((loaded) => {
        if (!active) return;
        setPlan(loaded);
        if (loaded.steps.length === 0) setView("setup");
      })
      .catch((caught: unknown) => active && setError(errorText(caught, "Could not load this plan.")));
    financialAccountsApi.list().then((list) => active && setAccounts(list)).catch(() => undefined);
    return () => {
      active = false;
    };
  }, [start.id]);

  async function run(action: () => Promise<SavingPlan>, nextView?: "tracker") {
    setBusy(true);
    setError(null);
    try {
      setPlan(await action());
      if (nextView) setView(nextView);
      onChanged();
    } catch (caught) {
      setError(errorText(caught, "Something went wrong. Try again."));
    } finally {
      setBusy(false);
    }
  }

  const make = (input: { frequency: SavingPlanFrequency; target_amount: number; target_date: string }) =>
    run(() => savingPlansApi.make(goal.id, input), "tracker");
  const save = (step: GoalPlanStep, fromAccountId: number | null) =>
    run(async () => {
      await savingPlansApi.saveStep(step, localDateKey(), fromAccountId);
      return savingPlansApi.get(goal.id);
    });
  const undo = (step: GoalPlanStep) =>
    run(async () => {
      if (step.goal_contribution_id !== null) await goalContributionsApi.remove(step.goal_contribution_id);
      return savingPlansApi.get(goal.id);
    });
  const removePlan = () => {
    if (!window.confirm(t("Remove the steps you have not saved yet? What you saved stays."))) return;
    void run(async () => {
      await savingPlansApi.remove(goal.id);
      return savingPlansApi.get(goal.id);
    }).then(() => setView("setup"));
  };

  const hasSteps = (plan?.steps.length ?? 0) > 0;
  const tabs = useMemo(() => [
    { id: "tracker" as const, label: "Tracker" },
    { id: "sheet" as const, label: "Budget sheet" },
  ], []);

  return (
    <div className="fixed inset-0 z-40 flex items-center justify-center p-2 sm:p-4" onKeyDown={(event) => event.key === "Escape" && !busy && onClose()}>
      <button type="button" aria-label={t("Close saving plan")} disabled={busy} onClick={onClose} className="absolute inset-0 bg-black/50" />
      <section role="dialog" aria-modal="true" aria-labelledby="saving-plan-title" className="relative z-10 max-h-[calc(100dvh-1rem)] w-full max-w-4xl overflow-y-auto rounded-2xl bg-surface p-4 shadow-2xl sm:max-h-[94vh] sm:p-7">
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0">
            <h3 id="saving-plan-title" className="text-lg font-bold text-slate-950 sm:text-xl">{t("Saving plan")} · {goal.name}</h3>
            <p className="mt-1 text-sm text-slate-600">
              {view === "setup"
                ? t("Set your target and Sansom splits it into steps to tick off.")
                : goal.target_date
                  ? t("Reach {amount} by {date}.", { amount: goalMoney(Number(goal.target_amount), goal.currency), date: longDate(goal.target_date) })
                  : t("Tick off a step each time you save.")}
            </p>
          </div>
          <button type="button" disabled={busy} onClick={onClose} className={`shrink-0 rounded-lg border border-slate-200 px-3 py-2 text-sm font-semibold text-slate-700 ${focusRing}`}>{t("Close")}</button>
        </div>

        {hasSteps && view !== "setup" && (
          <div className="mt-5 flex flex-wrap items-center justify-between gap-3">
            <div role="tablist" aria-label={t("Plan views")} className="flex w-full rounded-xl border border-slate-200 p-1 sm:w-auto">
              {tabs.map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  role="tab"
                  aria-selected={view === tab.id}
                  onClick={() => setView(tab.id)}
                  className={`flex-1 rounded-lg px-3 py-1.5 text-sm font-medium transition sm:flex-none ${focusRing} ${view === tab.id ? "bg-orange-50 text-orange-700" : "text-slate-500 hover:text-slate-900"}`}
                >
                  {t(tab.label)}
                </button>
              ))}
            </div>
            <div className="flex gap-2">
              <button type="button" disabled={busy} onClick={() => setView("setup")} className={`rounded-lg border border-slate-200 px-3 py-2 text-sm font-semibold text-slate-700 hover:bg-slate-50 ${focusRing}`}>
                {t("Change plan")}
              </button>
              <button type="button" disabled={busy} onClick={removePlan} className={`rounded-lg px-3 py-2 text-sm font-semibold text-slate-500 hover:bg-red-50 hover:text-red-600 ${focusRing}`}>
                {t("Remove plan")}
              </button>
            </div>
          </div>
        )}

        {error && <p role="alert" className="mt-4 rounded-lg bg-red-50 p-3 text-sm text-red-700">{t(error)}</p>}

        <div className="mt-5">
          {plan === null && !error ? (
            <div className="space-y-3">
              <PandaLoader size="sm" messages={[t("Loading the plan…")]} />
              <Skeleton className="h-3 w-full rounded-full" />
              <div className="grid grid-cols-4 gap-2 sm:grid-cols-6">
                {Array.from({ length: 12 }, (_, i) => <Skeleton key={i} className="h-16 rounded-xl" />)}
              </div>
            </div>
          ) : view === "setup" ? (
            <PlanSetup key={`${goal.target_amount}-${goal.target_date}`} goal={goal} plan={plan} busy={busy} onMake={make} onCancel={hasSteps ? () => setView("tracker") : undefined} />
          ) : view === "sheet" ? (
            <BudgetSheet goal={goal} />
          ) : plan ? (
            // Saving or undoing a step starts again from the next step to save.
            <Tracker
              key={plan.steps.map((step) => `${step.id}:${step.goal_contribution_id ?? ""}`).join()}
              plan={plan}
              accounts={accounts}
              busy={busy}
              from={from}
              onFromChange={setFrom}
              onSave={save}
              onUndo={undo}
            />
          ) : null}
        </div>
      </section>
    </div>
  );
}
