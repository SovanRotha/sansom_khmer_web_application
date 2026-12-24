"use client";

import { useEffect, useMemo, useRef, useState, type FormEvent } from "react";
import {
  ApiError,
  financialAccountsApi,
  transactionCategoriesApi,
  transactionsApi,
  type FinancialAccount,
  type Transaction,
  type TransactionCategory,
} from "@/lib/api";
import { describeAccount, formatAccountMoney } from "@/lib/accounts";
import { categoryEmoji } from "@/lib/category-icons";
import { localDateKey } from "@/lib/dates";
import { DateField } from "./date-field";
import { useT } from "@/lib/i18n";

export type TransactionType = "expense" | "income" | "transfer";
type QuickAddData = {
  accounts: FinancialAccount[];
  categories: TransactionCategory[];
  transactions: Transaction[];
};

const types: { id: TransactionType; label: string; sign: string; active: string }[] = [
  { id: "expense", label: "Money out", sign: "−", active: "bg-rose-50 text-rose-700 ring-rose-200" },
  { id: "income", label: "Money in", sign: "+", active: "bg-emerald-50 text-emerald-700 ring-emerald-200" },
  { id: "transfer", label: "Transfer", sign: "", active: "bg-sky-50 text-sky-800 ring-sky-200" },
];
const VISIBLE_CATEGORIES = 7;
const controlClass =
  "w-full rounded-xl border border-slate-200 bg-surface px-3 py-2.5 text-base text-slate-900 outline-none placeholder:text-slate-400 focus:border-orange-400 focus:ring-2 focus:ring-orange-100 sm:text-sm";

function typeOf(transaction: Transaction): TransactionType {
  const type = transaction.type.toLowerCase();
  return type.includes("income") ? "income" : type.includes("transfer") ? "transfer" : "expense";
}

function parseAmount(text: string): number {
  return Number(text.replace(/[,\s]/g, ""));
}

function currencyMark(account: FinancialAccount | undefined): string {
  return account?.currency?.symbol.trim() || account?.currency?.code || "";
}

/** Such as −$12.50, for the repeat buttons and the confirmation. */
function describeAmount(type: TransactionType, amount: number, account: FinancialAccount | undefined): string {
  const sign = types.find((item) => item.id === type)?.sign ?? "";
  const digits = { minimumFractionDigits: Number.isInteger(amount) ? 0 : 2, maximumFractionDigits: 2 };
  return `${sign}${currencyMark(account)}${amount.toLocaleString(undefined, digits)}`;
}

async function fetchQuickAddData(ownerId: number): Promise<QuickAddData> {
  const [accounts, categories, transactions] = await Promise.all([
    financialAccountsApi.list(),
    transactionCategoriesApi.list(),
    transactionsApi.list(),
  ]);
  return {
    accounts: accounts.filter((account) => account.is_active),
    categories: categories.filter((category) => category.user_id === ownerId || category.is_system),
    transactions: transactions
      .filter((transaction) => transaction.user_id === ownerId)
      .sort((left, right) => right.id - left.id),
  };
}

/** Fixed savings take money in, but let none out until their term ends. */
function canUse(account: FinancialAccount, type: TransactionType): boolean {
  return type === "income" || !account.is_locked;
}

/** The account used last is most likely the one needed now. */
function findAccount(data: QuickAddData, chosenId: number | null, type: TransactionType): FinancialAccount | undefined {
  const accounts = data.accounts.filter((account) => canUse(account, type));
  const lastId = data.transactions.find((transaction) =>
    accounts.some((account) => account.id === transaction.account_id),
  )?.account_id;
  return accounts.find((account) => account.id === (chosenId ?? lastId)) ?? accounts[0];
}

