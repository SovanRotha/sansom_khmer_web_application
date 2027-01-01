"use client";

import Image from "next/image";
import { useEffect, useRef, useState, type MouseEvent } from "react";
import { getStorageUrl, transactionsApi, type FinancialAccount, type Transaction } from "@/lib/api";
import { accountMoneyParts, accountMovements, formatAccountMoney } from "@/lib/accounts";
import { formatRecordDate, parseRecordDate } from "@/lib/dates";
import { useCachedState } from "@/lib/page-cache";
import { Skeleton } from "./motion";
import type { TransactionType } from "./quick-add";
import { useT } from "@/lib/i18n";
import { formatDate } from "@/lib/language";
import { recordTint } from "@/lib/tints";

const typeDetails: Record<string, { icon: string; label: string }> = {
  cash: { icon: "💵", label: "Cash" },
  bank: { icon: "🏦", label: "Bank account" },
  checking: { icon: "🏦", label: "Checking account" },
  savings: { icon: "🌱", label: "Normal savings" },
  fixed_savings: { icon: "🔒", label: "Fixed savings" },
  credit_card: { icon: "💳", label: "Credit card" },
  investment: { icon: "📈", label: "Investment account" },
  wallet: { icon: "👛", label: "Digital wallet" },
  loan: { icon: "🧾", label: "Loan" },
};
const LATEST = 3;
/** Rows shown in the activity list before "Show more". */
const PAGE = 60;
/** Money in green, money out red and a transfer blue, as in the Transactions table. */
function amountColor(transaction: Transaction, amount: number): string {
  if (transaction.type.toLowerCase().includes("transfer")) return "text-sky-600";
  return amount > 0 ? "text-emerald-600" : "text-rose-600";
}
const focusRing = "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-orange-400";

function Money({ amount, account, className }: { amount: number; account: FinancialAccount; className: string }) {
  const { sign, before, whole, fraction, after } = accountMoneyParts(amount, account);
  return (
    <span className={`font-semibold tracking-tight tabular-nums ${className}`}>
      {sign}
      {before}
      {whole}
      <span className="text-[0.6em] text-slate-500">
        {fraction}
        {after}
      </span>
    </span>
  );
}

/** The balance, and for a moment by how much it has just changed. */
function Balance({ account }: { account: FinancialAccount }) {
  const t = useT();
  const balance = account.current_balance;
  const [last, setLast] = useState({ balance, change: 0 });
  if (last.balance !== balance) {
    const change = typeof balance === "number" && typeof last.balance === "number" ? balance - last.balance : 0;
    setLast({ balance, change });
  }

  if (typeof balance !== "number") {
    if (balance === null) return <p className="text-sm text-slate-500">{t("Needs an exchange rate")}</p>;
    return (
      <span role="status">
        <span className="sr-only">{t("Loading…")}</span>
        <Skeleton className="h-9 w-36" />
      </span>
    );
  }
  return (
    <p className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
      <Money amount={balance} account={account} className={`text-4xl ${balance < 0 ? "text-red-600" : "text-slate-950"}`} />
      {last.change !== 0 && (
        <span
          key={balance}
          role="status"
          className={`balance-change rounded-full px-2.5 py-1 text-sm font-semibold tabular-nums ${
            last.change > 0 ? "bg-emerald-50 text-emerald-700" : "bg-rose-50 text-rose-700"
          }`}
        >
          {last.change > 0 ? "+" : ""}
          {formatAccountMoney(last.change, account)}
        </span>
      )}
    </p>
  );
}

function FixedTerm({ account }: { account: FinancialAccount }) {
  const t = useT();
  if (!account.matures_on) return null;
  const start = parseRecordDate(account.opening_balance_date).getTime();
  const end = parseRecordDate(account.matures_on).getTime();
  const passed = Math.min(1, Math.max(0, (new Date().getTime() - start) / Math.max(1, end - start)));
  return (
    <div className="rounded-xl bg-amber-50 px-3.5 py-3 text-sm text-amber-900">
      <p className="font-medium">
        {t(account.is_locked ? "Locked until {date}" : "Term ended {date}", { date: formatRecordDate(account.matures_on) })}
      </p>
      <div
        role="progressbar"
        aria-label={t("Part of the term that has passed")}
        aria-valuenow={Math.round(passed * 100)}
        className="mt-2 h-1.5 overflow-hidden rounded-full bg-amber-200"
      >
        <div className="h-full rounded-full bg-amber-700" style={{ width: `${passed * 100}%` }} />
      </div>
    </div>
  );
}

