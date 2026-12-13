"use client";

import { useEffect, useMemo, useState } from "react";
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

type Period = "week" | "month" | "year";
type DateRange = { start: Date; end: Date };
type ChartBucket = { label: string; income: number; expense: number };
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

const chartColors = ["#ff914d", "#a78bfa", "#34d399", "#fbbf24", "#38bdf8"];

function parseDate(value: string): Date {
  const [year, month, day] = value.slice(0, 10).split("-").map(Number);
  return new Date(year, month - 1, day);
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
  const rates = exchangeRates
    .filter((rate) => rate.effective_date.slice(0, 10) <= asOf)
    .sort((left, right) =>
      right.effective_date.localeCompare(left.effective_date),
    );

  const direct = rates.find(
    (rate) =>
      rate.base_currency_id === fromCurrencyId &&
      rate.target_currency_id === toCurrencyId,
  );
  if (direct) {
    const value = Number(direct.rate);
    return Number.isFinite(value) && value > 0 ? value : null;
  }

  const inverse = rates.find(
    (rate) =>
      rate.base_currency_id === toCurrencyId &&
      rate.target_currency_id === fromCurrencyId,
  );
  const value = inverse ? Number(inverse.rate) : 0;
  return Number.isFinite(value) && value > 0 ? 1 / value : null;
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

function formatMoney(
  value: number,
  currencyCode: string,
  currencySymbol: string,
): string {
  const amount = Math.round(value).toLocaleString();
  if (!/^[A-Z]{3}$/i.test(currencyCode)) {
    const usableSymbol = currencySymbol.trim();
    return usableSymbol && !/^\d+$/.test(usableSymbol)
      ? `${usableSymbol} ${amount}`
      : amount;
  }

  try {
    return new Intl.NumberFormat(undefined, {
      style: "currency",
      currency: currencyCode.toUpperCase(),
      maximumFractionDigits: 0,
    }).format(value);
  } catch {
    return `${currencySymbol.trim() || currencyCode} ${amount}`;
  }
}

function periodName(period: Period): string {
  return period === "week" ? "this week" : period === "month" ? "this month" : "this year";
}

function changeLabel(current: number, previous: number): string {
  if (previous === 0) {
    return current === 0 ? "No change from prior period" : "New this period";
  }

  const percentage = ((current - previous) / Math.abs(previous)) * 100;
  const sign = percentage > 0 ? "+" : "";
  return `${sign}${percentage.toFixed(1)}% vs previous period`;
}

function createChartBuckets(period: Period): ChartBucket[] {
  const labels =
    period === "week"
      ? ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"]
      : period === "month"
        ? ["Week 1", "Week 2", "Week 3", "Week 4", "Week 5"]
        : ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

  return labels.map((label) => ({ label, income: 0, expense: 0 }));
}

function getBucketIndex(transaction: Transaction, period: Period): number {
  const date = parseDate(transaction.transaction_date);
  if (period === "week") {
    return (date.getDay() + 6) % 7;
  }
  if (period === "month") {
    return Math.min(Math.floor((date.getDate() - 1) / 7), 4);
  }
  return date.getMonth();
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
    categories: categories.filter((category) => category.user_id === userId),
    currencies,
    exchangeRates,
  };
}

function SummaryCard({
  label,
  value,
  note,
  accent,
  mark,
}: {
  label: string;
  value: string;
  note: string;
  accent: string;
  mark: string;
}) {
  return (
    <article className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
      <div className="flex items-start justify-between gap-3">
        <div>
          <p className="text-sm text-slate-500">{label}</p>
          <p className="mt-2 text-2xl font-semibold tracking-tight text-slate-950">
            {value}
          </p>
        </div>
        <span
          className="flex size-10 items-center justify-center rounded-xl text-sm font-bold"
          style={{ backgroundColor: `${accent}22`, color: accent }}
          aria-hidden="true"
        >
          {mark}
        </span>
      </div>
      <p className="mt-3 text-xs" style={{ color: accent }}>
        {note}
      </p>
    </article>
  );
}

