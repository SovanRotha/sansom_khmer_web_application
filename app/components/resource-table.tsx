"use client";

import Image from "next/image";
import { useCallback, useEffect, useRef, useState, type FormEvent, type ReactNode } from "react";
import { ApiError, getStorageUrl } from "@/lib/api";
import { bankTransactionImportsApi, transactionCategoriesApi, type BankImportPreview, type BankImportTransaction } from "@/lib/api/transactions";
import { useAppStatus } from "@/lib/app-status";
import { readReceiptText } from "@/lib/receipt-text";
import { formatRecordDate, fromLocalInput, parseRecordDate, toLocalInput } from "@/lib/dates";
import { isPageCached, useCachedState } from "@/lib/page-cache";
import { DateField } from "./date-field";
import { DateTimeField, joinDateTime, TimeInput } from "./date-time-field";
import { ImportCategoryField } from "./import-category-field";
import { PAGE_SIZE, Pagination, usePagination } from "./pagination";

export type ResourceField = {
  name: string;
  label: string;
  type?: "text" | "number" | "date" | "datetime-local" | "boolean" | "textarea" | "image" | "color" | "select";
  required?: boolean;
  hideOnCreate?: boolean;
  hideInForm?: boolean;
  hideOnEdit?: boolean;
  hideInTable?: boolean;
  /** Only part of the form while another field has this value. */
  showWhen?: { field: string; value: string };
  hint?: string;
  /** Names the empty choice when leaving it empty means something. */
  emptyLabel?: string;
  defaultValue?: string | number | boolean | null;
  defaultValueFactory?: () => string | number | boolean | null;
  placeholder?: string;
  optionsLoader?: (ownerId: number) => Promise<ResourceChoice[]>;
  deriveFrom?: { field: string; metadataKey: string };
};

export type ResourceChoice = {
  value: number | string;
  label: string;
  metadata?: Record<string, unknown>;
};

export type ResourceRow = Record<string, unknown> & { id: number };

export type ResourceActions = {
  list: () => Promise<ResourceRow[]>;
  create: (input: Record<string, unknown>) => Promise<ResourceRow>;
  update: (id: number, input: Record<string, unknown>) => Promise<unknown>;
  remove: (id: number) => Promise<void>;
  uploadImage?: (id: number, file: File) => Promise<unknown>;
  removeImage?: (id: number) => Promise<unknown>;
};

type ResourceTableProps = {
  title: string;
  fields: ResourceField[];
  actions: ResourceActions;
  ownerId: number;
  ownerScoped?: boolean;
  /** Replaces the form for a new record with another way of adding one. */
  onAdd?: () => void;
  /** Replaces the table with another way of showing the records. */
  renderRows?: (view: RowsView) => ReactNode;
};

type RowsView = {
  rows: ResourceRow[];
  pageItems: ResourceRow[];
  edit: (id: number) => void;
  remove: (id: number) => void;
};

function CustomRows({ render, ...view }: RowsView & { render: (view: RowsView) => ReactNode }) {
  return render(view);
}

/** "Other" means that nothing more specific was recognised. */
function hasSuggestion({ category_suggestion }: BankImportTransaction): boolean {
  return Boolean(category_suggestion) && category_suggestion?.toLowerCase() !== "other";
}

function displayValue(value: unknown): string {
  if (value === null || value === undefined || value === "") {
    return "—";
  }

  if (typeof value === "object") {
    return JSON.stringify(value);
  }

  return String(value);
}

function csvCell(value: unknown): string {
  let text = value === null || value === undefined ? "" : displayValue(value);
  if (/^[\s]*[=+@-]/.test(text)) text = `'${text}`;
  return `"${text.replaceAll('"', '""')}"`;
}

function getErrorMessage(error: unknown, fallback: string): string {
  if (error instanceof ApiError) {
    const validationMessages = Object.values(error.errors ?? {}).flat();
    return validationMessages.length
      ? validationMessages.join(" ")
      : error.message;
  }

  return fallback;
}

function fieldValue(value: unknown, type: ResourceField["type"]): string | number {
  if (value === null || value === undefined) {
    return "";
  }

  if (type === "date" && typeof value === "string") {
    return value.slice(0, 10);
  }
  if (type === "datetime-local" && typeof value === "string") {
    return toLocalInput(value);
  }

  if (typeof value === "string" || typeof value === "number") {
    return value;
  }

  return "";
}

function initialFieldValue(field: ResourceField): string | number | boolean {
  return field.defaultValue ?? (field.type === "boolean" ? false : field.type === "color" ? "#6366f1" : "");
}

/** An account's balance or lock, shown while choosing but not in the table. */
function optionText(option: ResourceChoice): string {
  const detail = option.metadata?.detail;
  return typeof detail === "string" ? `${option.label} · ${detail}` : option.label;
}

function colorInputValue(value: unknown, fallback: string): string {
  return typeof value === "string" && /^#[\da-f]{6}$/i.test(value)
    ? value
    : fallback;
}