function AccountCard({
  account,
  transactions,
  onMove,
  onEdit,
  onDelete,
  onOpen,
}: {
  account: FinancialAccount;
  transactions: Transaction[];
  onMove: (type: TransactionType, accountId: number) => void;
  onEdit: () => void;
  onDelete: () => void;
  onOpen: () => void;
}) {
  const t = useT();
  const details = typeDetails[account.account_type] ?? typeDetails.bank;
  const logo = getStorageUrl(account.institution?.logo);
  const movements = accountMovements(account, transactions);
  const now = new Date();
  const thisMonth = movements.filter(
    ({ date }) => date <= now && date.getMonth() === now.getMonth() && date.getFullYear() === now.getFullYear(),
  );
  const moneyIn = thisMonth.reduce((sum, { amount }) => sum + Math.max(0, amount), 0);
  const moneyOut = thisMonth.reduce((sum, { amount }) => sum + Math.min(0, amount), 0);
  const ending = account.account_number_masked?.replace(/[•*\s]/g, "");
  const moves: { type: TransactionType; label: string; icon: string }[] = [
    { type: "income", label: t("Money in"), icon: "M12 5v14M6 13l6 6 6-6" },
    { type: "expense", label: t("Money out"), icon: "M12 19V5M6 11l6-6 6 6" },
    { type: "transfer", label: t("Transfer"), icon: "M4 8h15l-4-4M20 16H5l4 4" },
  ];

  /** A click anywhere on the card opens its transactions, except on its own buttons. */
  function open(event: MouseEvent<HTMLElement>) {
    if ((event.target as HTMLElement).closest("button, a, input, select, textarea")) return;
    if (window.getSelection()?.toString()) return;
    onOpen();
  }

  return (
    <article
      aria-label={account.name}
      data-tint={recordTint(account.id)}
      onClick={open}
      className={`flex cursor-pointer flex-col gap-4 rounded-2xl border border-slate-200 bg-surface p-5 shadow-sm transition hover:border-orange-300 hover:shadow-md ${account.is_active ? "" : "opacity-60"}`}
    >
      <header className="flex items-center gap-3">
        {logo ? (
          <Image src={logo} alt="" width={44} height={44} unoptimized className="size-11 shrink-0 rounded-xl border border-slate-200 object-cover" />
        ) : (
          <span aria-hidden="true" className="icon-tile flex size-11 shrink-0 items-center justify-center rounded-xl bg-orange-50 text-xl">
            {details.icon}
          </span>
        )}
        <div className="min-w-0 flex-1">
          <h3 className="truncate font-semibold text-slate-950">{account.name}</h3>
          <p className="truncate text-xs text-slate-500">
            {[t(details.label), account.institution?.name, ending && `•••• ${ending}`, !account.is_active && t("Not active")]
              .filter(Boolean)
              .join(" · ")}
          </p>
        </div>
        <div className="flex shrink-0 gap-0.5">
          <button type="button" onClick={onEdit} aria-label={t("Edit {name}", { name: account.name })} title={t("Edit")} className={`flex size-9 items-center justify-center rounded-lg text-slate-500 transition hover:bg-slate-100 hover:text-slate-900 ${focusRing}`}>
            <svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" className="size-4.5"><path d="M4 20h4L19 9l-4-4L4 16zM13 7l4 4" /></svg>
          </button>
          <button type="button" onClick={onDelete} aria-label={t("Delete {name}", { name: account.name })} title={t("Delete")} className={`flex size-9 items-center justify-center rounded-lg text-slate-500 transition hover:bg-red-50 hover:text-red-600 ${focusRing}`}>
            <svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" className="size-4.5"><path d="M5 7h14M10 7V4h4v3M7 7l1 13h8l1-13" /></svg>
          </button>
        </div>
      </header>

      <div>
        <p className="mb-1 text-xs font-medium text-slate-500">{t("Balance")}</p>
        <Balance account={account} />
        {typeof account.current_balance === "number" && account.current_balance < 0 && (
          <p className="mt-2 text-sm text-red-600">
            {t("More has gone out than this account held. Look for repeated transactions, or edit the opening balance.")}
          </p>
        )}
      </div>

      <div className="grid grid-cols-3 gap-2">
        {moves.map(({ type, label, icon }) => {
          const isBlocked = !account.is_active || (type !== "income" && Boolean(account.is_locked));
          return (
            <button
              key={type}
              type="button"
              disabled={isBlocked}
              onClick={() => onMove(type, account.id)}
              className={`flex flex-col items-center gap-1 rounded-xl border border-slate-200 px-1 py-2.5 text-xs font-semibold text-slate-700 transition hover:border-orange-300 hover:bg-orange-50 hover:text-orange-800 disabled:cursor-not-allowed disabled:opacity-40 disabled:hover:border-slate-200 disabled:hover:bg-transparent disabled:hover:text-slate-700 ${focusRing}`}
            >
              <svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className="size-5"><path d={icon} /></svg>
              {label}
            </button>
          );
        })}
      </div>

      <FixedTerm account={account} />

      <div className="mt-auto border-t border-slate-100 pt-4">
        <dl className="grid grid-cols-2 gap-3 text-sm">
          <div>
            <dt className="text-xs text-slate-500">{t("In this month")}</dt>
            <dd className={`mt-0.5 font-semibold tabular-nums ${moneyIn > 0 ? "text-emerald-700" : "text-slate-500"}`}>{moneyIn > 0 ? "+" : ""}{formatAccountMoney(moneyIn, account)}</dd>
          </div>
          <div>
            <dt className="text-xs text-slate-500">{t("Out this month")}</dt>
            <dd className={`mt-0.5 font-semibold tabular-nums ${moneyOut < 0 ? "text-rose-700" : "text-slate-500"}`}>{formatAccountMoney(moneyOut, account)}</dd>
          </div>
        </dl>
        {movements.length > 0 ? (
          <ul aria-label={t("Latest transactions")} className="mt-4 space-y-2.5">
            {movements.slice(0, LATEST).map(({ transaction, amount }) => (
              <li key={transaction.id} className="flex items-baseline justify-between gap-3 text-sm">
                <span className="min-w-0 truncate text-slate-700">
                  {transaction.description || (transaction.type === "transfer" ? t("Transfer") : amount > 0 ? t("Money in") : t("Money out"))}
                  <span className="ml-2 text-xs text-slate-500">{formatRecordDate(transaction.transaction_date).slice(0, 5)}</span>
                </span>
                <span className={`shrink-0 font-medium tabular-nums ${amountColor(transaction, amount)}`}>
                  {amount > 0 ? "+" : ""}
                  {formatAccountMoney(amount, account)}
                </span>
              </li>
            ))}
          </ul>
        ) : (
          <p className="mt-4 text-sm text-slate-500">{t("Nothing recorded yet.")}</p>
        )}
        {movements.length > 0 && (
          <button
            type="button"
            onClick={onOpen}
            className={`mt-3 rounded-md text-sm font-semibold text-orange-700 hover:text-orange-800 hover:underline ${focusRing}`}
          >
            {t(movements.length === 1 ? "See {count} transaction" : "See all {count} transactions", { count: movements.length })} →
          </button>
        )}
      </div>
    </article>
  );
}