export function OverviewDashboard({ user }: { user: User }) {
  const [period, setPeriod] = useState<Period>("month");
  const [data, setData] = useState<OverviewData | null>(null);
  const [loading, setLoading] = useState(true);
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
  }, [user.id]);

  const report = useMemo(() => {
    if (!data) {
      return null;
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
    const currencyCode = targetCurrency?.code ?? "USD";
    const currencySymbol = targetCurrency?.symbol ?? "$";
    const hasValidCurrencyCode = /^[A-Z]{3}$/i.test(currencyCode);
    const currencyLabel = hasValidCurrencyCode
      ? currencyCode.toUpperCase()
      : targetCurrency
        ? targetCurrency.name || "Unknown currency"
        : "Unknown currency";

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

    const totalByKind = (transactions: Transaction[], predicate: (transaction: Transaction) => boolean) =>
      transactions.reduce((total, transaction) => {
        if (!predicate(transaction)) {
          return total;
        }
        const converted = amountInTarget(
          Number(transaction.amount),
          transaction.currency_id,
          parseDate(transaction.transaction_date),
        );
        return total + (converted ?? 0);
      }, 0);

    const currentTransactions = data.transactions.filter((transaction) =>
      isWithin(transaction.transaction_date, range),
    );
    const previousTransactions = data.transactions.filter((transaction) =>
      isWithin(transaction.transaction_date, previous),
    );

    const income = totalByKind(currentTransactions, isIncome);
    const expenses = totalByKind(currentTransactions, isExpense);
    const previousIncome = totalByKind(previousTransactions, isIncome);
    const previousExpenses = totalByKind(previousTransactions, isExpense);
    const savings = income - expenses;
    const savingsRate = income > 0 ? (savings / income) * 100 : 0;

    const balanceAt = (through: Date) => {
      const openingBalance = data.accounts
        .filter(
          (account) =>
            account.is_active &&
            parseDate(account.opening_balance_date) <= through,
        )
        .reduce((total, account) => {
          const converted = amountInTarget(
            Number(account.opening_balance),
            account.currency_id,
            parseDate(account.opening_balance_date),
          );
          return total + (converted ?? 0);
        }, 0);

      const accountActivity = data.transactions.reduce((total, transaction) => {
        const transactionDate = parseDate(transaction.transaction_date);
        if (transactionDate > through || (!isIncome(transaction) && !isExpense(transaction))) {
          return total;
        }
        const converted = amountInTarget(
          Number(transaction.amount),
          transaction.currency_id,
          transactionDate,
        );
        if (converted === null) {
          return total;
        }
        return total + (isIncome(transaction) ? converted : -converted);
      }, 0);

      return openingBalance + accountActivity;
    };

    const previousBalance = balanceAt(previous.end);
    const balance = balanceAt(range.end);

    const chartBuckets = createChartBuckets(period);
    currentTransactions.forEach((transaction) => {
      const bucket = chartBuckets[getBucketIndex(transaction, period)];
      const converted = amountInTarget(
        Number(transaction.amount),
        transaction.currency_id,
        parseDate(transaction.transaction_date),
      );
      if (!bucket || converted === null) {
        return;
      }
      if (isIncome(transaction)) {
        bucket.income += converted;
      } else if (isExpense(transaction)) {
        bucket.expense += converted;
      }
    });

    const categoryNames = new Map(
      data.categories.map((category) => [category.id, category.name]),
    );
    const categoryTotals = new Map<string, number>();
    currentTransactions.filter(isExpense).forEach((transaction) => {
      const converted = amountInTarget(
        Number(transaction.amount),
        transaction.currency_id,
        parseDate(transaction.transaction_date),
      );
      if (converted === null) {
        return;
      }
      const name = transaction.category_id
        ? categoryNames.get(transaction.category_id) ?? "Other"
        : "Other";
      categoryTotals.set(name, (categoryTotals.get(name) ?? 0) + converted);
    });
    const expensesByCategory = Array.from(categoryTotals, ([name, amount]) => ({
      name,
      amount,
    }))
      .sort((left, right) => right.amount - left.amount)
      .slice(0, 5);
    const expenseTotal = expensesByCategory.reduce(
      (total, category) => total + category.amount,
      0,
    );
    let gradientPosition = 0;
    const donutGradient = expensesByCategory.length
      ? `conic-gradient(${expensesByCategory
          .map((category, index) => {
            const start = gradientPosition;
            gradientPosition += (category.amount / expenseTotal) * 100;
            return `${chartColors[index % chartColors.length]} ${start}% ${gradientPosition}%`;
          })
          .join(", ")})`
      : "#e2e8f0";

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

    return {
      range,
      currencyCode,
      currencySymbol,
      currencyLabel,
      hasValidCurrencyCode,
      targetCurrencyId,
      balance,
      previousBalance,
      income,
      expenses,
      previousIncome,
      previousExpenses,
      savings,
      savingsRate,
      chartBuckets,
      expensesByCategory,
      expenseTotal,
      donutGradient,
      activeBudgets,
      activeGoals,
      upcomingBills,
    };
  }, [data, period, user.settings?.default_currency_id]);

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

  if (loading) {
    return (
      <div className="rounded-2xl border border-slate-200 bg-white p-8 text-sm text-slate-600 shadow-sm">
        Loading your financial overview...
      </div>
    );
  }

  if (error || !report) {
    return (
      <div
        role="alert"
        className="rounded-2xl border border-red-200 bg-red-50 p-6 text-sm text-red-700"
      >
        <p>{error ?? "No report data is available."}</p>
        <button
          type="button"
          onClick={() => void loadOverview()}
          className="mt-4 rounded-lg border border-red-200 px-3 py-2 font-semibold hover:bg-red-100"
        >
          Try again
        </button>
      </div>
    );
  }

  const chartMax = Math.max(
    1,
    ...report.chartBuckets.flatMap((bucket) => [bucket.income, bucket.expense]),
  );
  const periodCaption = `${report.range.start.toLocaleDateString()} - ${report.range.end.toLocaleDateString()}`;
  const savingsTone = report.savings >= 0 ? "#ff914d" : "#fb7185";
  const topBudget = report.activeBudgets[0];
  const topGoal = report.activeGoals[0];
  const upcomingBill = report.upcomingBills[0];
  const insight = topBudget
    ? `${topBudget.name} is ${Math.round(
        topBudget.budgetTotal > 0
          ? (topBudget.budgetUsed / topBudget.budgetTotal) * 100
          : 0,
      )}% used. Keep an eye on spending for ${periodName(period)}.`
    : report.savingsRate >= 20
      ? `You're saving ${report.savingsRate.toFixed(1)}% of your income ${periodName(period)}. Keep it up.`
      : upcomingBill
        ? `${upcomingBill.name} is due on ${parseDate(upcomingBill.due_date).toLocaleDateString()}.`
        : "Add a budget or savings goal to get a more personal financial snapshot.";

  return (
    <div className="mx-auto max-w-[1500px] space-y-5">
      <header className="flex flex-col justify-between gap-4 xl:flex-row xl:items-center">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-slate-950 sm:text-3xl">
            Welcome back, {user.name.split(" ")[0]}
          </h1>
          <p className="mt-1 text-sm text-slate-500">
            Here&apos;s your financial snapshot and cashflow performance.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-3">
          <div className="flex rounded-xl border border-slate-200 bg-white p-1">
            {(["week", "month", "year"] as const).map((value) => (
              <button
                key={value}
                type="button"
                onClick={() => setPeriod(value)}
                aria-pressed={period === value}
                className={`rounded-lg px-3 py-2 text-xs font-medium capitalize transition ${
                  period === value
                    ? "bg-indigo-100 text-indigo-700"
                    : "text-slate-500 hover:text-slate-900"
                }`}
              >
                {value === "week"
                  ? "Weekly"
                  : value === "month"
                    ? "Monthly"
                    : "Yearly"}
              </button>
            ))}
          </div>
          <button
            type="button"
            onClick={exportReport}
            className="rounded-xl border border-slate-200 bg-white px-4 py-2.5 text-sm font-medium text-slate-700 transition hover:bg-slate-50"
          >
            Export summary
          </button>
        </div>
      </header>

      <p className="text-xs text-slate-500">
        Reporting period: {periodCaption} · {report.currencyLabel}
      </p>
      {!report.hasValidCurrencyCode && (
        <p
          role="status"
          className="rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-900"
        >
          Currency code “{report.currencyCode}” is invalid. Update it to a
          three-letter code in Currencies &amp; rates for correct formatting.
        </p>
      )}

      <section className="grid gap-4 sm:grid-cols-2 2xl:grid-cols-4">
        <SummaryCard
          label="Total balance"
          value={formatMoney(report.balance, report.currencyCode, report.currencySymbol)}
          note={changeLabel(report.balance, report.previousBalance)}
          accent="#a78bfa"
          mark="B"
        />
        <SummaryCard
          label="Total income"
          value={formatMoney(report.income, report.currencyCode, report.currencySymbol)}
          note={changeLabel(report.income, report.previousIncome)}
          accent="#ff914d"
          mark="+"
        />
        <SummaryCard
          label="Total expenses"
          value={formatMoney(report.expenses, report.currencyCode, report.currencySymbol)}
          note={changeLabel(report.expenses, report.previousExpenses)}
          accent="#64748b"
          mark="-"
        />
        <SummaryCard
          label="Savings"
          value={formatMoney(report.savings, report.currencyCode, report.currencySymbol)}
          note={`${report.savingsRate.toFixed(1)}% savings rate`}
          accent={savingsTone}
          mark="%"
        />
      </section>

      <section className="grid gap-5 xl:grid-cols-[minmax(0,1.8fr)_minmax(280px,0.9fr)]">
        <article className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div>
              <h2 className="font-semibold text-slate-900">Income vs expenses</h2>
              <p className="mt-1 text-xs text-slate-500">
                Cashflow for {periodName(period)}
              </p>
            </div>
            <div className="flex gap-4 text-xs text-slate-600">
              <span className="flex items-center gap-2">
                <i className="size-2 rounded-full bg-[#ff914d]" />
                Income
              </span>
              <span className="flex items-center gap-2">
                <i className="size-2 rounded-full bg-slate-400" />
                Expenses
              </span>
            </div>
          </div>
          <div className="mt-5 h-56 w-full">
            <svg
              viewBox="0 0 600 220"
              preserveAspectRatio="none"
              role="img"
              aria-label={`Income and expenses chart for ${periodName(period)}`}
              className="h-full w-full"
            >
              {[0, 1, 2, 3].map((line) => {
                const y = 20 + line * 48;
                return (
                  <line
                    key={line}
                    x1="0"
                    x2="600"
                    y1={y}
                    y2={y}
                    stroke="#e2e8f0"
                    strokeDasharray="4 5"
                  />
                );
              })}
              {report.chartBuckets.map((bucket, index) => {
                const slot = 600 / report.chartBuckets.length;
                const center = slot * (index + 0.5);
                const incomeHeight = (bucket.income / chartMax) * 140;
                const expenseHeight = (bucket.expense / chartMax) * 140;
                return (
                  <g key={bucket.label}>
                    <rect
                      x={center - 24}
                      y={180 - incomeHeight}
                      width="20"
                      height={incomeHeight}
                      rx="6"
                      fill="#ff914d"
                    />
                    <rect
                      x={center + 3}
                      y={180 - expenseHeight}
                      width="20"
                      height={expenseHeight}
                      rx="6"
                      fill="#94a3b8"
                    />
                    <text
                      x={center}
                      y="207"
                      textAnchor="middle"
                      fill="#64748b"
                      fontSize="11"
                    >
                      {bucket.label}
                    </text>
                  </g>
                );
              })}
            </svg>
          </div>
        </article>

        <article className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
          <h2 className="font-semibold text-slate-900">Expense breakdown</h2>
          <p className="mt-1 text-xs text-slate-500">
            Spending by category {periodName(period)}
          </p>
          <div className="mt-5 flex justify-center">
            <div
              className="relative flex size-36 items-center justify-center rounded-full"
              style={{ background: report.donutGradient }}
              role="img"
              aria-label={`Expense total ${formatMoney(report.expenseTotal, report.currencyCode, report.currencySymbol)}`}
            >
              <div className="flex size-24 flex-col items-center justify-center rounded-full bg-white">
                <span className="text-xs text-slate-500">Total</span>
                <span className="mt-1 text-sm font-semibold text-slate-900">
                  {formatMoney(report.expenseTotal, report.currencyCode, report.currencySymbol)}
                </span>
              </div>
            </div>
          </div>
          <div className="mt-5 space-y-2.5">
            {report.expensesByCategory.length ? (
              report.expensesByCategory.map((category, index) => (
                <div
                  key={category.name}
                  className="flex items-center justify-between gap-3 text-xs"
                >
                  <span className="flex min-w-0 items-center gap-2 text-slate-700">
                    <i
                      className="size-2 shrink-0 rounded-full"
                      style={{
                        backgroundColor: chartColors[index % chartColors.length],
                      }}
                    />
                    <span className="truncate">{category.name}</span>
                  </span>
                  <span className="shrink-0 text-slate-700">
                    {formatMoney(category.amount, report.currencyCode, report.currencySymbol)}
                  </span>
                </div>
              ))
            ) : (
              <p className="text-xs text-slate-500">
                No expenses recorded {periodName(period)}.
              </p>
            )}
          </div>
        </article>
      </section>

      <section className="grid gap-5 lg:grid-cols-3">
        <article className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
          <div className="mb-5 flex items-center justify-between">
            <div>
              <h2 className="font-semibold text-slate-900">Budget progress</h2>
              <p className="mt-1 text-xs text-slate-500">Active plans</p>
            </div>
            <span className="text-xs text-orange-700">
              {report.activeBudgets.length} active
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
                    <div className="h-2 overflow-hidden rounded-full bg-slate-200">
                      <div
                        className="h-full rounded-full bg-[#ffad25]"
                        style={{ width: `${percent}%` }}
                      />
                    </div>
                  </div>
                );
              })
            ) : (
              <p className="text-sm text-slate-500">
                Create a budget to track spending progress here.
              </p>
            )}
          </div>
        </article>

        <article className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
          <div className="mb-5 flex items-center justify-between">
            <div>
              <h2 className="font-semibold text-slate-900">Savings goals</h2>
              <p className="mt-1 text-xs text-slate-500">Your progress</p>
            </div>
            <span className="text-xs text-emerald-700">
              {report.activeGoals.length} in progress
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
                        className="h-full rounded-full bg-[#ff914d]"
                        style={{ width: `${percent}%` }}
                      />
                    </div>
                    <p className="mt-2 text-xs text-slate-500">
                      {formatMoney(current, report.currencyCode, report.currencySymbol)} of{" "}
                      {formatMoney(target, report.currencyCode, report.currencySymbol)}
                    </p>
                  </div>
                );
              })
            ) : (
              <p className="text-sm text-slate-500">
                Set a savings goal to see your progress here.
              </p>
            )}
          </div>
        </article>

        <article className="flex flex-col justify-between rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
          <div>
            <span className="inline-flex rounded-full bg-violet-100 px-3 py-1 text-xs font-semibold text-violet-700">
              Your snapshot
            </span>
            <h2 className="mt-4 text-lg font-semibold text-slate-900">
              {topBudget && Number(topBudget.total_amount) > 0
                ? `${topBudget.name} budget update`
                : "A note for your finances"}
            </h2>
            <p className="mt-2 text-sm leading-6 text-slate-600">{insight}</p>
            {topGoal && (
              <p className="mt-4 text-xs text-slate-500">
                Next goal: {topGoal.name} ·{" "}
                {Math.round(
                  (topGoal.reportCurrent /
                    Math.max(topGoal.reportTarget, 1)) *
                    100,
                )}
                % complete
              </p>
            )}
          </div>
          {upcomingBill && (
            <div className="mt-6 rounded-xl border border-slate-200 bg-slate-50 p-3">
              <p className="text-xs text-slate-500">Next bill</p>
              <div className="mt-1 flex items-center justify-between gap-3 text-sm">
                <span className="truncate text-slate-700">
                  {upcomingBill.name}
                </span>
                <span className="shrink-0 font-medium text-orange-700">
                  {parseDate(upcomingBill.due_date).toLocaleDateString()}
                </span>
              </div>
            </div>
          )}
        </article>
      </section>

      <p className="pb-2 text-xs text-slate-500">
        Totals are shown in {report.currencyCode}. Foreign-currency values without
        an available exchange rate are excluded from converted totals.
      </p>
    </div>
  );
}
