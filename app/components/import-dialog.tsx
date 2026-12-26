"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { ApiError, bankTransactionImportsApi, financialAccountsApi, transactionCategoriesApi } from "@/lib/api";
import type { BankImportPreview, BankImportTransaction } from "@/lib/api/transactions";
import { describeAccount } from "@/lib/accounts";
import { fromLocalInput } from "@/lib/dates";
import { readReceiptText } from "@/lib/receipt-text";
import { DateField } from "./date-field";
import { joinDateTime, TimeInput } from "./date-time-field";
import { ImportCategoryField } from "./import-category-field";
import { PandaLoader } from "./panda-loader";
import { PAGE_SIZE, Pagination, usePagination } from "./pagination";
import type { ResourceChoice } from "./resource-table";
import { useT } from "@/lib/i18n";
import { translateNow } from "@/lib/language";

/** The files the backend can read: receipts as pictures, and bank statements as CSV or text. */
export const IMPORT_ACCEPT = ".csv,.txt,.png,.jpg,.jpeg,.webp,image/png,image/jpeg,image/webp,text/csv,text/plain";
const MAX_BYTES = 10 * 1024 * 1024;
/** The account the last upload went to, so the next one can start straight away. */
const LAST_ACCOUNT_KEY = "sansom:import-account";

export function isImportFile(file: File): boolean {
  return /\.(csv|txt|png|jpe?g|webp)$/i.test(file.name) || /^(image\/(png|jpeg|webp)|text\/(csv|plain))$/.test(file.type);
}

/** "Other" means that nothing more specific was recognised. */
function hasSuggestion({ category_suggestion }: BankImportTransaction): boolean {
  return Boolean(category_suggestion) && category_suggestion?.toLowerCase() !== "other";
}

function errorText(error: unknown, fallback: string): string {
  if (error instanceof ApiError) {
    const messages = Object.values(error.errors ?? {}).flat();
    return messages.length ? messages.join(" ") : error.message;
  }
  return fallback;
}

function readLastAccount(): string {
  try {
    return window.localStorage.getItem(LAST_ACCOUNT_KEY) ?? "";
  } catch {
    return "";
  }
}

/**
 * Reads a receipt or bank statement, lets the person check what was found, then records it.
 * With a file given, reading starts at once when it is clear which account it belongs to.
 */