type Filter = "all" | "in" | "out";

/** Every transaction that moved one account, newest first and grouped by month. */
function AccountActivity({
  account,
  accounts,
  transactions,
  loading,
  onClose,
}: {
  account: FinancialAccount;
  accounts: FinancialAccount[];
  transactions: Transaction[];
  loading: boolean;
  onClose: () => void;
}) {
  const t = useT();
  const dialogRef = useRef<HTMLDialogElement>(null);
  const [filter, setFilter] = useState<Filter>("all");
  const [search, setSearch] = useState("");
  const [shown, setShown] = useState(PAGE);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (dialog && !dialog.open) dialog.showModal();
  }, []);

  const names = new Map(accounts.map((item) => [item.id, item.name]));
  const words = search.trim().toLowerCase();
  const movements = accountMovements(account, transactions).filter(({ transaction, amount }) => {
    if (filter === "in" && amount <= 0) return false;
    if (filter === "out" && amount >= 0) return false;
    if (!words) return true;
    return [transaction.description, transaction.notes, transaction.amount]
      .some((value) => String(value ?? "").toLowerCase().includes(words));
  });

  const months: { key: string; date: Date; moneyIn: number; moneyOut: number; rows: typeof movements }[] = [];
  movements.forEach((movement, index) => {
    const key = `${movement.date.getFullYear()}-${movement.date.getMonth()}`;
    let month = months.at(-1);
    if (month?.key !== key) {
      month = { key, date: movement.date, moneyIn: 0, moneyOut: 0, rows: [] };
      months.push(month);
    }
    if (movement.amount > 0) month.moneyIn += movement.amount;
    else month.moneyOut += movement.amount;
    if (index < shown) month.rows.push(movement);
  });

  /** What a row is called when it has no description of its own. */
  function label(transaction: Transaction, amount: number): string {
    if (transaction.description) return transaction.description;
    if (transaction.type.toLowerCase().includes("transfer")) return t("Transfer");
    return amount > 0 ? t("Money in") : t("Money out");
  }

  /** Where a transfer went to or came from. */
  function otherSide(transaction: Transaction, amount: number): string | null {
    if (!transaction.type.toLowerCase().includes("transfer")) return null;
    const otherId = amount < 0 ? transaction.transfer_account_id : transaction.account_id;
    const name = otherId ? names.get(otherId) : undefined;
    if (!name) return null;
    return t(amount < 0 ? "To {name}" : "From {name}", { name });
  }

  const chip = (selected: boolean) =>
    `rounded-lg px-3 py-1.5 text-sm font-medium transition ${focusRing} ${
      selected ? "bg-surface text-orange-700 shadow-sm" : "text-slate-500 hover:text-slate-900"
    }`;

  return (
    <dialog
      ref={dialogRef}
      aria-labelledby="account-activity-title"
      onCancel={(event) => {
        event.preventDefault();
        onClose();
      }}
      onPointerDown={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
      className="mx-auto mb-0 mt-auto max-h-[94dvh] w-full max-w-none overflow-hidden rounded-t-3xl border border-slate-200 bg-surface p-0 text-slate-900 shadow-2xl backdrop:bg-black/50 sm:my-auto sm:max-w-2xl sm:rounded-3xl"
    >
      <div className="flex max-h-[94dvh] flex-col">
        <header className="space-y-4 border-b border-slate-100 p-5 sm:p-6">
          <div className="flex items-start justify-between gap-3">
            <div className="min-w-0">
              <h2 id="account-activity-title" className="truncate text-lg font-semibold tracking-tight">{account.name}</h2>
              <p className="text-sm text-slate-500">
                {typeof account.current_balance === "number"
                  ? t("Balance {amount}", { amount: formatAccountMoney(account.current_balance, account) })
                  : t("Transactions")}
              </p>
            </div>
            <button
              type="button"
              onClick={onClose}
              aria-label={t("Close")}
              className={`flex size-9 shrink-0 items-center justify-center rounded-full text-slate-500 transition hover:bg-slate-100 hover:text-slate-900 ${focusRing}`}
            >
              <svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" className="size-5"><path d="m6.5 6.5 11 11M17.5 6.5l-11 11" /></svg>
            </button>
          </div>
          <div className="flex flex-wrap items-center gap-3">
            <div role="group" aria-label={t("Show")} className="flex rounded-xl bg-slate-100 p-1">
              {([
                ["all", t("All")],
                ["in", t("Money in")],
                ["out", t("Money out")],
              ] as const).map(([value, text]) => (
                <button
                  key={value}
                  type="button"
                  aria-pressed={filter === value}
                  onClick={() => {
                    setFilter(value);
                    setShown(PAGE);
                  }}
                  className={chip(filter === value)}
                >
                  {text}
                </button>
              ))}
            </div>
            <input
              type="search"
              value={search}
              onChange={(event) => {
                setSearch(event.target.value);
                setShown(PAGE);
              }}
              placeholder={t("Search description or note")}
              aria-label={t("Search description or note")}
              className="w-full min-w-0 rounded-xl border border-slate-200 bg-surface px-3 py-2 text-sm sm:w-auto sm:flex-1 outline-none transition focus:border-orange-400 focus:ring-2 focus:ring-orange-100"
            />
          </div>
        </header>

        <div className="flex-1 overflow-y-auto p-5 pb-[max(1.25rem,env(safe-area-inset-bottom))] sm:p-6">
          {loading && transactions.length === 0 ? (
            <div role="status" className="space-y-3">
              <span className="sr-only">{t("Loading…")}</span>
              <Skeleton className="h-5 w-40" />
              <Skeleton className="h-12 w-full" />
              <Skeleton className="h-12 w-full" />
            </div>
          ) : movements.length === 0 ? (
            <p className="py-8 text-center text-sm text-slate-500">
              {words || filter !== "all" ? t("No transactions match.") : t("Nothing recorded yet.")}
            </p>
          ) : (
            <div className="space-y-6">
              {months
                .filter((month) => month.rows.length > 0)
                .map((month) => (
                  <section key={month.key} aria-label={formatDate(month.date, { month: "long", year: "numeric" })}>
                    <div className="mb-2 flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
                      <h3 className="text-sm font-semibold text-slate-950">
                        {formatDate(month.date, { month: "long", year: "numeric" })}
                      </h3>
                      <p className="text-xs tabular-nums text-slate-500">
                        {month.moneyIn > 0 && (
                          <span className="text-emerald-700">+{formatAccountMoney(month.moneyIn, account)}</span>
                        )}
                        {month.moneyIn > 0 && month.moneyOut < 0 && " · "}
                        {month.moneyOut < 0 && (
                          <span className="text-rose-700">{formatAccountMoney(month.moneyOut, account)}</span>
                        )}
                      </p>
                    </div>
                    <ul className="divide-y divide-slate-100 rounded-2xl border border-slate-200">
                      {month.rows.map(({ transaction, amount, date }) => {
                        const side = otherSide(transaction, amount);
                        return (
                          <li key={transaction.id} className="flex items-center justify-between gap-3 px-4 py-3">
                            <div className="min-w-0">
                              <p className="line-clamp-2 text-sm font-medium break-words text-slate-900">{label(transaction, amount)}</p>
                              <p className="truncate text-xs text-slate-500">
                                {[formatDate(date, { day: "numeric", month: "short" }), side, transaction.notes]
                                  .filter(Boolean)
                                  .join(" · ")}
                              </p>
                            </div>
                            <span className={`shrink-0 text-sm font-semibold tabular-nums ${amountColor(transaction, amount)}`}>
                              {amount > 0 ? "+" : ""}
                              {formatAccountMoney(amount, account)}
                            </span>
                          </li>
                        );
                      })}
                    </ul>
                  </section>
                ))}
              {movements.length > shown && (
                <button
                  type="button"
                  onClick={() => setShown((count) => count + PAGE)}
                  className={`w-full rounded-xl border border-slate-200 py-2.5 text-sm font-semibold text-slate-700 transition hover:border-orange-300 hover:bg-orange-50 ${focusRing}`}
                >
                  {t("Show more ({count} left)", { count: movements.length - shown })}
                </button>
              )}
            </div>
          )}
        </div>
      </div>
    </dialog>
  );
}