export function ResourceTable({
  title,
  fields,
  actions,
  ownerId,
  ownerScoped = false,
  onAdd,
  renderRows,
}: ResourceTableProps) {
  const [rows, setRows] = useCachedState<ResourceRow[]>(`rows:${title}`, []);
  const { import_enabled: importEnabled } = useAppStatus();
  const [loading, setLoading] = useState(() => !isPageCached(`rows:${title}`));
  /** Goes up with every change made here, so an older answer cannot undo it. */
  const changesRef = useRef(0);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [editing, setEditing] = useState<ResourceRow | null>(null);
  const [dialogOpen, setDialogOpen] = useState(false);
  /** Choices changed in the open form that decide which other fields are shown. */
  const [formChoices, setFormChoices] = useState<Record<string, string>>({});
  /** Goes up when a change here can alter what the choices say, such as a balance. */
  const [optionsVersion, setOptionsVersion] = useState(0);
  const [fieldOptions, setFieldOptions] = useCachedState<
    Record<string, ResourceChoice[]>
  >(`options:${title}`, {});
  const [optionsLoading, setOptionsLoading] = useState(
    () => !isPageCached(`options:${title}`) && fields.some((field) => field.optionsLoader),
  );
  const [bankImportOpen, setBankImportOpen] = useState(false);
  const [bankImportFile, setBankImportFile] = useState<File | null>(null);
  const [bankImportAccount, setBankImportAccount] = useState("");
  const [bankImportId, setBankImportId] = useState<number | null>(null);
  const [bankImportRows, setBankImportRows] = useState<BankImportPreview[]>([]);
  const [bankImportDrafts, setBankImportDrafts] = useState<number[]>([]);
  const { pageItems, page, setPage, showIndex } = usePagination(rows, `rows:${title}`);
  const {
    pageItems: importPageItems,
    page: importPage,
    setPage: setImportPage,
  } = usePagination(bankImportRows, "bank-import");
  const incompleteImport = bankImportRows.findIndex(
    ({ transaction }) => !transaction.amount || !transaction.transaction_date || !transaction.currency_code,
  );
  const incompleteImportPage = Math.floor(incompleteImport / PAGE_SIZE) + 1;
  const [bankImportBusy, setBankImportBusy] = useState(false);
  const [bankImportError, setBankImportError] = useState<string | null>(null);

  const loadRows = useCallback(async (): Promise<ResourceRow[]> => {
    const records = await actions.list();
    if (title === "Transactions") {
      // Newest day first, then the latest added, so a new entry is at the top.
      records.sort(
        (left, right) =>
          parseRecordDate(String(right.transaction_date)).getTime() -
            parseRecordDate(String(left.transaction_date)).getTime() ||
          Number(right.id) - Number(left.id),
      );
    }
    return ownerScoped
      ? records.filter((row) => Number(row.user_id) === ownerId)
      : records;
  }, [actions, ownerId, ownerScoped, title]);

  /** Loads the rows again and, when given, goes to the page that holds one of them. */
  async function refresh(showId?: number) {
    changesRef.current += 1;
    setOptionsVersion((version) => version + 1);
    const changes = changesRef.current;
    setLoading(true);
    setError(null);

    try {
      const nextRows = await loadRows();
      if (changes === changesRef.current) {
        setRows(nextRows);
        const index = nextRows.findIndex((row) => row.id === showId);
        if (index >= 0) showIndex(index);
      }
    } catch (caughtError) {
      setError(getErrorMessage(caughtError, "Unable to load this resource."));
    } finally {
      setLoading(false);
    }
  }

  function importCategories(type: BankImportTransaction["type"]): ResourceChoice[] {
    return (fieldOptions.category_id ?? []).filter((choice) => choice.metadata?.type === type);
  }

  function suggestedCategoryId({ type, category_suggestion }: BankImportTransaction): number | null {
    const match = importCategories(type).find(
      (choice) => String(choice.metadata?.name).toLowerCase() === category_suggestion?.toLowerCase(),
    );
    return match ? Number(match.value) : null;
  }

  async function createImportCategory(name: string, type: BankImportTransaction["type"]): Promise<number> {
    const category = await transactionCategoriesApi.create({ user_id: ownerId, name, type });
    setFieldOptions((current) => ({
      ...current,
      category_id: [
        ...(current.category_id ?? []),
        { value: category.id, label: `${name} · ${type}`, metadata: { name, type } },
      ],
    }));
    return category.id;
  }

  async function analyzeBankFile() {
    if (!bankImportFile || !bankImportAccount) {
      setBankImportError("Choose an account and a bank file first.");
      return;
    }
    setBankImportBusy(true);
    setBankImportError(null);
    try {
      const receiptText = await readReceiptText(bankImportFile);
      const response = await bankTransactionImportsApi.analyze(bankImportFile, Number(bankImportAccount), receiptText);
      setBankImportId(response.data.import.id);
      setBankImportDrafts([]);
      setImportPage(1);
      setBankImportRows(response.data.transactions.map((row) => ({
        ...row,
        transaction: { ...row.transaction, category_id: suggestedCategoryId(row.transaction) },
      })));
    } catch (caughtError) {
      setBankImportError(getErrorMessage(caughtError, "Could not read this bank file."));
    } finally {
      setBankImportBusy(false);
    }
  }

  async function commitBankImport() {
    if (!bankImportId) return;
    setBankImportBusy(true);
    setBankImportError(null);
    try {
      const transactions = bankImportRows.map(({ id, transaction }) => ({
        id,
        ...transaction,
        transaction_date: transaction.transaction_date && fromLocalInput(transaction.transaction_date),
      }));
      const response = await bankTransactionImportsApi.commit(bankImportId, transactions);
      setBankImportOpen(false);
      setBankImportFile(null);
      setBankImportRows([]);
      setBankImportId(null);
      setPage(1);
      await refresh();
      window.alert(`${response.data.imported_count} bank transaction${response.data.imported_count === 1 ? "" : "s"} added to your account.`);
    } catch (caughtError) {
      setBankImportError(getErrorMessage(caughtError, "Could not record these bank transactions."));
    } finally {
      setBankImportBusy(false);
    }
  }

  function updateBankImportRow(id: number, values: Partial<BankImportTransaction>) {
    setBankImportRows((current) => current.map((row) => row.id === id
      ? { ...row, transaction: { ...row.transaction, ...values } }
      : row));
  }

  useEffect(() => {
    let cancelled = false;

    async function loadRecords() {
      try {
        const changes = changesRef.current;
        const nextRows = await loadRows();
        if (!cancelled && changes === changesRef.current) {
          setRows(nextRows);
          setError(null);
        }
      } catch (caughtError) {
        if (!cancelled) {
          setError(getErrorMessage(caughtError, "Unable to load this resource."));
        }
      } finally {
        if (!cancelled) {
          setLoading(false);
        }
      }
    }

    void loadRecords();

    return () => {
      cancelled = true;
    };
  }, [loadRows, setRows]);

  useEffect(() => {
    const selectableFields = fields.filter((field) => field.optionsLoader);
    if (selectableFields.length === 0) return;

    let cancelled = false;

    const loaders = new Map<NonNullable<ResourceField["optionsLoader"]>, string[]>();
    for (const field of selectableFields) {
      const loader = field.optionsLoader!;
      loaders.set(loader, [...(loaders.get(loader) ?? []), field.name]);
    }

    void Promise.all(
      Array.from(loaders, async ([loader, names]) => ({
        names,
        options: await loader(ownerId),
      })),
    )
      .then((groups) => {
        if (!cancelled) {
          setFieldOptions((current) => ({
            ...current,
            ...Object.fromEntries(
              groups.flatMap(({ names, options }) =>
                names.map((name) => [name, options]),
              ),
            ),
          }));
        }
      })
      .catch((caughtError: unknown) => {
        if (!cancelled) {
          setError(
            getErrorMessage(caughtError, "Unable to load related records."),
          );
        }
      })
      .finally(() => {
        if (!cancelled) setOptionsLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [fields, optionsVersion, ownerId, setFieldOptions]);

  function openForm(row: ResourceRow | null) {
    setEditing(row);
    setFormChoices({});
    setError(null);
    setDialogOpen(true);
  }

  function isShown({ showWhen }: ResourceField): boolean {
    if (!showWhen) return true;
    const source = fields.find((field) => field.name === showWhen.field);
    const value = formChoices[showWhen.field] ?? (editing ? editing[showWhen.field] : source && initialFieldValue(source));
    return value === showWhen.value;
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const formElement = event.currentTarget;
    const formData = new FormData(formElement);
    const input: Record<string, unknown> = {};

    for (const field of fields) {
      if (field.hideInForm || (editing && field.hideOnEdit)) continue;

      const value = formData.get(field.name);
      if (field.type === "boolean") {
        input[field.name] = value === "on";
        continue;
      }
      if (value === null) {
        if (field.deriveFrom) {
          const sourceValue = formData.get(field.deriveFrom.field);
          const sourceChoice = fieldOptions[field.deriveFrom.field]?.find(
            (choice) => String(choice.value) === String(sourceValue),
          );
          input[field.name] =
            sourceChoice?.metadata?.[field.deriveFrom.metadataKey] ?? null;
        } else if (field.defaultValueFactory) {
          input[field.name] = field.defaultValueFactory();
        } else {
          input[field.name] =
            field.defaultValue !== undefined ? field.defaultValue : null;
        }
        continue;
      }
      if (field.type === "image") {
        continue;
      } else if (field.type === "number") {
        input[field.name] =
          value === "" && !field.required ? null : Number(value);
      } else if (field.type === "datetime-local") {
        input[field.name] = fromLocalInput(String(value));
      } else {
        input[field.name] =
          value === "" && !field.required ? null : String(value ?? "");
      }
    }
    if (ownerScoped) {
      input.user_id = ownerId;
    }

    setSaving(true);
    setError(null);
    let newlyCreated: ResourceRow | null = null;

    try {
      let savedRecord: ResourceRow;
      if (editing) {
        await actions.update(editing.id, input);
        savedRecord = editing;
      } else {
        savedRecord = await actions.create(input);
        newlyCreated = savedRecord;
      }

      const imageField = fields.find((field) => field.type === "image");
      const imageFile = imageField
        ? formData.get(imageField.name)
        : null;

      if (imageFile instanceof File && imageFile.size > 0) {
        if (!actions.uploadImage) {
          throw new Error("Image upload is not configured for this resource.");
        }

        await actions.uploadImage(savedRecord.id, imageFile);
      }
      setEditing(null);
      setDialogOpen(false);
      formElement.reset();
      await refresh(newlyCreated?.id);
    } catch (caughtError) {
      if (newlyCreated) {
        const createdRecord = newlyCreated;
        setEditing(createdRecord);
        setDialogOpen(true);
        setRows((currentRows) => [createdRecord, ...currentRows]);
        setError(
          `Record created, but its image could not be uploaded. ${getErrorMessage(
            caughtError,
            "Try selecting the image again.",
          )}`,
        );
        return;
      }

      setError(
        getErrorMessage(
          caughtError,
          "Unable to save this record.",
        ),
      );
    } finally {
      setSaving(false);
    }
  }

  async function remove(row: ResourceRow) {
    const question =
      title === "Accounts"
        ? `Delete ${String(row.name)}? All of its transactions are deleted too.`
        : `Delete this ${title.toLowerCase()} record?`;
    if (!window.confirm(question)) {
      return;
    }

    setError(null);
    try {
      await actions.remove(row.id);
      changesRef.current += 1;
      setOptionsVersion((version) => version + 1);
      setRows((currentRows) =>
        currentRows.filter((currentRow) => currentRow.id !== row.id),
      );
    } catch (caughtError) {
      setError(getErrorMessage(caughtError, "Unable to delete this record."));
    }
  }

  async function removeImage(field: ResourceField) {
    if (
      !editing ||
      !actions.removeImage ||
      !window.confirm(`Remove this ${field.label.toLowerCase()}?`)
    ) {
      return;
    }

    setSaving(true);
    setError(null);
    try {
      await actions.removeImage(editing.id);
      changesRef.current += 1;
      setEditing({ ...editing, [field.name]: null });
      setRows((currentRows) =>
        currentRows.map((row) =>
          row.id === editing.id ? { ...row, [field.name]: null } : row,
        ),
      );
    } catch (caughtError) {
      setError(getErrorMessage(caughtError, "Unable to remove this image."));
    } finally {
      setSaving(false);
    }
  }

  function exportTransactionsCsv() {
    const headers = ["ID", ...fields.map((field) => field.label)];
    const records = rows.map((row) => [
      row.id,
      ...fields.map((field) => {
        const value = row[field.name];
        if (field.type === "datetime-local" && typeof value === "string") {
          return formatRecordDate(value);
        }
        if (field.optionsLoader && value !== null && value !== undefined && value !== "") {
          return fieldOptions[field.name]?.find((option) => String(option.value) === String(value))?.label ?? value;
        }
        return value;
      }),
    ]);
    const csv = [headers, ...records].map((record) => record.map(csvCell).join(",")).join("\r\n");
    const blob = new Blob([`\uFEFF${csv}`], { type: "text/csv;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = `transactions-${new Date().toISOString().slice(0, 10)}.csv`;
    link.click();
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  const columns = ["id", ...fields.filter((field) => !field.hideInTable).map((field) => field.name)];
  const recordLabel = title === "Transactions" ? "transaction" : title === "Accounts" ? "account" : title.toLowerCase();
  function withRow(id: number, action: (row: ResourceRow) => void) {
    const row = rows.find((item) => item.id === id);
    if (row) action(row);
  }

  return (
    <section className={renderRows ? "scroll-mt-24" : "scroll-mt-24 overflow-hidden rounded-2xl border border-slate-200 bg-surface shadow-sm"}>
      <header className={`flex flex-wrap items-center justify-between gap-3 ${renderRows ? "pb-4" : "border-b border-slate-100 px-5 py-4"}`}>
        <div>
          <h2 className="font-semibold text-slate-950">{title}</h2>
          <p className="mt-0.5 text-xs text-slate-500">
            {rows.length} {title === "Accounts" ? "account" : "record"}{rows.length === 1 ? "" : "s"}
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          {title === "Transactions" && (
            <>
              {importEnabled && <button
                type="button"
                onClick={() => {
                  setBankImportOpen(true);
                  setBankImportError(null);
                  setBankImportRows([]);
                  setBankImportId(null);
                }}
                className="rounded-lg bg-orange-500 px-3 py-2 text-sm font-semibold text-white transition hover:bg-orange-600"
              >
                Import bank file
              </button>}
              <button
                type="button"
                onClick={exportTransactionsCsv}
                disabled={loading || rows.length === 0}
                className="rounded-lg border border-orange-200 bg-orange-50 px-3 py-2 text-sm font-semibold text-orange-800 transition hover:bg-orange-100 disabled:cursor-not-allowed disabled:opacity-50"
              >
                Export CSV
              </button>
            </>
          )}
          <button
            type="button"
            onClick={onAdd ?? (() => openForm(null))}
            className="rounded-lg bg-orange-500 px-3 py-2 text-sm font-semibold text-white transition hover:bg-orange-600"
          >
            {title === "Transactions" || title === "Accounts" ? `Add ${recordLabel}` : "Add record"}
          </button>
          <button
            type="button"
            onClick={() => void refresh()}
            disabled={loading}
            className="rounded-lg border border-slate-200 px-3 py-2 text-sm font-semibold text-slate-700 transition hover:bg-slate-50 disabled:opacity-50"
          >
            {loading && rows.length > 0 ? "Refreshing…" : "Refresh"}
          </button>
        </div>
      </header>

      {bankImportOpen && title === "Transactions" && (
        <div className="fixed inset-0 z-40 flex items-center justify-center p-4">
          <button type="button" aria-label="Close bank import" disabled={bankImportBusy} onClick={() => setBankImportOpen(false)} className="absolute inset-0 bg-black/50" />
          <section role="dialog" aria-modal="true" aria-labelledby="bank-import-title" className="relative z-10 max-h-[92vh] w-full max-w-5xl overflow-y-auto rounded-2xl bg-surface p-5 shadow-2xl sm:p-7">
            <div className="flex flex-wrap items-start justify-between gap-4">
              <div>
                <h3 id="bank-import-title" className="text-xl font-bold text-slate-950">Import bank transactions</h3>
                <p className="mt-1 text-sm text-slate-600">Upload a statement or receipt. Review the extracted details before they update your account.</p>
              </div>
              <button type="button" disabled={bankImportBusy} onClick={() => setBankImportOpen(false)} className="rounded-lg border border-slate-200 px-3 py-2 text-sm font-semibold text-slate-700">Close</button>
            </div>
            <div className="mt-6 grid gap-4 sm:grid-cols-2">
              <label className="text-sm font-semibold text-slate-700">
                Bank account
                <select value={bankImportAccount} onChange={(event) => setBankImportAccount(event.target.value)} disabled={bankImportId !== null} className="mt-1.5 w-full rounded-lg border border-slate-200 bg-surface px-3 py-2.5 font-normal">
                  <option value="">Choose account</option>
                  {(fieldOptions.account_id ?? []).map((choice) => <option key={choice.value} value={choice.value}>{optionText(choice)}</option>)}
                </select>
              </label>
              <label className="text-sm font-semibold text-slate-700">
                Bank file
                <input type="file" accept=".csv,.txt,.png,.jpg,.jpeg,.webp,image/png,image/jpeg,image/webp,text/csv" disabled={bankImportId !== null} onChange={(event) => setBankImportFile(event.target.files?.[0] ?? null)} className="mt-1.5 block w-full rounded-lg border border-slate-200 p-2 text-sm file:mr-3 file:rounded-md file:border-0 file:bg-orange-50 file:px-3 file:py-2 file:font-semibold file:text-orange-800" />
                <span className="mt-1 block text-xs font-normal text-slate-500">CSV, TXT, PNG, JPG, or WebP · up to 10 MB</span>
              </label>
            </div>
            {bankImportError && <p role="alert" className="mt-4 rounded-lg bg-red-50 p-3 text-sm text-red-700">{bankImportError}</p>}
            {bankImportRows.length > 0 && (
              <div className="mt-6 scroll-mt-4">
                <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                  <div><h4 className="font-semibold text-slate-900">Review imported entries</h4><p className="text-sm text-slate-500">Check each amount, direction, currency, date, and time, and choose a category before recording.</p></div>
                  <span className="rounded-full bg-orange-50 px-3 py-1 text-sm font-semibold text-orange-800">{bankImportRows.length} found</span>
                </div>
                <div className="space-y-3">
                  {importPageItems.map(({ id, transaction }) => (
                    <div key={id} className="grid gap-3 rounded-xl border border-slate-200 bg-slate-50/70 p-4 sm:grid-cols-2 lg:grid-cols-12">
                      <label className="text-xs font-semibold text-slate-600 lg:col-span-2">Amount<input type="number" min="0.0001" step="any" value={transaction.amount} onChange={(event) => updateBankImportRow(id, { amount: Number(event.target.value) })} className="mt-1 block w-full rounded-lg border border-slate-200 bg-surface px-2.5 py-2 text-sm text-slate-900" /></label>
                      <label className="text-xs font-semibold text-slate-600 lg:col-span-2">Direction<select value={transaction.type} onChange={(event) => { updateBankImportRow(id, { type: event.target.value as "income" | "expense", category_id: null }); setBankImportDrafts((current) => current.filter((rowId) => rowId !== id)); }} className="mt-1 block w-full rounded-lg border border-slate-200 bg-surface px-2.5 py-2 text-sm text-slate-900"><option value="expense">Money out</option><option value="income">Money in</option></select></label>
                      <label className="text-xs font-semibold text-slate-600 lg:col-span-2">Currency<input maxLength={3} value={transaction.currency_code ?? ""} onChange={(event) => updateBankImportRow(id, { currency_code: event.target.value.toUpperCase() })} placeholder="e.g. KHR" className="mt-1 block w-full rounded-lg border border-slate-200 bg-surface px-2.5 py-2 text-sm uppercase text-slate-900" /></label>
                      <label className="text-xs font-semibold text-slate-600 lg:col-span-3">Date<DateField value={transaction.transaction_date?.slice(0, 10) ?? ""} onChange={(date) => updateBankImportRow(id, { transaction_date: joinDateTime(date, transaction.transaction_date?.slice(11) ?? "") || null })} className="mt-1" inputClassName="block w-full rounded-lg border border-slate-200 bg-surface px-2.5 py-2 text-sm text-slate-900" /></label>
                      <label className="text-xs font-semibold text-slate-600 lg:col-span-3">Time (optional)<TimeInput value={transaction.transaction_date?.slice(11) ?? ""} onChange={(time) => updateBankImportRow(id, { transaction_date: joinDateTime(transaction.transaction_date?.slice(0, 10) ?? "", time) || null })} className="mt-1 block w-full rounded-lg border border-slate-200 bg-surface px-2.5 py-2 text-sm text-slate-900" /></label>
                      <label className="text-xs font-semibold text-slate-600 lg:col-span-4">Description<input maxLength={255} value={transaction.description ?? ""} onChange={(event) => updateBankImportRow(id, { description: event.target.value })} className="mt-1 block w-full rounded-lg border border-slate-200 bg-surface px-2.5 py-2 text-sm text-slate-900" /></label>
                      <div className="lg:col-span-4">
                        <ImportCategoryField
                          key={transaction.type}
                          choices={importCategories(transaction.type)}
                          value={transaction.category_id ?? null}
                          suggestedName={hasSuggestion(transaction) ? (transaction.category_suggestion ?? "") : ""}
                          onChange={(categoryId) => updateBankImportRow(id, { category_id: categoryId })}
                          onCreate={(name) => createImportCategory(name, transaction.type)}
                          onDraftChange={(drafting) => setBankImportDrafts((current) => [...current.filter((rowId) => rowId !== id), ...(drafting ? [id] : [])])}
                        />
                      </div>
                      <label className="text-xs font-semibold text-slate-600 lg:col-span-4">Bank reference<input maxLength={100} value={transaction.reference ?? ""} onChange={(event) => updateBankImportRow(id, { reference: event.target.value })} className="mt-1 block w-full rounded-lg border border-slate-200 bg-surface px-2.5 py-2 text-sm text-slate-900" /></label>
                      {(hasSuggestion(transaction) || transaction.ai_note) && <div className="sm:col-span-2 lg:col-span-12 rounded-lg border border-orange-100 bg-orange-50/70 px-3 py-2.5 text-sm">
                        <span className="font-semibold text-orange-900">AI analysis</span>
                        <span className="ml-2 text-slate-700">{transaction.category_suggestion || "Other"}</span>
                        {transaction.ai_note && <p className="mt-1 text-xs text-slate-600">{transaction.ai_note}</p>}
                      </div>}
                    </div>
                  ))}
                </div>
                <Pagination
                  page={importPage}
                  total={bankImportRows.length}
                  label="entries"
                  onChange={(nextPage) => {
                    // A category that was typed but not added is dropped with its page.
                    setBankImportDrafts([]);
                    setImportPage(nextPage);
                  }}
                  className="mt-4 !px-0"
                />
                {incompleteImport >= 0 && incompleteImportPage !== importPage && (
                  <p role="status" className="mt-2 rounded-lg bg-amber-50 px-3 py-2.5 text-sm text-amber-900">
                    An entry on page {incompleteImportPage} still needs an amount, currency, or date.{" "}
                    <button type="button" onClick={() => { setBankImportDrafts([]); setImportPage(incompleteImportPage); }} className="font-semibold underline underline-offset-2">
                      Show it
                    </button>
                  </p>
                )}
              </div>
            )}
            <div className="mt-6 flex flex-wrap justify-end gap-3 border-t border-slate-100 pt-5">
              {!bankImportId ? (
                <button type="button" onClick={() => void analyzeBankFile()} disabled={bankImportBusy || !bankImportFile || !bankImportAccount} className="rounded-lg bg-orange-500 px-4 py-2.5 text-sm font-semibold text-white hover:bg-orange-600 disabled:cursor-not-allowed disabled:opacity-50">{bankImportBusy ? "Reading file…" : "Read bank file"}</button>
              ) : (
                <button type="button" onClick={() => void commitBankImport()} disabled={bankImportBusy || bankImportDrafts.length > 0 || bankImportRows.length === 0 || incompleteImport >= 0} className="rounded-lg bg-orange-500 px-4 py-2.5 text-sm font-semibold text-white hover:bg-orange-600 disabled:cursor-not-allowed disabled:opacity-50">{bankImportBusy ? "Recording…" : `Record ${bankImportRows.length} transaction${bankImportRows.length === 1 ? "" : "s"}`}</button>
              )}
            </div>
          </section>
        </div>
      )}

      {error && !dialogOpen && (
        <div
          role="alert"
          className="mx-5 mt-5 rounded-xl bg-red-50 p-4 text-sm text-red-700"
        >
          {error}
        </div>
      )}

      {dialogOpen && (
        <div className="fixed inset-0 z-30 flex items-center justify-center p-4">
          <button
            type="button"
            aria-label="Close dialog"
            disabled={saving}
            onClick={() => {
              setDialogOpen(false);
              setEditing(null);
            }}
            className="absolute inset-0 cursor-default bg-black/45"
          />
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="resource-dialog-title"
            className="relative z-10 max-h-[90vh] w-full max-w-4xl overflow-y-auto rounded-2xl bg-surface shadow-2xl"
          >
            <form
              onSubmit={(event) => void submit(event)}
              onChange={({ target }) => {
                if (target instanceof HTMLSelectElement && fields.some((field) => field.showWhen?.field === target.name)) {
                  setFormChoices((current) => ({ ...current, [target.name]: target.value }));
                }
              }}
              className="p-5 sm:p-7"
            >
              <div className="mb-6 flex items-start justify-between gap-4">
                <div>
                  <h3
                    id="resource-dialog-title"
                    className="text-lg font-semibold text-slate-950"
                  >
                    {editing
                      ? `Edit ${recordLabel}`
                      : `New ${recordLabel}`}
                  </h3>
                  <p className="mt-1 text-sm text-slate-500">
                    {title === "Transactions" && !editing
                      ? "Enter the essentials. Date, time, and currency are filled in automatically."
                      : "Complete the fields below and save your changes."}
                  </p>
                </div>
                <button
                  type="button"
                  disabled={saving}
                  onClick={() => {
                    setDialogOpen(false);
                    setEditing(null);
                  }}
                  className="rounded-lg border border-slate-200 px-3 py-2 text-sm font-medium text-slate-600 hover:bg-slate-50 disabled:opacity-50"
                >
                  Cancel
                </button>
              </div>
              {error && (
                <p role="alert" className="mb-5 rounded-xl bg-red-50 p-4 text-sm text-red-700">
                  {error}
                </p>
              )}
              <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
                {fields
                  .filter(
                    (field) =>
                      !field.hideInForm &&
                      (editing ? !field.hideOnEdit : !field.hideOnCreate) &&
                      isShown(field),
                  )
                  .map((field) => (
                  <label
                    key={field.name}
                    className={`block text-base font-medium text-slate-700 ${
                      field.type === "textarea"
                        ? "sm:col-span-2 xl:col-span-3"
                        : field.type === "datetime-local"
                          ? "sm:col-span-2"
                          : ""
                    }`}
                  >
                    {field.label}
                    {field.type === "image" ? (
                      <div className="mt-2">
                        {editing &&
                          typeof editing[field.name] === "string" &&
                          getStorageUrl(editing[field.name] as string) && (
                            <Image
                              src={getStorageUrl(editing[field.name] as string) ?? ""}
                              alt={`${field.label} preview`}
                              width={64}
                              height={64}
                              unoptimized
                              className="mb-3 size-16 rounded-lg border border-slate-200 object-cover"
                            />
                          )}
                        <input
                          key={`${editing?.id ?? "new"}-${field.name}`}
                          name={field.name}
                          type="file"
                          accept="image/png,image/jpeg,image/webp"
                          className="block w-full text-sm text-slate-600 file:mr-3 file:rounded-lg file:border-0 file:bg-orange-50 file:px-3 file:py-2 file:font-medium file:text-orange-800 hover:file:bg-orange-100"
                        />
                        <span className="mt-1 block text-xs font-normal text-slate-500">
                          PNG, JPG, or WebP; maximum 5 MB.
                        </span>
                        {editing &&
                          typeof editing[field.name] === "string" &&
                          actions.removeImage && (
                            <button
                              type="button"
                              disabled={saving}
                              onClick={() => void removeImage(field)}
                              className="mt-2 text-xs font-semibold text-red-600 hover:text-red-800 disabled:opacity-50"
                            >
                              Remove image
                            </button>
                          )}
                      </div>
                    ) : field.optionsLoader ? (
                      <select
                        key={`${editing?.id ?? "new"}-${field.name}-${(fieldOptions[field.name] ?? []).map((option) => option.value).join(",")}`}
                        name={field.name}
                        required={field.required}
                        defaultValue={
                          editing
                            ? String(editing[field.name] ?? "")
                            : String(initialFieldValue(field))
                        }
                        disabled={optionsLoading}
                        className="mt-1.5 w-full rounded-lg border border-slate-200 bg-surface px-3 py-2 text-base outline-none placeholder:text-slate-400 focus:border-emerald-500 focus:ring-2 focus:ring-emerald-100 disabled:bg-slate-50"
                      >
                        <option value="">
                          {optionsLoading
                            ? "Loading options…"
                            : (fieldOptions[field.name] ?? []).length === 0
                              ? "No records available"
                              : field.emptyLabel ?? `Choose ${field.label.toLowerCase()}`}
                        </option>
                        {editing &&
                          editing[field.name] !== null &&
                          editing[field.name] !== undefined &&
                          !(fieldOptions[field.name] ?? []).some(
                            (option) =>
                              String(option.value) ===
                              String(editing[field.name]),
                          ) && (
                            <option value={String(editing[field.name])}>
                              Current value: {String(editing[field.name])}
                            </option>
                          )}
                        {(fieldOptions[field.name] ?? []).map((option) => (
                          <option key={option.value} value={option.value}>
                            {optionText(option)}
                          </option>
                        ))}
                      </select>
                    ) : field.type === "boolean" ? (
                      <span className="mt-2 flex items-center gap-2">
                        <input
                          key={`${editing?.id ?? "new"}-${field.name}`}
                          name={field.name}
                          type="checkbox"
                          defaultChecked={
                            editing
                              ? Boolean(editing[field.name])
                              : Boolean(initialFieldValue(field))
                          }
                          className="size-4 rounded border-slate-300 accent-emerald-700"
                        />
                        <span className="text-xs font-normal text-slate-500">
                          Enabled
                        </span>
                      </span>
                    ) : field.type === "textarea" ? (
                      <textarea
                        key={`${editing?.id ?? "new"}-${field.name}`}
                        name={field.name}
                        required={field.required}
                        placeholder={field.placeholder}
                        defaultValue={String(
                          editing
                            ? fieldValue(editing[field.name], field.type)
                            : initialFieldValue(field),
                        )}
                        rows={3}
                        className="mt-1.5 w-full rounded-lg border border-slate-200 bg-surface px-3 py-2 text-base outline-none placeholder:text-sm placeholder:text-slate-400 focus:border-emerald-500 focus:ring-2 focus:ring-emerald-100"
                      />
                    ) : field.type === "datetime-local" ? (
                      <DateTimeField
                        key={`${editing?.id ?? "new"}-${field.name}`}
                        name={field.name}
                        required={field.required}
                        defaultValue={String(
                          editing
                            ? fieldValue(editing[field.name], field.type)
                            : initialFieldValue(field),
                        )}
                        className="mt-1.5"
                        inputClassName="w-full rounded-lg border border-slate-200 bg-surface px-3 py-2 text-base outline-none focus:border-emerald-500 focus:ring-2 focus:ring-emerald-100"
                      />
                    ) : field.type === "date" ? (
                      <DateField
                        key={`${editing?.id ?? "new"}-${field.name}`}
                        name={field.name}
                        required={field.required}
                        defaultValue={String(
                          editing
                            ? fieldValue(editing[field.name], field.type)
                            : initialFieldValue(field),
                        )}
                        className="mt-1.5"
                        inputClassName="w-full rounded-lg border border-slate-200 bg-surface px-3 py-2 text-base outline-none focus:border-emerald-500 focus:ring-2 focus:ring-emerald-100"
                      />
                    ) : (
                      <>
                        <input
                          key={`${editing?.id ?? "new"}-${field.name}`}
                          name={field.name}
                          type={field.type ?? "text"}
                          required={field.required}
                          placeholder={field.placeholder}
                          step={field.type === "number" ? "any" : undefined}
                          defaultValue={
                            field.type === "color"
                              ? colorInputValue(
                                  editing
                                    ? editing[field.name]
                                    : initialFieldValue(field),
                                  String(initialFieldValue(field)),
                                )
                              : editing
                                ? fieldValue(editing[field.name], field.type)
                                : initialFieldValue(field).toString()
                          }
                          className={`mt-1.5 w-full rounded-lg border border-slate-200 bg-surface px-3 py-2 text-base outline-none placeholder:text-sm placeholder:text-slate-400 focus:border-emerald-500 focus:ring-2 focus:ring-emerald-100 ${field.type === "color" ? "h-12 cursor-pointer p-1.5" : ""}`}
                        />
                        {field.type === "color" && (
                          <span className="mt-1 block text-sm font-normal text-slate-500">
                            Pick a color using the swatch.
                          </span>
                        )}
                      </>
                    )}
                    {field.hint && (
                      <span className="mt-1 block text-xs font-normal text-slate-500">{field.hint}</span>
                    )}
                  </label>
                ))}
              </div>
              <div className="mt-7 flex justify-end gap-3">
                <button
                  type="submit"
                  disabled={saving}
                  className="rounded-lg bg-orange-500 px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-orange-600 disabled:cursor-not-allowed disabled:opacity-60"
                >
                  {saving
                    ? "Saving..."
                    : editing
                      ? "Save changes"
                      : title === "Transactions"
                        ? "Create transaction"
                        : "Create record"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {loading && rows.length === 0 ? (
        <div className="p-8 text-sm text-slate-500">Loading records...</div>
      ) : rows.length === 0 ? (
        <div className="p-8 text-sm text-slate-500">
          No records yet. Add one above to get started.
        </div>
      ) : renderRows ? (
        <CustomRows
          render={renderRows}
          rows={rows}
          pageItems={pageItems}
          edit={(id) => withRow(id, openForm)}
          remove={(id) => withRow(id, (row) => void remove(row))}
        />
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full min-w-[720px] text-left text-base">
            <thead className="bg-surface text-sm uppercase tracking-wide text-slate-500">
              <tr>
                {columns.map((column) => (
                  <th
                    key={column}
                    className="whitespace-nowrap px-5 py-3 font-medium"
                  >
                    {column === "id"
                      ? "ID"
                      : fields.find((field) => field.name === column)?.label ?? column}
                  </th>
                ))}
                <th className="px-5 py-3 font-medium">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {pageItems.map((row) => (
                <tr key={row.id} className="hover:bg-slate-50/70">
                  {columns.map((column) => {
                    const field = fields.find((item) => item.name === column);
                    const value = row[column];
                    const relatedChoice = field?.optionsLoader
                      ? fieldOptions[field.name]?.find(
                          (option) => String(option.value) === String(value),
                        )
                      : undefined;

                    return (
                      <td
                        key={column}
                        className="max-w-xs truncate whitespace-nowrap px-5 py-3 text-slate-700"
                      >
                      {field?.type === "datetime-local" && typeof value === "string" ? (
                        formatRecordDate(value)
                      ) : field?.type === "image" && typeof value === "string" ? (
                          <Image
                            src={getStorageUrl(value) ?? ""}
                            alt={`${title} image`}
                            width={40}
                            height={40}
                            unoptimized
                            className="size-10 rounded-md object-cover"
                          />
                        ) : field?.type === "color" &&
                          typeof value === "string" &&
                          /^#[\da-f]{6}$/i.test(value) ? (
                          <span className="inline-flex items-center gap-2">
                            <span
                              aria-hidden="true"
                              className="size-5 rounded-md border border-slate-200"
                              style={{ backgroundColor: value }}
                            />
                            {value}
                          </span>
                        ) : field?.optionsLoader &&
                          value !== null &&
                          value !== undefined &&
                          value !== "" ? (
                          relatedChoice?.label ??
                          (fieldOptions[field.name]
                            ? field.type === "select"
                              ? String(value)
                                  .replaceAll("_", " ")
                                  .replace(/\b\w/g, (letter) => letter.toUpperCase())
                              : "Unavailable"
                            : "Loading…")
                        ) : (
                          displayValue(value)
                        )}
                      </td>
                    );
                  })}
                  <td className="whitespace-nowrap px-5 py-3">
                    <button
                      type="button"
                      onClick={() => openForm(row)}
                      className="mr-3 font-medium text-emerald-700 hover:text-emerald-900"
                    >
                      Edit
                    </button>
                    <button
                      type="button"
                      onClick={() => void remove(row)}
                      className="font-medium text-red-600 hover:text-red-800"
                    >
                      Delete
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      <Pagination page={page} total={rows.length} label={title.toLowerCase()} onChange={setPage} />
    </section>
  );
}