export function QuickAdd({
  ownerId,
  start,
  onClose,
  onSaved,
  onOpenAccounts,
}: {
  ownerId: number;
  /** What is already chosen when the form opens. */
  start?: { type: TransactionType; accountId: number };
  onClose: () => void;
  /** `summary` is ready to show, such as "−$12.50 · Lunch". */
  onSaved: (transaction: Transaction, summary: string) => void;
  onOpenAccounts: () => void;
}) {
  const t = useT();
  const dialogRef = useRef<HTMLDialogElement>(null);
  const amountRef = useRef<HTMLInputElement>(null);
  const saveRef = useRef<HTMLButtonElement>(null);
  const loadingRef = useRef<Promise<QuickAddData> | null>(null);
  const [data, setData] = useState<QuickAddData | null>(null);
  const [type, setType] = useState<TransactionType>(start?.type ?? "expense");
  const [amount, setAmount] = useState("");
  const [chosenAccountId, setChosenAccountId] = useState<number | null>(start?.accountId ?? null);
  const [chosenDestinationId, setChosenDestinationId] = useState<number | null>(null);
  const [received, setReceived] = useState("");
  const [categoryId, setCategoryId] = useState<number | null>(null);
  const [newCategory, setNewCategory] = useState<string | null>(null);
  const [allCategories, setAllCategories] = useState(false);
  const [description, setDescription] = useState("");
  const [today] = useState(() => localDateKey());
  const [date, setDate] = useState(today);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [added, setAdded] = useState<string | null>(null);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (dialog && !dialog.open) dialog.showModal();
    amountRef.current?.focus();
  }, []);

  useEffect(() => {
    let cancelled = false;
    const loading = fetchQuickAddData(ownerId);
    loadingRef.current = loading;
    loading
      .then((loaded) => {
        if (!cancelled) setData(loaded);
      })
      .catch((caughtError: unknown) => {
        if (!cancelled) {
          setError(caughtError instanceof ApiError ? caughtError.message : "Could not load your accounts.");
        }
      });
    return () => {
      cancelled = true;
    };
  }, [ownerId]);

  const account = data ? findAccount(data, chosenAccountId, type) : undefined;
  const destinations = type === "transfer" ? (data?.accounts ?? []).filter((item) => item.id !== account?.id) : [];
  const destination = destinations.length === 1
    ? destinations[0]
    : destinations.find((item) => item.id === chosenDestinationId);
  const changesCurrency = Boolean(account && destination && account.currency_id !== destination.currency_id);
  const numericAmount = parseAmount(amount);
  const stillLoading = !data && !error;
  const missing =
    account && type !== "income" && typeof account.current_balance === "number"
      ? Math.max(0, numericAmount - account.current_balance)
      : 0;
  const isTransferReady = type !== "transfer" || (Boolean(destination) && (!changesCurrency || parseAmount(received) > 0));
  const canSave =
    numericAmount > 0 &&
    Number.isFinite(numericAmount) &&
    Boolean(date) &&
    (Boolean(account) || stillLoading) &&
    isTransferReady &&
    missing < 0.0001;

  const categories = useMemo(() => {
    const uses = new Map<number, number>();
    data?.transactions.forEach(({ category_id: id }) => {
      if (id !== null) uses.set(id, (uses.get(id) ?? 0) + 1);
    });
    return (data?.categories ?? [])
      .filter((category) => category.type === type)
      .sort((left, right) => (uses.get(right.id) ?? 0) - (uses.get(left.id) ?? 0));
  }, [data, type]);
  const shownCategories = allCategories
    ? categories
    : categories.filter((category, index) => index < VISIBLE_CATEGORIES || category.id === categoryId);

  const recent = useMemo(() => {
    const seen = new Set<string>();
    return (data?.transactions ?? [])
      .filter((transaction) => {
        const key = [typeOf(transaction), transaction.account_id, transaction.category_id, transaction.description, Number(transaction.amount)].join("|");
        const usable = !transaction.goal_contribution && !seen.has(key) && data?.accounts.some((item) => item.id === transaction.account_id);
        seen.add(key);
        return usable;
      })
      .slice(0, 4);
  }, [data]);

  function chooseType(nextType: TransactionType) {
    setType(nextType);
    setCategoryId(null);
    setNewCategory(null);
    setAllCategories(false);
  }

  function repeat(transaction: Transaction) {
    setType(typeOf(transaction));
    setAmount(String(Number(transaction.amount)));
    setChosenAccountId(transaction.account_id);
    setChosenDestinationId(transaction.transfer_account_id);
    setReceived(transaction.transfer_amount ? String(Number(transaction.transfer_amount)) : "");
    setCategoryId(typeOf(transaction) === "transfer" ? null : transaction.category_id);
    setNewCategory(null);
    setDescription(transaction.description ?? "");
    setError(null);
    setAdded(null);
    // Enter now saves straight away.
    window.requestAnimationFrame(() => saveRef.current?.focus());
  }

  /** Creates the category being typed, or finds the one that already has its name. */
  async function resolveCategory(): Promise<number | null> {
    const name = newCategory?.trim();
    if (!name) return categoryId;
    const existing = categories.find((category) => category.name.toLowerCase() === name.toLowerCase());
    if (existing) return existing.id;
    const created = await transactionCategoriesApi.create({ user_id: ownerId, name, type });
    setData((current) => current && { ...current, categories: [...current.categories, created] });
    return created.id;
  }

  async function save(addAnother: boolean) {
    if (!canSave || saving) return;
    setSaving(true);
    setError(null);
    setAdded(null);
    try {
      // Someone quick can press Enter before the accounts have arrived.
      const usedAccount = account ?? (loadingRef.current ? findAccount(await loadingRef.current, chosenAccountId, type) : undefined);
      if (!usedAccount) return;
      const resolvedCategoryId = await resolveCategory();
      setCategoryId(resolvedCategoryId);
      setNewCategory(null);
      const transaction = await transactionsApi.create({
        user_id: ownerId,
        account_id: usedAccount.id,
        category_id: resolvedCategoryId,
        amount: String(numericAmount),
        // Today keeps the exact time; another day is stored as a plain date.
        transaction_date: date === localDateKey() ? new Date().toISOString() : date,
        description: description.trim() || null,
        type,
        transfer_account_id: destination?.id ?? null,
        transfer_amount: changesCurrency ? String(parseAmount(received)) : null,
      });
      const summary = [describeAmount(type, numericAmount, usedAccount), description.trim()].filter(Boolean).join(" · ");
      onSaved(transaction, summary);
      if (addAnother) {
        // The next one is checked against what is left.
        const accounts = await financialAccountsApi.list().catch(() => null);
        setData((current) => current && {
          ...current,
          accounts: accounts?.filter((item) => item.is_active) ?? current.accounts,
          transactions: [transaction, ...current.transactions],
        });
        setChosenAccountId(usedAccount.id);
        setAmount("");
        setReceived("");
        setDescription("");
        setAdded(summary);
        amountRef.current?.focus();
      } else {
        onClose();
      }
    } catch (caughtError) {
      setError(
        caughtError instanceof ApiError
          ? Object.values(caughtError.errors ?? {}).flat().join(" ") || caughtError.message
          : "Could not save this transaction. Please try again.",
      );
    } finally {
      setSaving(false);
    }
  }

  const chipClass = (selected: boolean) =>
    `inline-flex min-h-9 max-w-full items-center gap-1.5 rounded-full border px-3 py-1.5 text-sm font-medium transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-orange-400 ${
      selected
        ? "border-orange-500 bg-orange-50 text-orange-800"
        : "border-slate-200 text-slate-700 hover:border-orange-200 hover:bg-orange-50"
    }`;

  return (
    <dialog
      ref={dialogRef}
      role="dialog"
      aria-labelledby="quick-add-title"
      onCancel={(event) => {
        event.preventDefault();
        if (!saving) onClose();
      }}
      onPointerDown={(event) => {
        // A stray click next to the form must not throw away a typed amount.
        if (event.target === event.currentTarget && !amount && !saving) onClose();
      }}
      className="quick-add mx-auto mb-0 mt-auto max-h-[94dvh] w-full max-w-none overflow-y-auto rounded-t-3xl border border-slate-200 bg-surface p-0 text-slate-900 shadow-2xl backdrop:bg-black/50 sm:my-auto sm:max-w-md sm:rounded-3xl"
    >
      <form
        onSubmit={(event: FormEvent) => {
          event.preventDefault();
          void save(false);
        }}
        className="space-y-4 p-5 pb-[max(1.25rem,env(safe-area-inset-bottom))] sm:p-6"
      >
        <div className="flex items-center justify-between gap-3">
          <h2 id="quick-add-title" className="text-lg font-semibold tracking-tight">{t("Add transaction")}</h2>
          <button
            type="button"
            onClick={onClose}
            disabled={saving}
            aria-label={t("Close")}
            className="flex size-9 items-center justify-center rounded-full text-slate-500 transition hover:bg-slate-100 hover:text-slate-900 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-orange-400"
          >
            <svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" className="size-5"><path d="m6.5 6.5 11 11M17.5 6.5l-11 11" /></svg>
          </button>
        </div>

        <div role="group" aria-label={t("Type")} className="grid grid-cols-3 gap-1 rounded-xl bg-slate-100 p-1">
          {types.map((item) => (
            <button
              key={item.id}
              type="button"
              aria-pressed={type === item.id}
              onClick={() => chooseType(item.id)}
              className={`rounded-lg px-2 py-2 text-sm font-semibold transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-orange-400 ${
                type === item.id ? `ring-1 ring-inset ${item.active}` : "text-slate-500 hover:text-slate-900"
              }`}
            >
              {t(item.label)}
            </button>
          ))}
        </div>

        <label className="flex cursor-text items-baseline justify-center gap-1.5 py-2">
          <span className="sr-only">{t("Amount")}</span>
          <span aria-hidden="true" className="text-2xl font-semibold text-slate-400">
            {types.find((item) => item.id === type)?.sign}
            {currencyMark(account)}
          </span>
          <input
            ref={amountRef}
            value={amount}
            onChange={(event) => {
              const next = event.target.value;
              if (/^[\d,\s]*\.?\d*$/.test(next)) setAmount(next);
            }}
            inputMode="decimal"
            autoComplete="off"
            placeholder="0"
            style={{ width: `${Math.max(1, Math.min(amount.length || 1, 11)) + 0.6}ch` }}
            className="bg-transparent text-5xl font-semibold tracking-tight tabular-nums outline-none placeholder:text-slate-300"
          />
        </label>

        {recent.length > 0 && (
          <div>
            <p className="mb-2 text-xs font-medium text-slate-500">{t("Repeat a recent one")}</p>
            <div className="-mx-5 flex gap-2 relative overflow-x-auto px-5 pb-1 [scrollbar-width:none] sm:-mx-6 sm:px-6">
              {recent.map((transaction) => (
                <button key={transaction.id} type="button" onClick={() => repeat(transaction)} className={`${chipClass(false)} shrink-0`}>
                  <span className="max-w-32 truncate">
                    {transaction.description ||
                      data?.categories.find((category) => category.id === transaction.category_id)?.name ||
                      t(types.find((item) => item.id === typeOf(transaction))?.label ?? "")}
                  </span>
                  <span className="tabular-nums text-slate-500">
                    {describeAmount(typeOf(transaction), Number(transaction.amount), data?.accounts.find((item) => item.id === transaction.account_id))}
                  </span>
                </button>
              ))}
            </div>
          </div>
        )}

        {type !== "transfer" && (
          <div role="group" aria-label={t("Category")}>
            <p className="mb-2 text-xs font-medium text-slate-500">{t("Category")}</p>
            <div className="flex flex-wrap gap-2">
              {shownCategories.map((category) => {
                const selected = newCategory === null && category.id === categoryId;
                const emoji = categoryEmoji(category.icon);
                return (
                  <button
                    key={category.id}
                    type="button"
                    aria-pressed={selected}
                    onClick={() => {
                      setNewCategory(null);
                      setCategoryId(selected ? null : category.id);
                    }}
                    className={chipClass(selected)}
                  >
                    {emoji ? (
                      <span aria-hidden="true">{emoji}</span>
                    ) : (
                      <i aria-hidden="true" className="size-2.5 shrink-0 rounded-full" style={{ backgroundColor: category.color ?? "var(--chart-other)" }} />
                    )}
                    <span className="truncate">{category.name}</span>
                  </button>
                );
              })}
              {categories.length > shownCategories.length && (
                <button type="button" onClick={() => setAllCategories(true)} className={chipClass(false)}>
                  {t("{count} more", { count: categories.length - shownCategories.length })}
                </button>
              )}
              {newCategory === null ? (
                <button type="button" onClick={() => setNewCategory("")} className={`${chipClass(false)} border-dashed`}>
                  {t("+ New")}
                </button>
              ) : (
                <input
                  autoFocus
                  value={newCategory}
                  maxLength={100}
                  aria-label={t("New category name")}
                  placeholder={t("Category name")}
                  onChange={(event) => setNewCategory(event.target.value)}
                  onBlur={() => {
                    if (!newCategory.trim()) setNewCategory(null);
                  }}
                  className="min-h-9 w-40 rounded-full border border-orange-500 bg-orange-50 px-3 py-1.5 text-base text-orange-800 outline-none placeholder:text-slate-400 focus:ring-2 focus:ring-orange-200 sm:text-sm"
                />
              )}
            </div>
          </div>
        )}

        <input
          value={description}
          maxLength={255}
          onChange={(event) => setDescription(event.target.value)}
          aria-label={t("Description, optional")}
          placeholder={t("What was it for? (optional)")}
          className={controlClass}
        />

        <div className="grid grid-cols-[minmax(0,5fr)_minmax(0,7fr)] gap-3 sm:grid-cols-2">
          <label className="min-w-0 text-xs font-medium text-slate-500">
            {type === "transfer" ? t("From") : t("Account")}
            <select
              value={account?.id ?? ""}
              disabled={!data?.accounts.length}
              onChange={(event) => setChosenAccountId(Number(event.target.value))}
              className={`mt-1.5 truncate ${controlClass}`}
            >
              {!data?.accounts.length && <option value="">{data ? t("No accounts yet") : t("Loading…")}</option>}
              {data && data.accounts.length > 0 && !account && <option value="">{t("No account to use")}</option>}
              {data?.accounts.map((item) => (
                <option key={item.id} value={item.id} disabled={!canUse(item, type)}>
                  {canUse(item, type) ? item.name : `${item.name} (${describeAccount(item, t)})`}
                </option>
              ))}
            </select>
          </label>
          {type === "transfer" && (
            <label className="min-w-0 text-xs font-medium text-slate-500">
              {t("To")}
              <select
                value={destination?.id ?? ""}
                disabled={destinations.length === 0}
                onChange={(event) => setChosenDestinationId(Number(event.target.value))}
                className={`mt-1.5 truncate ${controlClass}`}
              >
                {!destination && <option value="">{destinations.length || !data ? t("Choose account") : t("No other account")}</option>}
                {destinations.map((item) => (
                  <option key={item.id} value={item.id}>
                    {item.name}
                  </option>
                ))}
              </select>
            </label>
          )}
          {changesCurrency && (
            <label className="min-w-0 text-xs font-medium text-slate-500">
              {t("Received ({code})", { code: destination?.currency?.code ?? "" })}
              <input
                value={received}
                onChange={(event) => {
                  if (/^[\d,\s]*\.?\d*$/.test(event.target.value)) setReceived(event.target.value);
                }}
                inputMode="decimal"
                autoComplete="off"
                placeholder="0"
                className={`mt-1.5 ${controlClass}`}
              />
            </label>
          )}
          <label className="min-w-0 text-xs font-medium text-slate-500">
            {date === today ? t("Date · today") : t("Date")}
            <DateField required max={today} value={date} onChange={setDate} className="mt-1.5" inputClassName={controlClass} />
          </label>
        </div>

        {account && (
          <p role="status" className={`text-sm ${missing > 0 ? "rounded-xl bg-amber-50 px-4 py-3 text-amber-900" : "text-slate-500"}`}>
            {missing > 0
              ? t("Not enough money. {name} has {amount}.", { name: account.name, amount: formatAccountMoney(account.current_balance ?? 0, account) })
              : type === "income"
                ? t("This is added to {name}.", { name: account.name })
                : `${account.name}: ${describeAccount(account, t)}`}
          </p>
        )}
        {data && data.accounts.length > 0 && !account && (
          <p className="rounded-xl bg-amber-50 px-4 py-3 text-sm text-amber-900">
            {t("All your accounts are fixed savings, so no money can be taken out yet.")}
          </p>
        )}
        {type === "transfer" && data?.accounts.length === 1 && (
          <p className="rounded-xl bg-amber-50 px-4 py-3 text-sm text-amber-900">
            {t("A transfer needs a second account.")}{" "}
            <button type="button" onClick={onOpenAccounts} className="font-semibold underline underline-offset-2">
              {t("Add an account")}
            </button>
          </p>
        )}
        {data?.accounts.length === 0 && (
          <p className="rounded-xl bg-amber-50 px-4 py-3 text-sm text-amber-900">
            {t("You need an account first.")}{" "}
            <button type="button" onClick={onOpenAccounts} className="font-semibold underline underline-offset-2">
              {t("Add an account")}
            </button>
          </p>
        )}
        {error && <p role="alert" className="rounded-xl bg-red-50 px-4 py-3 text-sm text-red-700">{t(error)}</p>}
        {added && <p role="status" className="rounded-xl bg-emerald-50 px-4 py-3 text-sm text-emerald-800">{t("Added {summary}. Ready for the next one.", { summary: added })}</p>}

        <div className="flex gap-2">
          <button
            type="button"
            onClick={() => void save(true)}
            disabled={!canSave || saving}
            className="rounded-xl border border-slate-200 px-4 py-3 text-sm font-semibold text-slate-700 transition hover:bg-slate-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-orange-400 disabled:cursor-not-allowed disabled:opacity-50"
          >
            {t("Save + another")}
          </button>
          <button
            ref={saveRef}
            type="submit"
            disabled={!canSave || saving}
            className="flex-1 rounded-xl bg-orange-500 px-4 py-3 text-sm font-semibold text-white transition hover:bg-orange-600 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-orange-300 focus-visible:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-50"
          >
            {saving ? t("Saving…") : canSave ? t("Save {amount}", { amount: describeAmount(type, numericAmount, account) }) : t("Save")}
          </button>
        </div>
      </form>
    </dialog>
  );
}
