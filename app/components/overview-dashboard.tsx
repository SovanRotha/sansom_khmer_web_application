"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import {
  ApiError,
  billRemindersApi,
  budgetCategoriesApi,
  budgetsApi,
  currenciesApi,
  exchangeRatesApi,
  financialAccountsApi,
  goalsApi,
  transactionCategoriesApi,
  transactionsApi,
  type BillReminder,
  type Budget,
  type BudgetCategory,
  type Currency,
  type ExchangeRate,
  type FinancialAccount,
  type Goal,
  type Transaction,
  type TransactionCategory,
  type User,
} from "@/lib/api";
import { IMPORT_ACCEPT } from "./import-dialog";
import {
  averageColor,
  balanceColor,
  CategoryDonut,
  categoryColors,
  expenseColor,
  incomeColor,
  otherColor,
  previousColor,
  SpendingCalendar,
  SpendingChart,
  TrendChart,
  type SpendingBucket,
} from "./overview-charts";
import { parseRecordDate as parseDate } from "@/lib/dates";
import { isPageCached, useCachedState } from "@/lib/page-cache";
import { Pagination, usePagination } from "./pagination";
import { IconTile } from "./line-icons";
import { CountUp, Skeleton } from "./motion";
import { PandaEmpty, PandaFace } from "./panda";
import { MonthCard, type MonthSummary } from "./month-card";
import { StreakBadge } from "./streak-badge";
import { PandaLoader } from "./panda-loader";
import { categoryEmoji } from "@/lib/category-icons";
import { computeStreak } from "@/lib/streak";
import { useT } from "@/lib/i18n";
import { formatDate, translateNow as tNow } from "@/lib/language";

type Period = "week" | "month" | "year";
type SpendingView = "chart" | "calendar" | "table";
type DateRange = { start: Date; end: Date };
type OverviewData = {
  transactions: Transaction[];
  accounts: FinancialAccount[];
  budgets: Budget[];
  budgetCategories: BudgetCategory[];
  goals: Goal[];
  bills: BillReminder[];
  categories: TransactionCategory[];
  currencies: Currency[];
  exchangeRates: ExchangeRate[];
};


/** A hello that fits the time of day. */
function greeting(name: string): string {
  const hour = new Date().getHours();
  if (hour < 12) return tNow("Good morning, {name} ☀️", { name });
  if (hour < 18) return tNow("Good afternoon, {name} 🌤️", { name });
  return tNow("Good evening, {name} 🌙", { name });
}

function getRange(period: Period, now: Date): DateRange {
  const end = new Date(now);
  end.setHours(23, 59, 59, 999);

  const start = new Date(now);
  start.setHours(0, 0, 0, 0);

  if (period === "week") {
    const daysFromMonday = (start.getDay() + 6) % 7;
    start.setDate(start.getDate() - daysFromMonday);
  } else if (period === "month") {
    start.setDate(1);
  } else {
    start.setMonth(0, 1);
  }

  return { start, end };
}

function previousRange(range: DateRange): DateRange {
  const duration = range.end.getTime() - range.start.getTime() + 1;
  const end = new Date(range.start.getTime() - 1);
  return {
    start: new Date(end.getTime() - duration + 1),
    end,
  };
}

function formatLocalDate(date: Date): string {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

function isWithin(value: string, range: DateRange): boolean {
  const date = parseDate(value);
  return date >= range.start && date <= range.end;
}

function latestExchangeRate(
  exchangeRates: ExchangeRate[],
  fromCurrencyId: number,
  toCurrencyId: number,
  date: Date,
): number | null {
  if (fromCurrencyId === toCurrencyId) {
    return 1;
  }

  const asOf = formatLocalDate(date);
  const rates = [...exchangeRates].sort((left, right) =>
    right.effective_date.localeCompare(left.effective_date),
  );
  // Rates are saved from the first day they were needed. Older dates use the first one.
  const rateFor = (baseCurrencyId: number, targetCurrencyId: number) => {
    const pair = rates.filter(
      (rate) =>
        rate.base_currency_id === baseCurrencyId &&
        rate.target_currency_id === targetCurrencyId,
    );
    return Number(
      (pair.find((rate) => rate.effective_date.slice(0, 10) <= asOf) ?? pair.at(-1))?.rate ?? 0,
    );
  };

  const direct = rateFor(fromCurrencyId, toCurrencyId);
  if (Number.isFinite(direct) && direct > 0) return direct;
  const inverse = rateFor(toCurrencyId, fromCurrencyId);
  return Number.isFinite(inverse) && inverse > 0 ? 1 / inverse : null;
}

function convertAmount(
  amount: number,
  fromCurrencyId: number,
  toCurrencyId: number,
  exchangeRates: ExchangeRate[],
  date: Date,
): number | null {
  const rate = latestExchangeRate(
    exchangeRates,
    fromCurrencyId,
    toCurrencyId,
    date,
  );
  return rate === null ? null : amount * rate;
}

function isIncome(transaction: Transaction): boolean {
  return transaction.type.toLowerCase().includes("income");
}

function isExpense(transaction: Transaction): boolean {
  return transaction.type.toLowerCase().includes("expense");
}

/** Currencies whose amounts are written without decimals. */
const WHOLE_NUMBER_CURRENCIES = new Set(["KHR", "JPY", "KRW", "VND", "LAK", "IDR"]);

function formatMoney(
  value: number,
  currencyCode: string,
  currencySymbol: string,
): string {
  const normalizedCode = currencyCode.trim().toUpperCase();
  // Cents are shown when there are any, so $87.50 is not rounded up to 88 and matches
  // what the bot and each account show. Riel and the like have no small coins.
  const hasCents = !WHOLE_NUMBER_CURRENCIES.has(normalizedCode) && Math.abs(value - Math.round(value)) >= 0.005;
  const amount = hasCents
    ? value.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })
    : Math.round(value).toLocaleString();
  if (/^[A-Z]{3}$/.test(normalizedCode)) {
    return `${normalizedCode} ${amount}`;
  }

  const usableSymbol = currencySymbol.trim();
  return usableSymbol && !/^\d+$/.test(usableSymbol)
    ? `${usableSymbol} ${amount}`
    : `Currency ${amount}`;
}

/** Short enough for a calendar tile, such as $80 or $1.3K. */
function shortMoney(value: number, currencySymbol: string): string {
  const symbol = currencySymbol.trim();
  const prefix = /^\d*$/.test(symbol) ? "" : symbol;
  if (value < 1) {
    return `<${prefix}1`;
  }
  return `${prefix}${
    value < 1000
      ? Math.round(value)
      : value.toLocaleString(undefined, {
          notation: "compact",
          maximumFractionDigits: value < 100_000 ? 1 : 0,
        })
  }`;
}

const spendingViews: { id: SpendingView; label: string; icon: string }[] = [
  { id: "chart", label: "Chart", icon: "M4 4v16h16M7.5 14.5l3.5-4 3 2.5 5-6" },
  {
    id: "calendar",
    label: "Calendar",
    icon: "M4.5 6.5h15v13h-15zM4.5 10.5h15M8.5 4v4M15.5 4v4",
  },
  { id: "table", label: "Table", icon: "M4 5.5h16v13H4zM4 10h16M4 14.2h16M10 5.5v13" },
];

/** The three-letter code to format money with, from the code or else the name. */
function currencyCodeOf(currency: Currency): string {
  const stored = currency.code.trim().toUpperCase();
  const fromName = currency.name.trim().toUpperCase();
  return /^[A-Z]{3}$/.test(stored) ? stored : /^[A-Z]{3}$/.test(fromName) ? fromName : stored || "USD";
}

function periodName(period: Period): string {
  return tNow(period === "week" ? "this week" : period === "month" ? "this month" : "this year");
}

function changeLabel(current: number, previous: number): string {
  if (previous === 0) {
    return tNow(current === 0 ? "No change from prior period" : "New this period");
  }

  const percentage = ((current - previous) / Math.abs(previous)) * 100;
  const sign = percentage > 0 ? "+" : "";
  return tNow("{change}% vs previous period", { change: `${sign}${percentage.toFixed(1)}` });
}