/** Every account as a card: what is in it, what moved it, and buttons to move more. */
export function AccountCards({
  accounts,
  pageAccounts,
  ownerId,
  onMove,
  onEdit,
  onDelete,
}: {
  accounts: FinancialAccount[];
  pageAccounts: FinancialAccount[];
  ownerId: number;
  onMove: (type: TransactionType, accountId: number) => void;
  onEdit: (accountId: number) => void;
  onDelete: (accountId: number) => void;
}) {
  const t = useT();
  const [transactions, setTransactions] = useCachedState<Transaction[]>("accounts:transactions", []);
  const [loading, setLoading] = useState(true);
  const [openId, setOpenId] = useState<number | null>(null);
  const openAccount = accounts.find((account) => account.id === openId) ?? null;

  useEffect(() => {
    let cancelled = false;
    transactionsApi
      .list()
      .then((records) => {
        if (!cancelled) setTransactions(records.filter((record) => record.user_id === ownerId));
      })
      // The balances come with the accounts; only the latest activity is missing.
      .catch(() => undefined)
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [ownerId, setTransactions]);

  const totals = new Map<number, { account: FinancialAccount; amount: number; count: number }>();
  accounts.forEach((account) => {
    if (!account.is_active || typeof account.current_balance !== "number") return;
    const total = totals.get(account.currency_id) ?? { account, amount: 0, count: 0 };
    totals.set(account.currency_id, { account, amount: total.amount + account.current_balance, count: total.count + 1 });
  });

  return (
    <div className="space-y-4">
      {totals.size > 0 && (
        <dl aria-label={t("Total in each currency")} className="flex flex-wrap gap-x-10 gap-y-4 rounded-2xl border border-slate-200 bg-surface px-5 py-4 shadow-sm">
          {Array.from(totals.values(), ({ account, amount, count }) => (
            <div key={account.currency_id}>
              <dt className="text-xs font-medium text-slate-500">
                {t(count === 1 ? "Total {code} · {count} account" : "Total {code} · {count} accounts", { code: account.currency?.code ?? "", count })}
              </dt>
              <dd className="mt-1">
                <Money amount={amount} account={account} className={`text-2xl ${amount < 0 ? "text-red-600" : "text-slate-950"}`} />
              </dd>
            </div>
          ))}
        </dl>
      )}
      <div className="grid grid-cols-[repeat(auto-fill,minmax(min(100%,19rem),1fr))] gap-4">
        {pageAccounts.map((account) => (
          <AccountCard
            key={account.id}
            account={account}
            transactions={transactions}
            onMove={onMove}
            onEdit={() => onEdit(account.id)}
            onDelete={() => onDelete(account.id)}
            onOpen={() => setOpenId(account.id)}
          />
        ))}
      </div>
      {openAccount && (
        <AccountActivity
          key={openAccount.id}
          account={openAccount}
          accounts={accounts}
          transactions={transactions}
          loading={loading}
          onClose={() => setOpenId(null)}
        />
      )}
    </div>
  );
}