export function ImportDialog({
  initialFile = null,
  onClose,
  onRecorded,
}: {
  initialFile?: File | null;
  onClose: () => void;
  onRecorded: (count: number) => void;
}) {
  const t = useT();
  const [accounts, setAccounts] = useState<ResourceChoice[] | null>(null);
  const [categories, setCategories] = useState<ResourceChoice[]>([]);
  const [account, setAccount] = useState("");
  const [file, setFile] = useState<File | null>(initialFile);
  const [importId, setImportId] = useState<number | null>(null);
  const [rows, setRows] = useState<BankImportPreview[]>([]);
  const [drafts, setDrafts] = useState<number[]>([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [dragging, setDragging] = useState(false);
  const startedRef = useRef(false);
  const fileInput = useRef<HTMLInputElement>(null);
  const { pageItems, page, setPage } = usePagination(rows, "bank-import");
  const incomplete = rows.findIndex(({ transaction }) => !transaction.amount || !transaction.transaction_date || !transaction.currency_code);
  const incompletePage = Math.floor(incomplete / PAGE_SIZE) + 1;
  const chosenAccount = accounts?.find((choice) => String(choice.value) === account);
  const accountCode = typeof chosenAccount?.metadata?.code === "string" ? chosenAccount.metadata.code : "";

  useEffect(() => {
    let active = true;
    Promise.all([financialAccountsApi.list(), transactionCategoriesApi.list()])
      .then(([accountList, categoryList]) => {
        if (!active) return;
        const choices = accountList
          .filter((item) => item.is_active)
          .map((item) => ({
            value: item.id,
            label: `${item.name} (${item.currency?.code ?? "?"})`,
            metadata: { detail: describeAccount(item), code: item.currency?.code?.toUpperCase() ?? "" },
          }));
        setAccounts(choices);
        setCategories(categoryList.map((category) => ({
          value: category.id,
          label: `${category.is_system ? translateNow(category.name) : category.name} · ${translateNow(category.type === "income" ? "Income" : "Expense")}`,
          metadata: { name: category.name, type: category.type },
        })));
        const last = readLastAccount();
        const known = choices.find((choice) => String(choice.value) === last) ?? (choices.length === 1 ? choices[0] : undefined);
        if (known) setAccount(String(known.value));
      })
      .catch((caught: unknown) => active && setError(errorText(caught, "Could not load your accounts.")));
    return () => {
      active = false;
    };
  }, []);

  const categoriesFor = useCallback(
    (type: BankImportTransaction["type"]) => categories.filter((choice) => choice.metadata?.type === type),
    [categories],
  );

  const read = useCallback(async (chosen: File, accountId: string) => {
    if (chosen.size > MAX_BYTES) {
      setError("This file is larger than 10 MB. Choose a smaller photo or statement.");
      return;
    }
    setBusy(true);
    setError(null);
    try {
      window.localStorage.setItem(LAST_ACCOUNT_KEY, accountId);
      const receiptText = await readReceiptText(chosen);
      const response = await bankTransactionImportsApi.analyze(chosen, Number(accountId), receiptText);
      setImportId(response.data.import.id);
      setDrafts([]);
      setPage(1);
      setRows(response.data.transactions.map((row) => {
        const match = categoriesFor(row.transaction.type).find(
          (choice) => String(choice.metadata?.name).toLowerCase() === row.transaction.category_suggestion?.toLowerCase(),
        );
        return { ...row, transaction: { ...row.transaction, category_id: match ? Number(match.value) : null } };
      }));
    } catch (caught) {
      setError(errorText(caught, "Could not read this file."));
    } finally {
      setBusy(false);
    }
  }, [categoriesFor, setPage]);

  // A file brought from the dashboard is read as soon as its account is known.
  useEffect(() => {
    if (startedRef.current || !initialFile || !account || accounts === null) return;
    startedRef.current = true;
    void read(initialFile, account);
  }, [account, accounts, initialFile, read]);

  function choose(next: File | null) {
    if (next && !isImportFile(next)) {
      setError("Choose a photo (PNG, JPG or WebP), or a CSV or TXT bank statement.");
      return;
    }
    setFile(next);
    setImportId(null);
    setRows([]);
    setError(null);
    if (next && account) void read(next, account);
  }

  function changeAccount(next: string) {
    setAccount(next);
    // What was found belongs to the account it was read for.
    setImportId(null);
    setRows([]);
    if (file && next) void read(file, next);
  }

  function update(id: number, values: Partial<BankImportTransaction>) {
    setRows((current) => current.map((row) => (row.id === id ? { ...row, transaction: { ...row.transaction, ...values } } : row)));
  }

  async function createCategory(name: string, type: BankImportTransaction["type"]): Promise<number> {
    const category = await transactionCategoriesApi.create({ name, type });
    setCategories((current) => [...current, { value: category.id, label: `${name} · ${type}`, metadata: { name, type } }]);
    return category.id;
  }

  async function record() {
    if (!importId) return;
    setBusy(true);
    setError(null);
    try {
      const transactions = rows.map(({ id, transaction }) => ({
        id,
        ...transaction,
        transaction_date: transaction.transaction_date && fromLocalInput(transaction.transaction_date),
      }));
      const response = await bankTransactionImportsApi.commit(importId, transactions);
      onRecorded(response.data.imported_count);
    } catch (caught) {
      setError(errorText(caught, "Could not record these transactions."));
      setBusy(false);
    }
  }

  const close = () => !busy && onClose();

  return (
    <div className="fixed inset-0 z-40 flex items-center justify-center p-2 sm:p-4" onKeyDown={(event) => event.key === "Escape" && close()}>
      <button type="button" aria-label={t("Close upload")} disabled={busy} onClick={close} className="absolute inset-0 bg-black/50" />
      <section role="dialog" aria-modal="true" aria-labelledby="import-title" className="relative z-10 max-h-[calc(100dvh-1rem)] w-full max-w-5xl overflow-y-auto rounded-2xl bg-surface p-4 shadow-2xl sm:max-h-[92vh] sm:p-7">
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0">
            <h3 id="import-title" className="text-lg font-bold text-slate-950 sm:text-xl">{t("Upload a receipt or statement")}</h3>
            <p className="mt-1 text-sm text-slate-600">{t("Sansom reads it for you. Check what it found before anything is recorded.")}</p>
          </div>
          <button type="button" disabled={busy} onClick={close} className="shrink-0 rounded-lg border border-slate-200 px-3 py-2 text-sm font-semibold text-slate-700">{t("Close")}</button>
        </div>

        <div className="mt-6 grid grid-cols-1 gap-4 sm:grid-cols-2">
          <label className="text-sm font-semibold text-slate-700">
            {t("Account")}
            <select value={account} onChange={(event) => changeAccount(event.target.value)} disabled={busy || accounts === null} className="mt-1.5 w-full rounded-lg border border-slate-200 bg-surface px-3 py-2.5 font-normal">
              <option value="">{accounts === null ? t("Loading accounts…") : accounts.length ? t("Choose account") : t("Add an account first")}</option>
              {(accounts ?? []).map((choice) => (
                <option key={choice.value} value={choice.value}>
                  {choice.label}
                  {typeof choice.metadata?.detail === "string" ? ` · ${choice.metadata.detail}` : ""}
                </option>
              ))}
            </select>
          </label>
          <div className="text-sm font-semibold text-slate-700">
            {t("File")}
            <div
              onDragOver={(event) => {
                event.preventDefault();
                setDragging(true);
              }}
              onDragLeave={() => setDragging(false)}
              onDrop={(event) => {
                event.preventDefault();
                setDragging(false);
                if (!busy) choose(event.dataTransfer.files[0] ?? null);
              }}
              className={`mt-1.5 flex items-center gap-3 rounded-lg border border-dashed px-3 py-2 transition ${dragging ? "border-orange-400 bg-orange-50" : "border-slate-300"}`}
            >
              <button type="button" disabled={busy} onClick={() => fileInput.current?.click()} className="shrink-0 rounded-md bg-orange-50 px-3 py-1.5 font-semibold text-orange-800 hover:bg-orange-100 disabled:opacity-50">
                {file ? t("Change file") : t("Choose file")}
              </button>
              <span className="min-w-0 truncate font-normal text-slate-500">{file ? file.name : t("or drop it here")}</span>
              <input ref={fileInput} type="file" accept={IMPORT_ACCEPT} hidden onChange={(event) => choose(event.target.files?.[0] ?? null)} />
            </div>
            <span className="mt-1 block text-xs font-normal text-slate-500">{t("Photo (PNG, JPG, WebP) or CSV/TXT statement · up to 10 MB")}</span>
          </div>
        </div>

        {busy && (
          <PandaLoader
            className="mt-4 rounded-2xl bg-orange-50/70 px-4 py-5"
            messages={importId
              ? [t("Recording your transactions…"), t("Updating your balances…"), t("Almost done…")]
              : [
                  file ? t("Reading {name}…", { name: file.name }) : t("Reading your file…"),
                  t("Finding the amounts and dates…"),
                  t("Sorting them into categories…"),
                  t("This can take a little while. The panda is still dancing…"),
                  t("Almost done…"),
                ]}
          />
        )}
        {error && <p role="alert" className="mt-4 rounded-lg bg-red-50 p-3 text-sm text-red-700">{t(error)}</p>}

        {rows.length > 0 && (
          <div className="mt-6 scroll-mt-4">
            <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
              <div>
                <h4 className="font-semibold text-slate-900">{t("Check what was found")}</h4>
                <p className="text-sm text-slate-500">{t("Check each amount, direction, currency, date and time, and choose a category before recording.")}</p>
              </div>
              <span className="rounded-full bg-orange-50 px-3 py-1 text-sm font-semibold text-orange-800">{t("{count} found", { count: rows.length })}</span>
            </div>
            <div className="space-y-3">
              {pageItems.map(({ id, transaction }) => (
                <div key={id} className="grid gap-3 rounded-xl border border-slate-200 bg-slate-50/70 p-4 sm:grid-cols-2 lg:grid-cols-12">
                  <label className="text-xs font-semibold text-slate-600 lg:col-span-2">{t("Amount")}<input type="number" min="0.0001" step="any" value={transaction.amount} onChange={(event) => update(id, { amount: Number(event.target.value) })} className="mt-1 block w-full rounded-lg border border-slate-200 bg-surface px-2.5 py-2 text-sm text-slate-900" /></label>
                  <label className="text-xs font-semibold text-slate-600 lg:col-span-2">{t("Direction")}<select value={transaction.type} onChange={(event) => { update(id, { type: event.target.value as "income" | "expense", category_id: null }); setDrafts((current) => current.filter((rowId) => rowId !== id)); }} className="mt-1 block w-full rounded-lg border border-slate-200 bg-surface px-2.5 py-2 text-sm text-slate-900"><option value="expense">{t("Money out")}</option><option value="income">{t("Money in")}</option></select></label>
                  <label className="text-xs font-semibold text-slate-600 lg:col-span-2">{t("Currency")}<input maxLength={3} value={transaction.currency_code ?? ""} onChange={(event) => update(id, { currency_code: event.target.value.toUpperCase() })} placeholder={t("e.g. KHR")} className="mt-1 block w-full rounded-lg border border-slate-200 bg-surface px-2.5 py-2 text-sm uppercase text-slate-900" /></label>
                  <label className="text-xs font-semibold text-slate-600 lg:col-span-3">{t("Date")}<DateField value={transaction.transaction_date?.slice(0, 10) ?? ""} onChange={(date) => update(id, { transaction_date: joinDateTime(date, transaction.transaction_date?.slice(11) ?? "") || null })} className="mt-1" inputClassName="block w-full rounded-lg border border-slate-200 bg-surface px-2.5 py-2 text-sm text-slate-900" /></label>
                  <label className="text-xs font-semibold text-slate-600 lg:col-span-3">{t("Time (optional)")}<TimeInput value={transaction.transaction_date?.slice(11) ?? ""} onChange={(time) => update(id, { transaction_date: joinDateTime(transaction.transaction_date?.slice(0, 10) ?? "", time) || null })} className="mt-1 block w-full rounded-lg border border-slate-200 bg-surface px-2.5 py-2 text-sm text-slate-900" /></label>
                  <label className="text-xs font-semibold text-slate-600 lg:col-span-4">{t("Description")}<input maxLength={255} value={transaction.description ?? ""} onChange={(event) => update(id, { description: event.target.value })} className="mt-1 block w-full rounded-lg border border-slate-200 bg-surface px-2.5 py-2 text-sm text-slate-900" /></label>
                  <div className="lg:col-span-4">
                    <ImportCategoryField
                      key={transaction.type}
                      choices={categoriesFor(transaction.type)}
                      value={transaction.category_id ?? null}
                      suggestedName={hasSuggestion(transaction) ? (transaction.category_suggestion ?? "") : ""}
                      onChange={(categoryId) => update(id, { category_id: categoryId })}
                      onCreate={(name) => createCategory(name, transaction.type)}
                      onDraftChange={(drafting) => setDrafts((current) => [...current.filter((rowId) => rowId !== id), ...(drafting ? [id] : [])])}
                    />
                  </div>
                  <label className="text-xs font-semibold text-slate-600 lg:col-span-4">{t("Bank reference")}<input maxLength={100} value={transaction.reference ?? ""} onChange={(event) => update(id, { reference: event.target.value })} className="mt-1 block w-full rounded-lg border border-slate-200 bg-surface px-2.5 py-2 text-sm text-slate-900" /></label>
                  {accountCode && transaction.currency_code && transaction.currency_code.length === 3 && transaction.currency_code !== accountCode && (
                    <p className="rounded-lg border border-sky-200 bg-sky-50 px-3 py-2 text-sm text-sky-800 sm:col-span-2 lg:col-span-12">
                      💱 {t("{from} will be changed into {to} with your saved exchange rate when it is recorded.", { from: transaction.currency_code, to: accountCode })}
                    </p>
                  )}
                  {(hasSuggestion(transaction) || transaction.ai_note) && (
                    <div className="rounded-lg border border-orange-100 bg-orange-50/70 px-3 py-2.5 text-sm sm:col-span-2 lg:col-span-12">
                      <span className="font-semibold text-orange-900">{t("AI analysis")}</span>
                      <span className="ml-2 text-slate-700">{transaction.category_suggestion || t("Other")}</span>
                      {transaction.ai_note && <p className="mt-1 text-xs text-slate-600">{transaction.ai_note}</p>}
                    </div>
                  )}
                </div>
              ))}
            </div>
            <Pagination
              page={page}
              total={rows.length}
              label={t("entries")}
              onChange={(nextPage) => {
                // A category that was typed but not added is dropped with its page.
                setDrafts([]);
                setPage(nextPage);
              }}
              className="mt-4 !px-0"
            />
            {incomplete >= 0 && incompletePage !== page && (
              <p role="status" className="mt-2 rounded-lg bg-amber-50 px-3 py-2.5 text-sm text-amber-900">
                {t("An entry on page {page} still needs an amount, currency, or date.", { page: incompletePage })}{" "}
                <button type="button" onClick={() => { setDrafts([]); setPage(incompletePage); }} className="font-semibold underline underline-offset-2">{t("Show it")}</button>
              </p>
            )}
          </div>
        )}

        <div className="mt-6 flex flex-wrap justify-end gap-3 border-t border-slate-100 pt-5">
          {!importId ? (
            <button type="button" onClick={() => file && void read(file, account)} disabled={busy || !file || !account} className="rounded-lg bg-orange-500 px-4 py-2.5 text-sm font-semibold text-white hover:bg-orange-600 disabled:cursor-not-allowed disabled:opacity-50">
              {busy ? t("Reading file…") : t("Read file")}
            </button>
          ) : (
            <button type="button" onClick={() => void record()} disabled={busy || drafts.length > 0 || rows.length === 0 || incomplete >= 0} className="rounded-lg bg-orange-500 px-4 py-2.5 text-sm font-semibold text-white hover:bg-orange-600 disabled:cursor-not-allowed disabled:opacity-50">
              {busy ? t("Recording…") : t(rows.length === 1 ? "Record {count} transaction" : "Record {count} transactions", { count: rows.length })}
            </button>
          )}
        </div>
      </section>
    </div>
  );
}