function downloadSummary(summary: Record<string, string>) {
  const csv = [
    ["Metric", "Value"],
    ...Object.entries(summary),
  ]
    .map((row) =>
      row.map((value) => `"${value.replaceAll('"', '""')}"`).join(","),
    )
    .join("\n");
  const url = URL.createObjectURL(new Blob([csv], { type: "text/csv" }));
  const link = document.createElement("a");
  link.href = url;
  link.download = "sansom-finance-summary.csv";
  link.click();
  URL.revokeObjectURL(url);
}

async function fetchOverview(userId: number): Promise<OverviewData> {
  const [
    transactions,
    accounts,
    budgets,
    budgetCategories,
    goals,
    bills,
    categories,
    currencies,
    exchangeRates,
  ] = await Promise.all([
    transactionsApi.list(),
    financialAccountsApi.list(),
    budgetsApi.list(),
    budgetCategoriesApi.list(),
    goalsApi.list(),
    billRemindersApi.list(),
    transactionCategoriesApi.list(),
    currenciesApi.list(),
    exchangeRatesApi.list(),
  ]);

  return {
    transactions: transactions.filter(
      (transaction) => transaction.user_id === userId,
    ),
    accounts,
    budgets: budgets.filter((budget) => budget.user_id === userId),
    budgetCategories,
    goals: goals.filter((goal) => goal.user_id === userId),
    bills: bills.filter((bill) => bill.user_id === userId),
    // The API already returns only this person's own and the shared system categories.
    categories,
    currencies,
    exchangeRates,
  };
}

/** One calendar month, for the card that can be shared. */
function summarizeMonth(
  data: OverviewData,
  targetCurrencyId: number,
  month: Date,
  nameOf: (category: TransactionCategory) => string,
): MonthSummary {
  const start = new Date(month.getFullYear(), month.getMonth(), 1);
  const end = new Date(month.getFullYear(), month.getMonth() + 1, 0);
  const byCategory = new Map<number | null, number>();
  const byDay = new Map<string, { date: Date; amount: number }>();
  let spent = 0;
  let income = 0;
  let count = 0;
  for (const transaction of data.transactions) {
    const date = parseDate(transaction.transaction_date);
    if (date < start || date > end) continue;
    const amount = convertAmount(Number(transaction.amount), transaction.currency_id, targetCurrencyId, data.exchangeRates, date) ?? 0;
    if (isIncome(transaction)) income += amount;
    if (!isExpense(transaction)) continue;
    spent += amount;
    count += 1;
    byCategory.set(transaction.category_id, (byCategory.get(transaction.category_id) ?? 0) + amount);
    const key = formatLocalDate(date);
    byDay.set(key, { date, amount: (byDay.get(key)?.amount ?? 0) + amount });
  }
  const [topId, topAmount] = [...byCategory].sort((left, right) => right[1] - left[1])[0] ?? [null, 0];
  const topCategory = data.categories.find((category) => category.id === topId);
  const biggestDay = [...byDay.values()].sort((left, right) => right.amount - left.amount)[0] ?? null;
  return {
    month: start,
    spent,
    income,
    count,
    savingsRate: income > 0 ? ((income - spent) / income) * 100 : null,
    top: topAmount > 0
      ? {
          name: topCategory ? nameOf(topCategory) : tNow("Uncategorized"),
          emoji: (topCategory && categoryEmoji(topCategory.icon)) || "🛍️",
          amount: topAmount,
          share: spent > 0 ? topAmount / spent : 0,
        }
      : null,
    biggestDay,
  };
}

const DAY_MS = 86_400_000;

function startOfDay(date: Date): Date {
  return new Date(date.getFullYear(), date.getMonth(), date.getDate());
}

/** Whole calendar days between two dates; rounding absorbs daylight-saving shifts. */
function daysBetween(from: Date, to: Date): number {
  return Math.round(
    (startOfDay(to).getTime() - startOfDay(from).getTime()) / DAY_MS,
  );
}

function addDays(date: Date, days: number): Date {
  return new Date(date.getFullYear(), date.getMonth(), date.getDate() + days);
}

function shortDate(date: Date): string {
  return formatDate(date, { month: "short", day: "numeric" });
}

function runningTotal(values: number[], start = 0): number[] {
  const totals = [start];
  values.forEach((value) => totals.push(totals[totals.length - 1] + value));
  return totals;
}

function sum(values: number[]): number {
  return values.reduce((total, value) => total + value, 0);
}

function bucketSlots(
  period: Period,
  range: DateRange,
): { label: string; fullLabel: string }[] {
  if (period === "year") {
    return Array.from({ length: 12 }, (_, month) => {
      const date = new Date(range.start.getFullYear(), month, 1);
      return {
        label: formatDate(date, { month: "short" }),
        fullLabel: formatDate(date, {
          month: "long",
          year: "numeric",
        }),
      };
    });
  }

  const length =
    period === "week"
      ? 7
      : new Date(
          range.start.getFullYear(),
          range.start.getMonth() + 1,
          0,
        ).getDate();
  return Array.from({ length }, (_, day) => {
    const date = addDays(range.start, day);
    return {
      label:
        period === "week"
          ? formatDate(date, { weekday: "short" })
          : String(date.getDate()),
      fullLabel: formatDate(date, {
        weekday: "short",
        month: "short",
        day: "numeric",
      }),
    };
  });
}

type CategoryRow = {
  key: string;
  /** The donut slice this row belongs to; small categories share one slice. */
  sliceKey: string;
  name: string;
  color: string;
  amount: number;
  count: number;
  subcategories: { name: string; amount: number; count: number }[];
  latest: { transaction: Transaction; amount: number }[];
};

const OTHER_SLICE = "other";
const cardClass = "min-w-0 rounded-2xl border border-slate-200 bg-surface shadow-sm";

/** A quick way in to uploading: click to pick a file, drop one here, or paste a screenshot. */
function UploadCard({ onUpload }: { onUpload: (file?: File) => void }) {
  const t = useT();
  const input = useRef<HTMLInputElement>(null);
  const [over, setOver] = useState(false);

  return (
    <div
      onDragOver={(event) => {
        event.preventDefault();
        setOver(true);
      }}
      onDragLeave={() => setOver(false)}
      onDrop={() => setOver(false)}
      data-tint="mint"
      className={`${cardClass} tint-card flex flex-col gap-3 border-dashed p-4 transition sm:flex-row sm:items-center sm:gap-4 ${
        over ? "border-orange-400 bg-orange-50" : "border-slate-300"
      }`}
    >
      <span aria-hidden="true" className="icon-tile hidden size-11 shrink-0 items-center justify-center rounded-xl bg-orange-50 text-orange-600 sm:flex">
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" className="size-5">
          <path d="M12 16V4m0 0-4.5 4.5M12 4l4.5 4.5" />
          <path d="M4 15v3a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-3" />
        </svg>
      </span>
      <div className="min-w-0 flex-1">
        <h2 className="text-sm font-semibold text-slate-900">{t("Upload a receipt or bank statement")}</h2>
        <p className="mt-0.5 text-sm text-slate-500">
          {t("Photo, CSV or TXT. You check it before it’s saved.")}
        </p>
      </div>
      <div className="flex shrink-0 gap-2">
        <button
          type="button"
          onClick={() => input.current?.click()}
          className="flex-1 rounded-xl bg-orange-500 px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-orange-600 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-orange-400 focus-visible:ring-offset-2 sm:flex-none"
        >
          {t("Choose file")}
        </button>
        <input
          ref={input}
          type="file"
          accept={IMPORT_ACCEPT}
          hidden
          onChange={(event) => {
            const file = event.target.files?.[0];
            event.target.value = "";
            if (file) onUpload(file);
          }}
        />
      </div>
    </div>
  );
}

function Delta({
  current,
  previous,
  upIsGood = true,
}: {
  current: number;
  previous: number;
  upIsGood?: boolean;
}) {
  const tone =
    current === previous || previous === 0
      ? "text-slate-500"
      : current > previous === upIsGood
        ? "text-emerald-700"
        : "text-rose-700";
  return (
    <span className={`mt-1 block text-xs ${tone}`}>
      {changeLabel(current, previous)}
    </span>
  );
}

function LegendKey({ color, label }: { color: string; label: string }) {
  return (
    <span className="flex items-center gap-1.5 text-xs text-slate-500">
      <i
        className="h-0.5 w-3.5 rounded-full"
        style={{ backgroundColor: color }}
      />
      {label}
    </span>
  );
}

export function OverviewDashboard({
  user,
  refreshKey,
  onViewTransactions,
  onViewInsights,
  onUpload,
}: {
  user: User;
  /** Changes when a transaction was added elsewhere, to load the numbers again. */
  refreshKey: number;
  onViewTransactions: () => void;
  onViewInsights: () => void;
  /** Given when uploads are turned on. */
  onUpload?: (file?: File) => void;
}) {
  const t = useT();
  const [period, setPeriod] = useCachedState<Period>("overview:period", "month");
  const [selectedCategory, setSelectedCategory] = useState<string | null>(null);
  const [spendingView, setSpendingView] = useCachedState<SpendingView>("overview:view", "calendar");
  const [data, setData] = useCachedState<OverviewData | null>("overview", null);
  /** The account the balance card shows, or null for all of them. */
  const [balanceAccountId, setBalanceAccountId] = useCachedState<number | null>("overview:balance-account", null);
  const [loading, setLoading] = useState(() => !isPageCached("overview"));
  const [error, setError] = useState<string | null>(null);

  async function loadOverview() {
    setLoading(true);
    setError(null);
    try {
      setData(await fetchOverview(user.id));
    } catch (caughtError) {
      setError(
        caughtError instanceof ApiError
          ? caughtError.message
          : "Unable to load your finance summary.",
      );
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    let cancelled = false;

    fetchOverview(user.id)
      .then((overview) => {
        if (!cancelled) {
          setData(overview);
          setError(null);
        }
      })
      .catch((caughtError: unknown) => {
        if (!cancelled) {
          setError(
            caughtError instanceof ApiError
              ? caughtError.message
              : "Unable to load your finance summary.",
          );
        }
      })
      .finally(() => {
        if (!cancelled) {
          setLoading(false);
        }
      });

    return () => {
      cancelled = true;
    };
  }, [user.id, refreshKey, setData]);

  const [showMonthCard, setShowMonthCard] = useState(false);
  const streak = useMemo(() => computeStreak(data?.transactions ?? []), [data]);
  const monthCard = useMemo(() => {
    if (!data) return null;
    const currencyId =
      user.settings?.default_currency_id ?? data.accounts[0]?.currency_id ?? data.currencies[0]?.id ?? 0;
    const currency = data.currencies.find((item) => item.id === currencyId);
    const nameOf = (category: TransactionCategory) => (category.is_system ? t(category.name) : category.name);
    const now = new Date();
    return {
      currencySymbol: currency?.symbol.trim() || `${currency?.code ?? ""} `,
      thisMonth: summarizeMonth(data, currencyId, now, nameOf),
      lastMonth: summarizeMonth(data, currencyId, new Date(now.getFullYear(), now.getMonth() - 1, 1), nameOf),
    };
  }, [data, user.settings?.default_currency_id, t]);

  const report = useMemo(() => {
    if (!data) {
      return null;
    }
    // Shared categories come with English names; a person's own keep the name they gave them.
    function categoryName(category: { name: string; is_system?: boolean }): string;
    function categoryName(category?: { name: string; is_system?: boolean }): string | undefined;
    function categoryName(category?: { name: string; is_system?: boolean }) {
      return category && (category.is_system ? t(category.name) : category.name);
    }

    const now = new Date();
    const range = getRange(period, now);
    const previous = previousRange(range);
    const targetCurrencyId =
      user.settings?.default_currency_id ??
      data.accounts[0]?.currency_id ??
      data.currencies[0]?.id ??
      0;
    const targetCurrency = data.currencies.find(
      (currency) => currency.id === targetCurrencyId,
    );
    const currencyCode = targetCurrency ? currencyCodeOf(targetCurrency) : "USD";
    const currencySymbol = targetCurrency?.symbol ?? "$";
    const hasValidCurrencyCode = /^[A-Z]{3}$/i.test(currencyCode);
    const currencyLabel = hasValidCurrencyCode
      ? currencyCode.toUpperCase()
      : targetCurrency
        ? targetCurrency.name || t("Unknown currency")
        : t("Unknown currency");

    const amountInTarget = (
      amount: number,
      currencyId: number,
      date: Date,
    ) =>
      convertAmount(
        amount,
        currencyId,
        targetCurrencyId,
        data.exchangeRates,
        date,
      );

    const entries = data.transactions.map((transaction) => {
      const date = parseDate(transaction.transaction_date);
      return {
        transaction,
        date,
        income: isIncome(transaction),
        expense: isExpense(transaction),
        // Amounts without an exchange rate are left out of every total.
        amount:
          amountInTarget(
            Number(transaction.amount),
            transaction.currency_id,
            date,
          ) ?? 0,
      };
    });
    const currentEntries = entries.filter((entry) =>
      isWithin(entry.transaction.transaction_date, range),
    );
    const previousEntries = entries.filter((entry) =>
      isWithin(entry.transaction.transaction_date, previous),
    );

    const dayCount = daysBetween(range.start, range.end) + 1;
    const dailyTotals = (
      source: typeof entries,
      start: Date,
      kind: "income" | "expense",
    ) => {
      const days = Array.from({ length: dayCount }, () => 0);
      source.forEach((entry) => {
        const day = daysBetween(start, entry.date);
        if (entry[kind] && day >= 0 && day < dayCount) {
          days[day] += entry.amount;
        }
      });
      return days;
    };
    const dailyIncome = dailyTotals(currentEntries, range.start, "income");
    const dailyExpenses = dailyTotals(currentEntries, range.start, "expense");
    const previousDailyExpenses = dailyTotals(
      previousEntries,
      previous.start,
      "expense",
    );

    const income = sum(dailyIncome);
    const expenses = sum(dailyExpenses);
    const previousIncome = sum(
      dailyTotals(previousEntries, previous.start, "income"),
    );
    const previousExpenses = sum(previousDailyExpenses);
    const savings = income - expenses;
    const savingsRate = income > 0 ? (savings / income) * 100 : 0;

    const activeAccounts = data.accounts.filter((account) => account.is_active);
    /**
     * The balance of some accounts in one currency, day by day. The same rule as each account's
     * own balance: every movement counts, whatever its day.
     */
    const balanceOf = (chosen: FinancialAccount[], currencyId: number) => {
      const ids = new Set(chosen.map((account) => account.id));
      // Amounts without an exchange rate are left out, as in every other total.
      const inCurrency = (amount: number, fromCurrencyId: number, date: Date) =>
        convertAmount(amount, fromCurrencyId, currencyId, data.exchangeRates, date) ?? 0;
      const movement = (accountId: number | null, date: Date, amount: number) =>
        accountId !== null && ids.has(accountId) ? [{ date, amount }] : [];
      const openings = chosen.map((account) => {
        const openingDate = parseDate(account.opening_balance_date);
        const amount = inCurrency(Number(account.opening_balance), account.currency_id, openingDate);
        // Money that moved earlier came out of the opening amount, so the trend starts with it.
        const date = entries.reduce(
          (earliest, entry) =>
            [entry.transaction.account_id, entry.transaction.transfer_account_id].includes(account.id) && entry.date < earliest
              ? entry.date
              : earliest,
          openingDate,
        );
        return { date, amount };
      });
      const changes = [
        ...openings,
        ...entries.flatMap(({ transaction, date, income: isIn, expense: isOut }) => {
          const amount = inCurrency(Number(transaction.amount), transaction.currency_id, date);
          if (isIn || isOut) return movement(transaction.account_id, date, isIn ? amount : -amount);
          if (!transaction.type.toLowerCase().includes("transfer")) return [];
          const destination = data.accounts.find((account) => account.id === transaction.transfer_account_id);
          const received = destination && transaction.transfer_amount
            ? inCurrency(Number(transaction.transfer_amount), destination.currency_id, date)
            : amount;
          return [
            ...movement(transaction.account_id, date, -amount),
            ...movement(transaction.transfer_account_id, date, received),
          ];
        }),
      ];
      const before = sum(changes.filter((change) => change.date < range.start).map((change) => change.amount));
      const daily = dailyIncome.map(() => 0);
      changes.forEach((change) => {
        if (change.date >= range.start && change.date <= range.end) {
          daily[daysBetween(range.start, change.date)] += change.amount;
        }
      });
      const trend = runningTotal(daily, before);
      return { balance: trend[trend.length - 1], previousBalance: before, trend };
    };
    const total = balanceOf(activeAccounts, targetCurrencyId);
    const { balance, previousBalance } = total;
    const balanceTrend = total.trend;
    // One account is shown in its own currency, as on its own card.
    const chosenAccount = activeAccounts.find((account) => account.id === balanceAccountId);
    const chosenCurrency = chosenAccount && data.currencies.find((currency) => currency.id === chosenAccount.currency_id);
    const accountBalance = chosenAccount
      ? {
          name: chosenAccount.name,
          currencyCode: chosenCurrency ? currencyCodeOf(chosenCurrency) : currencyCode,
          currencySymbol: chosenCurrency?.symbol ?? currencySymbol,
          ...balanceOf([chosenAccount], chosenAccount.currency_id),
        }
      : null;
    // Running totals include the opening value, so even day one draws a line.
    const trendLabels = [
      t("Start"),
      ...dailyIncome.map((_, day) => shortDate(addDays(range.start, day))),
    ];

    const categoryById = new Map(
      data.categories.map((category) => [category.id, category]),
    );
    const rootCategory = (id: number | null) => {
      let category = id === null ? undefined : categoryById.get(id);
      const seen = new Set<number>();
      while (category?.parent_id && !seen.has(category.id)) {
        seen.add(category.id);
        const parent = categoryById.get(category.parent_id);
        if (!parent) {
          break;
        }
        category = parent;
      }
      return category
        ? { key: String(category.id), name: categoryName(category) }
        : { key: "uncategorized", name: t("Uncategorized") };
    };

    // Colours come from all-time spending, so a category keeps its colour when
    // the period changes.
    const allTimeTotals = new Map<string, number>();
    entries.forEach((entry) => {
      if (entry.expense) {
        const { key } = rootCategory(entry.transaction.category_id);
        allTimeTotals.set(key, (allTimeTotals.get(key) ?? 0) + entry.amount);
      }
    });
    const colorByCategory = new Map(
      [...allTimeTotals]
        .sort((left, right) => right[1] - left[1])
        .slice(0, categoryColors.length)
        .map(([key], index) => [key, categoryColors[index]]),
    );

    const rowsByKey = new Map<string, CategoryRow>();
    currentEntries
      .filter((entry) => entry.expense && entry.amount > 0)
      .sort((left, right) => right.date.getTime() - left.date.getTime())
      .forEach(({ transaction, amount }) => {
        const root = rootCategory(transaction.category_id);
        const color = colorByCategory.get(root.key);
        const row: CategoryRow = rowsByKey.get(root.key) ?? {
          key: root.key,
          sliceKey: color ? root.key : OTHER_SLICE,
          name: root.name,
          color: color ?? otherColor,
          amount: 0,
          count: 0,
          subcategories: [],
          latest: [],
        };
        rowsByKey.set(root.key, row);
        row.amount += amount;
        row.count += 1;
        if (row.latest.length < 4) {
          row.latest.push({ transaction, amount });
        }
        const isChild =
          transaction.category_id !== null &&
          String(transaction.category_id) !== root.key;
        const name = isChild
          ? (categoryName(categoryById.get(transaction.category_id ?? 0)) ?? t("General"))
          : t("General");
        const subcategory = row.subcategories.find(
          (item) => item.name === name,
        );
        if (subcategory) {
          subcategory.amount += amount;
          subcategory.count += 1;
        } else {
          row.subcategories.push({ name, amount, count: 1 });
        }
      });
    const categoryRows = [...rowsByKey.values()].sort(
      (left, right) => right.amount - left.amount,
    );
    categoryRows.forEach((row) =>
      row.subcategories.sort((left, right) => right.amount - left.amount),
    );

    const sliceOrder = [...colorByCategory.keys(), OTHER_SLICE];
    const slices = sliceOrder.flatMap((key) => {
      const rows = categoryRows.filter((row) => row.sliceKey === key);
      return rows.length
        ? [
            {
              key,
              label: key === OTHER_SLICE ? t("All other") : rows[0].name,
              color: rows[0].color,
              value: sum(rows.map((row) => row.amount)),
              count: sum(rows.map((row) => row.count)),
            },
          ]
        : [];
    });

    const bucketOf = (date: Date) =>
      period === "year" ? date.getMonth() : daysBetween(range.start, date);
    const lastBucket = bucketOf(range.end);
    const bucketEntries = bucketSlots(period, range).map((slot, index) => ({
      ...slot,
      entries: currentEntries.filter((entry) => bucketOf(entry.date) === index),
    }));
    const bucketExpenses = bucketEntries.map((bucket) =>
      sum(
        bucket.entries
          .filter((entry) => entry.expense)
          .map((entry) => entry.amount),
      ),
    );
    const buckets: SpendingBucket[] = bucketEntries.map((bucket, index) => ({
      label: bucket.label,
      fullLabel: bucket.fullLabel,
      income: sum(
        bucket.entries
          .filter((entry) => entry.income)
          .map((entry) => entry.amount),
      ),
      expense: bucketExpenses[index],
      average:
        index <= lastBucket
          ? sum(bucketExpenses.slice(0, index + 1)) / (index + 1)
          : null,
      segments: slices.flatMap((slice) => {
        const value = sum(
          bucket.entries
            .filter((entry) => {
              const { key } = rootCategory(entry.transaction.category_id);
              return (
                entry.expense &&
                (colorByCategory.has(key) ? key : OTHER_SLICE) === slice.key
              );
            })
            .map((entry) => entry.amount),
        );
        return value > 0
          ? [{ key: slice.key, label: slice.label, color: slice.color, value }]
          : [];
      }),
    }));

    const activeBudgets = data.budgets
      .filter(
        (budget) =>
          budget.is_active &&
          parseDate(budget.start_date) <= range.end &&
          parseDate(budget.end_date) >= range.start,
      )
      .map((budget) => {
        const spent = data.budgetCategories
          .filter((category) => category.budget_id === budget.id)
          .reduce((total, category) => total + Number(category.spent_amount), 0);
        const budgetTotal =
          amountInTarget(
            Number(budget.total_amount),
            budget.currency_id,
            range.end,
          ) ?? 0;
        const budgetUsed =
          amountInTarget(spent, budget.currency_id, range.end) ?? 0;
        return { ...budget, budgetTotal, budgetUsed };
      })
      .slice(0, 3);

    const activeGoals = data.goals
      .filter((goal) => goal.status.toLowerCase() !== "completed")
      .map((goal) => ({
        ...goal,
        reportTarget:
          amountInTarget(
            Number(goal.target_amount),
            goal.currency_id,
            range.end,
          ) ?? 0,
        reportCurrent:
          amountInTarget(
            Number(goal.current_amount),
            goal.currency_id,
            range.end,
          ) ?? 0,
      }))
      .slice(0, 3);

    const today = new Date();
    today.setHours(0, 0, 0, 0);
    const upcomingBills = data.bills
      .filter(
        (bill) => !bill.is_paid && parseDate(bill.due_date) >= today,
      )
      .sort((left, right) => left.due_date.localeCompare(right.due_date));
    const latestTransactions = [...data.transactions]
      .sort((left, right) => right.transaction_date.localeCompare(left.transaction_date))
      .slice(0, 5);

    return {
      range,
      currencyCode,
      currencySymbol,
      currencyLabel,
      hasValidCurrencyCode,
      balance,
      previousBalance,
      income,
      expenses,
      previousIncome,
      previousExpenses,
      savings,
      savingsRate,
      trendLabels,
      balanceTrend,
      accountBalance,
      incomeTrend: runningTotal(dailyIncome),
      expenseTrend: runningTotal(dailyExpenses),
      previousExpenseTrend: runningTotal(previousDailyExpenses),
      buckets,
      slices,
      categoryRows,
      activeBudgets,
      activeGoals,
      upcomingBills,
      latestTransactions,
    };
  }, [data, period, balanceAccountId, user.settings?.default_currency_id, t]);

  const categoryPage = usePagination(report?.categoryRows ?? [], "overview:categories");

  function exportReport() {
    if (!report) {
      return;
    }
    downloadSummary({
      User: user.name,
      Period: periodName(period),
      "Total balance": formatMoney(report.balance, report.currencyCode, report.currencySymbol),
      Income: formatMoney(report.income, report.currencyCode, report.currencySymbol),
      Expenses: formatMoney(report.expenses, report.currencyCode, report.currencySymbol),
      Savings: formatMoney(report.savings, report.currencyCode, report.currencySymbol),
      "Savings rate": `${report.savingsRate.toFixed(1)}%`,
    });
  }

  if (loading && !data) {
    return (
      <div className="mx-auto max-w-[1500px] space-y-4">
        <PandaLoader className="py-2" messages={[t("Loading your dashboard…"), t("Adding up your spending…"), t("Almost ready…")]} />
        <div className="flex items-center gap-3">
          <Skeleton className="size-14 rounded-full" />
          <div className="space-y-2">
            <Skeleton className="h-7 w-64" />
            <Skeleton className="h-3.5 w-40" />
          </div>
        </div>
        <Skeleton className="h-20 w-full rounded-2xl" />
        <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-12">
          <Skeleton className="h-60 rounded-2xl xl:col-span-5" />
          <Skeleton className="h-60 rounded-2xl xl:col-span-3" />
          <Skeleton className="h-60 rounded-2xl md:col-span-2 xl:col-span-4" />
        </div>
        <div className="grid gap-4 xl:grid-cols-3">
          <Skeleton className="h-96 rounded-2xl xl:col-span-2" />
          <Skeleton className="h-96 rounded-2xl" />
        </div>
      </div>
    );
  }

  if (!report) {
    return (
      <div
        role="alert"
        className="rounded-2xl border border-rose-200 bg-rose-50 p-6 text-sm text-rose-700"
      >
        <p>{t(error ?? "No report data is available.")}</p>
        <button
          type="button"
          onClick={() => void loadOverview()}
          className="mt-4 rounded-lg border border-rose-200 px-3 py-2 font-semibold hover:bg-rose-100"
        >
          {t("Try again")}
        </button>
      </div>
    );
  }

  const money = (value: number) =>
    formatMoney(value, report.currencyCode, report.currencySymbol);
  const shownBalance = report.accountBalance ?? {
    name: null,
    balance: report.balance,
    previousBalance: report.previousBalance,
    trend: report.balanceTrend,
  };
  const balanceMoney = (value: number) =>
    report.accountBalance
      ? formatMoney(value, report.accountBalance.currencyCode, report.accountBalance.currencySymbol)
      : money(value);
  const balanceAccounts = data?.accounts.filter((account) => account.is_active) ?? [];
  // Small tiles shorten very large amounts; the full figure stays in the title.
  const tileMoney = (value: number) =>
    Math.abs(value) >= 1_000_000
      ? value.toLocaleString(undefined, {
          notation: "compact",
          maximumFractionDigits: 1,
        })
      : !WHOLE_NUMBER_CURRENCIES.has(report.currencyCode.trim().toUpperCase()) && Math.abs(value - Math.round(value)) >= 0.005
        ? value.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })
        : Math.round(value).toLocaleString();
  const percentOfExpenses = (value: number) =>
    `${report.expenses > 0 ? ((value / report.expenses) * 100).toFixed(1) : "0.0"}%`;
  const periodCaption = `${formatDate(report.range.start)} - ${formatDate(report.range.end)}`;
  const bucketUnit = period === "year" ? "month" : "day";
  const topBudget = report.activeBudgets[0];
  const topGoal = report.activeGoals[0];
  const upcomingBill = report.upcomingBills[0];
  const insight = topBudget
    ? t("{name} is {percent}% used. Keep an eye on spending for {period}.", {
        name: topBudget.name,
        percent: Math.round(topBudget.budgetTotal > 0 ? (topBudget.budgetUsed / topBudget.budgetTotal) * 100 : 0),
        period: periodName(period),
      })
    : report.savingsRate >= 20
      ? t("You're saving {percent}% of your income {period}. Keep it up.", { percent: report.savingsRate.toFixed(1), period: periodName(period) })
      : upcomingBill
        ? t("{name} is due on {date}.", { name: upcomingBill.name, date: formatDate(parseDate(upcomingBill.due_date)) })
        : t("Add a budget or goal to get tips made for you.");

  const selectedRow = report.categoryRows.find(
    (row) => row.key === selectedCategory,
  );
  const focusedSlice =
    selectedRow?.sliceKey ??
    report.slices.find((slice) => slice.key === selectedCategory)?.key ??
    null;
  // A category without spending in this period leaves the calendar unfiltered.
  const shownSlice = report.slices.find((slice) => slice.key === focusedSlice);
  const toggleCategory = (key: string) =>
    setSelectedCategory((current) => (current === key ? null : key));

  return (
    <div className="stagger isolate mx-auto max-w-[1500px] space-y-4 text-slate-900">
      {error && (
        <div role="alert" className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-rose-200 bg-rose-50 px-5 py-3 text-sm text-rose-700">
          <p>{t("These numbers may be out of date.")} {t(error)}</p>
          <button
            type="button"
            onClick={() => void loadOverview()}
            className="rounded-lg border border-rose-200 px-3 py-1.5 font-semibold hover:bg-rose-100"
          >
            {t("Try again")}
          </button>
        </div>
      )}
      <header className="flex flex-col justify-between gap-4 xl:flex-row xl:items-center">
        <div className="flex items-center gap-3">
          {/* The panda smiles once something is recorded today. */}
          <PandaFace happy={streak.recordedToday} className="panda-hello size-14 shrink-0" />
          <div>
            <h1 className="text-2xl font-semibold tracking-tight sm:text-3xl">
              {greeting(user.name.split(" ")[0])}
            </h1>
            <p className="mt-1 text-sm text-slate-500">
              {periodCaption} · {report.currencyLabel}
            </p>
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-3">
          <div className="flex rounded-xl border border-slate-200 bg-surface p-1 shadow-sm">
            {(["week", "month", "year"] as const).map((value) => (
              <button
                key={value}
                type="button"
                onClick={() => setPeriod(value)}
                aria-pressed={period === value}
                className={`rounded-lg px-3 py-2 text-xs font-medium transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-orange-400 ${
                  period === value
                    ? "bg-orange-50 text-orange-700"
                    : "text-slate-500 hover:text-slate-900"
                }`}
              >
                {value === "week"
                  ? t("Weekly")
                  : value === "month"
                    ? t("Monthly")
                    : t("Yearly")}
              </button>
            ))}
          </div>
          <button
            type="button"
            onClick={exportReport}
            className="rounded-xl border border-slate-200 bg-surface px-4 py-2.5 text-sm font-medium text-slate-700 transition hover:bg-slate-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-orange-400"
          >
            {t("Export summary")}
          </button>
        </div>
      </header>
      <div className="flex flex-wrap items-center gap-3">
        <StreakBadge streak={streak} />
        <button
          type="button"
          onClick={() => setShowMonthCard(true)}
          className="rounded-xl bg-orange-500 px-4 py-2.5 text-sm font-semibold text-white shadow-sm transition hover:bg-orange-600 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-orange-400"
        >
          📸 {t("Share my month")}
        </button>
      </div>
      {showMonthCard && monthCard && (
        <MonthCard
          thisMonth={monthCard.thisMonth}
          lastMonth={monthCard.lastMonth}
          streak={streak}
          currencySymbol={monthCard.currencySymbol}
          onClose={() => setShowMonthCard(false)}
        />
      )}

      {!report.hasValidCurrencyCode && (
        <p
          role="status"
          className="rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-900"
        >
          {t("Currency code “{code}” is invalid. Update it to a three-letter code in Currencies & rates for correct formatting.", { code: report.currencyCode })}
        </p>
      )}

      {onUpload && <UploadCard onUpload={onUpload} />}

      <section className="grid gap-4 md:grid-cols-2 xl:grid-cols-12">
        <article data-tint="lilac" className={`${cardClass} flex flex-col p-5 xl:col-span-5`}>
          <div className="flex flex-wrap items-start justify-between gap-x-4 gap-y-1">
            <div className="min-w-0">
              <h2 className="flex items-center gap-2 text-sm text-slate-500">
                <IconTile name="wallet" />
                {balanceAccounts.length > 1 ? (
                  <select
                    aria-label={t("Show the balance of")}
                    value={report.accountBalance ? String(balanceAccountId) : ""}
                    onChange={(event) => setBalanceAccountId(event.target.value ? Number(event.target.value) : null)}
                    className="min-w-0 max-w-full cursor-pointer truncate rounded-lg border border-slate-200 bg-surface/70 py-1 pl-2 pr-7 text-sm text-slate-600 transition hover:border-slate-300"
                  >
                    <option value="">{t("Total balance")}</option>
                    {balanceAccounts.map((account) => (
                      <option key={account.id} value={account.id}>{account.name}</option>
                    ))}
                  </select>
                ) : (
                  t("Total balance")
                )}
              </h2>
              <p className="mt-1 break-words text-3xl font-semibold tracking-tight">
                <CountUp value={shownBalance.balance} format={balanceMoney} />
              </p>
            </div>
            <Delta current={shownBalance.balance} previous={shownBalance.previousBalance} />
          </div>
          <div className="mt-auto pt-3">
            <TrendChart
              sparkline
              label={
                shownBalance.name
                  ? t("{name} balance {period}", { name: shownBalance.name, period: periodName(period) })
                  : t("Total balance {period}", { period: periodName(period) })
              }
              labels={report.trendLabels}
              height={96}
              formatValue={balanceMoney}
              series={[
                {
                  label: t("Balance"),
                  color: balanceColor,
                  values: shownBalance.trend,
                  area: true,
                },
              ]}
            />
          </div>
        </article>

        <article data-tint="pink" className="flex min-w-0 flex-col justify-between gap-5 rounded-2xl border border-orange-100 bg-orange-50 p-5 text-slate-900 xl:col-span-3">
          <div>
            <h2 className="flex items-center gap-2 text-sm text-orange-800">
              <IconTile name="savings" className="bg-white/70 text-orange-600" />
              {report.savings < 0 ? t("Overspent") : t("Savings")}
            </h2>
            <p className="mt-1 break-words text-2xl font-semibold tracking-tight">
              <CountUp value={Math.abs(report.savings)} format={money} />
            </p>
          </div>
          <div>
            <p className="text-sm text-orange-800">{t("Savings rate")}</p>
            <p className="mt-1 text-2xl font-semibold tracking-tight">
              {report.income > 0 ? <CountUp value={report.savingsRate} format={(rate) => `${rate.toFixed(1)}%`} /> : "—"}
            </p>
            <div className="mt-3 h-1.5 overflow-hidden rounded-full bg-orange-200">
              <div
                className="bar-grow h-full rounded-full bg-orange-500"
                style={{
                  width: `${Math.max(0, Math.min(100, report.savingsRate))}%`,
                }}
              />
            </div>
          </div>
        </article>

        <article data-tint="mint" className={`${cardClass} p-5 md:col-span-2 xl:col-span-4`}>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="flex items-center gap-2 text-sm font-semibold"><IconTile name="trend" className="bg-emerald-50 text-emerald-600" />{t("Income vs expenses")}</h2>
            <div className="flex gap-3">
              <LegendKey color={incomeColor} label={t("Income")} />
              <LegendKey color={expenseColor} label={t("Expenses")} />
            </div>
          </div>
          <div className="mt-3">
            <TrendChart
              label={t("Running total of income and expenses {period}", { period: periodName(period) })}
              labels={report.trendLabels}
              height={150}
              formatValue={money}
              series={[
                {
                  label: t("Income"),
                  color: incomeColor,
                  values: report.incomeTrend,
                  area: true,
                },
                {
                  label: t("Expenses"),
                  color: expenseColor,
                  values: report.expenseTrend,
                  area: true,
                },
              ]}
            />
          </div>
        </article>
      </section>

      <section className="grid gap-4 xl:grid-cols-12">
        <article data-tint="peach" className={`${cardClass} flex flex-col p-5 xl:col-span-8`}>
          <div className="-mx-5 flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 px-5 pb-4">
            <h2 className="flex items-center gap-2 font-semibold"><IconTile name="wallet" className="bg-rose-50 text-rose-700" />{t("Spend {period}", { period: periodName(period) })}</h2>
            <div className="flex items-center gap-2">
              <div
                role="group"
                aria-label={t("Spending view")}
                className="flex overflow-hidden rounded-lg border border-slate-200"
              >
                {spendingViews.map((view) => (
                  <button
                    key={view.id}
                    type="button"
                    onClick={() => setSpendingView(view.id)}
                    aria-pressed={spendingView === view.id}
                    aria-label={t(view.label)}
                    title={t(view.label)}
                    className={`flex h-9 w-10 items-center justify-center border-l border-slate-200 transition first:border-l-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-orange-400 ${
                      spendingView === view.id
                        ? "bg-orange-50 text-orange-700"
                        : "text-slate-500 hover:bg-slate-50 hover:text-slate-900"
                    }`}
                  >
                    <svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" className="size-[18px]">
                      <path d={view.icon} />
                    </svg>
                  </button>
                ))}
              </div>
              <button
                type="button"
                onClick={onViewInsights}
                aria-label={t("Open AI Insights")}
                title={t("Open AI Insights")}
                className="flex h-9 w-10 items-center justify-center rounded-lg border border-slate-200 text-slate-500 transition hover:bg-orange-50 hover:text-orange-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-orange-400"
              >
                <svg aria-hidden="true" viewBox="0 0 24 24" fill="currentColor" className="size-[18px]">
                  <path d="M12 3c.9 5.4 3.6 8.1 9 9-5.4.9-8.1 3.6-9 9-.9-5.4-3.6-8.1-9-9 5.4-.9 8.1-3.6 9-9Z" />
                </svg>
              </button>
            </div>
          </div>
          <div className="mt-4 flex flex-wrap items-end justify-between gap-x-4 gap-y-1">
            <p className="break-words text-3xl font-semibold tracking-tight">
              <CountUp value={shownSlice?.value ?? report.expenses} format={money} duration={450} />
              {shownSlice && (
                <span className="ml-2 text-sm font-normal tracking-normal text-slate-500">
                  {shownSlice.label}
                </span>
              )}
            </p>
            {spendingView === "chart" && (
              <p className="flex flex-wrap items-center gap-x-3 text-xs text-slate-500">
                {t("Bars are coloured by category")}
                <LegendKey color={averageColor} label={t(`Average per ${bucketUnit}`)} />
              </p>
            )}
          </div>
          <div className="mt-4 flex flex-1 flex-col">
            {spendingView === "table" ? (
              <div className="h-[300px] overflow-auto" tabIndex={0} role="region" aria-label={t("Spending table")}>
                <table className="w-full text-left text-xs tabular-nums">
                  <thead className="sticky top-0 bg-surface text-slate-500">
                    <tr>
                      <th scope="col" className="py-2 font-medium capitalize">{bucketUnit}</th>
                      <th scope="col" className="py-2 text-right font-medium">{t("Income")}</th>
                      <th scope="col" className="py-2 text-right font-medium">{t("Expenses")}</th>
                      <th scope="col" className="py-2 text-right font-medium">{t("Average so far")}</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {report.buckets.map((bucket) => (
                      <tr key={bucket.fullLabel}>
                        <th scope="row" className="py-2 font-normal text-slate-700">{bucket.fullLabel}</th>
                        <td className="py-2 text-right">{money(bucket.income)}</td>
                        <td className="py-2 text-right">{money(bucket.expense)}</td>
                        <td className="py-2 text-right">{bucket.average === null ? "—" : money(bucket.average)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            ) : spendingView === "calendar" ? (
              <SpendingCalendar
                key={period}
                label={t(`Spending by ${bucketUnit} {period}`, { period: periodName(period) })}
                buckets={report.buckets}
                columns={period === "year" ? 4 : 7}
                focusedKey={shownSlice?.key ?? null}
                formatValue={money}
                formatTile={(value) =>
                  shortMoney(value, report.currencySymbol)
                }
              />
            ) : report.expenses > 0 ? (
              <SpendingChart
                key={period}
                label={t(`Spending by ${bucketUnit} {period}`, { period: periodName(period) })}
                buckets={report.buckets}
                averageLabel={t(`Average per ${bucketUnit}`)}
                focusedKey={focusedSlice}
                formatValue={money}
                height={300}
              />
            ) : (
              <p className="flex h-[300px] items-center justify-center text-sm text-slate-500">
                {t("No expenses recorded {period}.", { period: periodName(period) })}
              </p>
            )}
          </div>
        </article>

        <div className="grid min-w-0 gap-4 md:grid-cols-2 xl:col-span-4 xl:grid-cols-1">
          <article data-tint="sky" className={`${cardClass} p-5`}>
            <h2 className="flex items-center gap-2 border-b border-slate-200 pb-3 text-sm font-semibold">
              <IconTile name="swap" className="bg-sky-50 text-sky-600" />
              {t("Money in and out")}
            </h2>
            <dl className="mt-3 grid grid-cols-2 gap-4">
              <div className="min-w-0">
                <dt className="text-xs text-slate-500">{t("Income")}</dt>
                <dd>
                  <span
                    title={money(report.income)}
                    className="block truncate text-2xl font-semibold tracking-tight"
                  >
                    <CountUp value={report.income} format={tileMoney} />
                  </span>
                  <Delta current={report.income} previous={report.previousIncome} />
                </dd>
              </div>
              <div className="min-w-0">
                <dt className="text-xs text-slate-500">{t("Expenses")}</dt>
                <dd>
                  <span
                    title={money(report.expenses)}
                    className="block truncate text-2xl font-semibold tracking-tight"
                  >
                    <CountUp value={report.expenses} format={tileMoney} />
                  </span>
                  <Delta
                    current={report.expenses}
                    previous={report.previousExpenses}
                    upIsGood={false}
                  />
                </dd>
              </div>
            </dl>
          </article>

          <article data-tint="lemon" className={`${cardClass} p-5`}>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="flex items-center gap-2 text-sm font-semibold"><IconTile name="gauge" />{t("Spending pace")}</h2>
              <div className="flex gap-3">
                <LegendKey color={expenseColor} label={t("Now")} />
                <LegendKey color={previousColor} label={t("Previous")} />
              </div>
            </div>
            <div className="mt-3">
              <TrendChart
                label={t("Spending pace {period} compared with the previous period", { period: periodName(period) })}
                labels={report.trendLabels}
                height={156}
                formatValue={money}
                series={[
                  {
                    label: t("Previous period"),
                    color: previousColor,
                    values: report.previousExpenseTrend,
                    muted: true,
                  },
                  {
                    label: t("This period"),
                    color: expenseColor,
                    values: report.expenseTrend,
                    area: true,
                  },
                ]}
              />
            </div>
          </article>
        </div>
      </section>

      <section className="grid gap-4 xl:grid-cols-12">
        <article data-tint="lilac" className={`${cardClass} flex flex-col p-5 xl:col-span-5`}>
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div>
              <h2 className="flex items-center gap-2 font-semibold"><IconTile name="pie" className="bg-rose-50 text-rose-700" />{t("Category distribution")}</h2>
              <p className="mt-0.5 text-xs text-slate-500">{t("Tap one to highlight it")}</p>
            </div>
            {focusedSlice && (
              <button
                type="button"
                onClick={() => setSelectedCategory(null)}
                className="rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-medium text-slate-700 transition hover:bg-slate-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-orange-400"
              >
                {t("Show all")}
              </button>
            )}
          </div>
          <div className="my-auto py-6">
            <CategoryDonut
              slices={report.slices}
              focusedKey={focusedSlice}
              onSelect={toggleCategory}
            >
              {(activeKey) => {
                const slice = report.slices.find((item) => item.key === activeKey);
                return (
                  <>
                    <span className="max-w-full truncate text-xs text-slate-500">
                      {slice?.label ?? t("Total spent")}
                    </span>
                    <span className="mt-1 max-w-full break-words text-lg font-semibold leading-tight tracking-tight">
                      {money(slice?.value ?? report.expenses)}
                    </span>
                    <span className="mt-1 text-xs text-slate-500">
                      {slice
                        ? `${percentOfExpenses(slice.value)} · ${t(slice.count === 1 ? "{count} txn" : "{count} txns", { count: slice.count })}`
                        : t(report.categoryRows.length === 1 ? "{count} category" : "{count} categories", { count: report.categoryRows.length })}
                    </span>
                  </>
                );
              }}
            </CategoryDonut>
          </div>
          <div className="flex flex-wrap justify-center gap-2">
            {report.slices.map((slice) => (
              <button
                key={slice.key}
                type="button"
                aria-pressed={focusedSlice === slice.key}
                onClick={() =>
                  setSelectedCategory(
                    focusedSlice === slice.key ? null : slice.key,
                  )
                }
                className={`flex max-w-full items-center gap-2 rounded-full border px-3 py-1.5 text-xs transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-orange-400 ${
                  focusedSlice === slice.key
                    ? "border-orange-200 bg-orange-50 text-orange-800"
                    : "border-slate-200 text-slate-700 hover:bg-slate-50"
                }`}
              >
                <i
                  className="size-2.5 shrink-0 rounded-[3px]"
                  style={{ backgroundColor: slice.color }}
                />
                <span className="truncate">{slice.label}</span>
              </button>
            ))}
          </div>
        </article>

        <article data-tint="pink" className={`${cardClass} flex flex-col p-5 xl:col-span-7`}>
          <h2 className="flex items-center gap-2 font-semibold"><IconTile name="list" className="bg-indigo-100 text-indigo-600" />{t("All categories")}</h2>
          <p className="mt-0.5 text-xs text-slate-500">{t("Tap to see details")}</p>
          {report.categoryRows.length ? (
            <ul key={categoryPage.page} className="-mr-2 mt-4 max-h-[460px] space-y-2 overflow-y-auto pr-2">
              {categoryPage.pageItems.map((row) => {
                const open = selectedCategory === row.key;
                return (
                  <li
                    key={row.key}
                    className={`rounded-xl border bg-slate-50 transition-colors ${open ? "border-orange-200" : "border-slate-200"}`}
                  >
                    <button
                      type="button"
                      aria-expanded={open}
                      onClick={() => toggleCategory(row.key)}
                      className="w-full rounded-xl px-4 py-3 text-left transition hover:bg-surface focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-orange-400"
                    >
                      <span className="flex items-center gap-2.5 text-sm">
                        <i
                          className="size-2.5 shrink-0 rounded-full"
                          style={{ backgroundColor: row.color }}
                        />
                        <span className="min-w-0 flex-1 truncate font-medium">
                          {row.name}
                          <span className="ml-2 text-xs font-normal text-slate-500">
                            {t(row.count === 1 ? "{count} txn" : "{count} txns", { count: row.count })}
                          </span>
                        </span>
                        <span className="shrink-0 text-xs tabular-nums text-slate-500">
                          {percentOfExpenses(row.amount)}
                        </span>
                        <span className="shrink-0 font-semibold tabular-nums">
                          {money(row.amount)}
                        </span>
                      </span>
                      <span className="mt-2.5 block h-1 overflow-hidden rounded-full bg-slate-200">
                        <span
                          className="block h-full rounded-full"
                          style={{
                            width: percentOfExpenses(row.amount),
                            backgroundColor: row.color,
                          }}
                        />
                      </span>
                    </button>
                    {open && (
                      <div className="space-y-4 border-t border-slate-200 px-4 py-3 text-xs">
                        {row.subcategories.length > 1 && (
                          <div>
                            <h3 className="text-slate-500">{t("Subcategories")}</h3>
                            <ul className="mt-1.5 space-y-1.5">
                              {row.subcategories.map((subcategory) => (
                                <li
                                  key={subcategory.name}
                                  className="flex items-center gap-3"
                                >
                                  <span className="min-w-0 flex-1 truncate">
                                    {subcategory.name}
                                    <span className="ml-2 text-slate-500">
                                      {t(subcategory.count === 1 ? "{count} txn" : "{count} txns", { count: subcategory.count })}
                                    </span>
                                  </span>
                                  <span className="tabular-nums text-slate-500">
                                    {((subcategory.amount / row.amount) * 100).toFixed(1)}%
                                  </span>
                                  <span className="font-medium tabular-nums">
                                    {money(subcategory.amount)}
                                  </span>
                                </li>
                              ))}
                            </ul>
                          </div>
                        )}
                        <div>
                          <h3 className="text-slate-500">{t("Latest transactions")}</h3>
                          <ul className="mt-1.5 space-y-1.5">
                            {row.latest.map(({ transaction, amount }) => (
                              <li
                                key={transaction.id}
                                className="flex items-center gap-3"
                              >
                                <span className="min-w-0 flex-1 truncate">
                                  {transaction.description || row.name}
                                </span>
                                <span className="text-slate-500">
                                  {shortDate(parseDate(transaction.transaction_date))}
                                </span>
                                <span className="font-medium tabular-nums">
                                  {money(amount)}
                                </span>
                              </li>
                            ))}
                          </ul>
                        </div>
                      </div>
                    )}
                  </li>
                );
              })}
            </ul>
          ) : (
            <p className="flex flex-1 items-center justify-center py-10 text-sm text-slate-500">
              {t("No expenses recorded {period}.", { period: periodName(period) })}
            </p>
          )}
          <Pagination
            page={categoryPage.page}
            total={report.categoryRows.length}
            label={t("categories")}
            onChange={categoryPage.setPage}
            className="mt-4 !px-0 !pb-0"
          />
        </article>
      </section>

      <section data-tint="sky" className="overflow-hidden rounded-2xl border border-slate-200 bg-surface shadow-sm">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 px-5 py-4">
          <div>
            <h2 className="flex items-center gap-2 font-semibold text-slate-900"><IconTile name="calendar" />{t("Recent transactions")}</h2>
          </div>
        </div>
        {report.latestTransactions.length ? (
          <ul className="divide-y divide-slate-100">
            {report.latestTransactions.map((transaction) => {
              const income = isIncome(transaction);
              const found = data?.categories.find((item) => item.id === transaction.category_id);
              const category = found && (found.is_system ? t(found.name) : found.name);
              const account = data?.accounts.find((item) => item.id === transaction.account_id)?.name;
              const currency = data?.currencies.find((item) => item.id === transaction.currency_id);
              const direction = income ? "+" : isExpense(transaction) ? "−" : "";
              return (
                <li key={transaction.id} className="flex items-center gap-3 px-5 py-4 transition hover:bg-slate-50 sm:gap-4">
                  <span className={`flex size-10 shrink-0 items-center justify-center rounded-xl text-sm font-bold ${income ? "bg-emerald-50 text-emerald-700" : "bg-slate-100 text-slate-600"}`} aria-hidden="true">
                    {income ? "↙" : isExpense(transaction) ? "↗" : "↔"}
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-sm font-semibold text-slate-900">
                      {transaction.description || category || (income ? t("Income") : t("Transaction"))}
                    </span>
                    <span className="mt-1 block truncate text-xs text-slate-500">
                      {[category, account, formatDate(parseDate(transaction.transaction_date))].filter(Boolean).join(" · ")}
                    </span>
                  </span>
                  <span className={`shrink-0 text-sm font-semibold tabular-nums ${income ? "text-emerald-700" : "text-slate-900"}`}>
                    {direction}{formatMoney(Number(transaction.amount), currency?.code ?? "", currency?.symbol ?? "")}
                  </span>
                </li>
              );
            })}
          </ul>
        ) : (
          <div className="px-5 py-9 text-center">
            <p className="text-sm font-medium text-slate-700">{t("No transactions yet")}</p>
            <p className="mt-1 text-xs text-slate-500">{t("Add your first transaction to start seeing account activity here.")}</p>
          </div>
        )}
        {report.latestTransactions.length > 0 && (
          <div className="border-t border-slate-100 px-5 py-3 text-right">
            <button type="button" onClick={onViewTransactions} className="text-sm font-semibold text-orange-700 hover:text-orange-800">
              {t("View all transactions")} <span aria-hidden="true">→</span>
            </button>
          </div>
        )}
      </section>

      <section className="grid gap-4 lg:grid-cols-3">
        <article data-tint="mint" className={`${cardClass} p-5`}>
          <div className="mb-5 flex items-center justify-between">
            <div>
              <h2 className="flex items-center gap-2 font-semibold text-slate-900"><IconTile name="chart" className="bg-amber-50 text-amber-600" />{t("Budget progress")}</h2>
            </div>
            <span className="text-xs text-orange-700">
              {t("{count} active", { count: report.activeBudgets.length })}
            </span>
          </div>
          <div className="space-y-5">
            {report.activeBudgets.length ? (
              report.activeBudgets.map((budget) => {
                const amount = budget.budgetTotal;
                const used = budget.budgetUsed;
                const percent = amount > 0 ? Math.min((used / amount) * 100, 100) : 0;
                return (
                  <div key={budget.id}>
                    <div className="mb-2 flex items-center justify-between gap-3 text-xs">
                      <span className="truncate text-slate-700">{budget.name}</span>
                      <span className="shrink-0 text-slate-500">
                        {formatMoney(used, report.currencyCode, report.currencySymbol)} /{" "}
                        {formatMoney(amount, report.currencyCode, report.currencySymbol)}
                      </span>
                    </div>
                    <div className="h-2 overflow-hidden rounded-full bg-slate-100">
                      <div
                        className="bar-grow h-full rounded-full bg-orange-500"
                        style={{ width: `${percent}%` }}
                      />
                    </div>
                  </div>
                );
              })
            ) : (
              <PandaEmpty title={t("No budgets yet")} className="py-2" />
            )}
          </div>
        </article>

        <article data-tint="pink" className={`${cardClass} p-5`}>
          <div className="mb-5 flex items-center justify-between">
            <div>
              <h2 className="flex items-center gap-2 font-semibold text-slate-900"><IconTile name="target" className="bg-emerald-50 text-emerald-600" />{t("Savings goals")}</h2>
            </div>
            <span className="text-xs text-emerald-700">
              {t("{count} in progress", { count: report.activeGoals.length })}
            </span>
          </div>
          <div className="space-y-3">
            {report.activeGoals.length ? (
              report.activeGoals.map((goal) => {
                const target = goal.reportTarget;
                const current = goal.reportCurrent;
                const percent = target > 0 ? Math.min((current / target) * 100, 100) : 0;
                return (
                  <div
                    key={goal.id}
                    className="rounded-xl border border-slate-200 bg-slate-50 p-4"
                  >
                    <div className="flex items-center justify-between gap-3">
                      <span className="truncate text-sm font-medium text-slate-900">
                        {goal.name}
                      </span>
                      <span className="text-xs font-semibold text-emerald-700">
                        {Math.round(percent)}%
                      </span>
                    </div>
                    <div className="mt-3 h-2 overflow-hidden rounded-full bg-slate-200">
                      <div
                        className="bar-grow h-full rounded-full bg-emerald-500"
                        style={{ width: `${percent}%` }}
                      />
                    </div>
                    <p className="mt-2 text-xs text-slate-500">
                      {t("{amount} of {total}", {
                        amount: formatMoney(current, report.currencyCode, report.currencySymbol),
                        total: formatMoney(target, report.currencyCode, report.currencySymbol),
                      })}
                    </p>
                  </div>
                );
              })
            ) : (
              <PandaEmpty title={t("No goals yet")} className="py-2" />
            )}
          </div>
        </article>

        <article data-tint="lemon" className={`${cardClass} relative flex flex-col justify-between p-5`}>
          <PandaFace className="panda-float absolute right-4 top-4 size-14" />
          <div>
            <span className="inline-flex rounded-full bg-orange-50 px-3 py-1 text-xs font-semibold text-orange-700">
              {t("Panda’s tip")}
            </span>
            <h2 className="mt-4 text-lg font-semibold text-slate-900">
              {topBudget && Number(topBudget.total_amount) > 0
                ? t("{name} budget update", { name: topBudget.name })
                : t("A note for your finances")}
            </h2>
            <p className="mt-2 text-sm leading-6 text-slate-600">{insight}</p>
            {topGoal && (
              <p className="mt-4 text-xs text-slate-500">
                {t("Next goal: {name} · {percent}% complete", {
                  name: topGoal.name,
                  percent: Math.round((topGoal.reportCurrent / Math.max(topGoal.reportTarget, 1)) * 100),
                })}
              </p>
            )}
          </div>
          {upcomingBill && (
            <div className="mt-6 rounded-xl border border-slate-200 bg-slate-50 p-3">
              <p className="text-xs text-slate-500">{t("Next bill")}</p>
              <div className="mt-1 flex items-center justify-between gap-3 text-sm">
                <span className="truncate text-slate-700">
                  {upcomingBill.name}
                </span>
                <span className="shrink-0 font-medium text-orange-700">
                  {formatDate(parseDate(upcomingBill.due_date))}
                </span>
              </div>
            </div>
          )}
        </article>
      </section>

      <p className="pb-2 text-xs text-slate-500">
        {t("Totals in {code}. Amounts without an exchange rate are left out.", { code: report.currencyCode })}
      </p>
    </div>
  );
}

