"use client";

import Image from "next/image";
import { Fragment, useCallback, useEffect, useRef, useState, type FormEvent, type ReactNode } from "react";
import { ApiError, getStorageUrl } from "@/lib/api";
import { useAppStatus } from "@/lib/app-status";
import { formatRecordDate, fromLocalInput, parseRecordDate, toLocalInput } from "@/lib/dates";
import { isPageCached, useCachedState } from "@/lib/page-cache";
import { DateField } from "./date-field";
import { DateTimeField } from "./date-time-field";
import { ImportDialog } from "./import-dialog";
import { Pagination, usePagination } from "./pagination";
import { Icon } from "./line-icons";
import { Skeleton } from "./motion";
import { PandaEmpty } from "./panda";
import { PandaLoader } from "./panda-loader";
import { useT, type Translate } from "@/lib/i18n";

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
  /** Loads the records again, after a change made outside the form. */
  refresh: () => void;
};

function CustomRows({ render, ...view }: RowsView & { render: (view: RowsView) => ReactNode }) {
  return render(view);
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

/** A value as a table cell shows it: numbers grouped and rounded, yes or no as a tick or a dash. */
/** On a phone card the first of these that a record has is its title. */
const MOBILE_TITLE_COLUMNS = ["description", "name", "title", "subject", "file_name", "code", "category_id", "type"];

/** Empty fields, and a plain "no", are left off the phone cards. */
function filled(value: unknown): boolean {
  return value !== null && value !== undefined && value !== "" && value !== false && value !== 0;
}

function cellValue(field: ResourceField | undefined, value: unknown, t: Translate): ReactNode {
  if (field?.type === "boolean" || typeof value === "boolean") {
    const yes = value === true || value === 1 || value === "1" || value === "true";
    return yes ? (
      <span className="inline-flex size-6 items-center justify-center rounded-full bg-emerald-50 text-emerald-600">
        <Icon name="check" />
        <span className="sr-only">{t("Yes")}</span>
      </span>
    ) : (
      <span className="text-slate-400">
        <span aria-hidden="true">—</span>
        <span className="sr-only">{t("No")}</span>
      </span>
    );
  }
  if (field?.type === "number" && value !== null && value !== "" && Number.isFinite(Number(value))) {
    const number = Number(value);
    // 12000.0000 shows as 12,000 and 35.5 as 35.50.
    const decimals = Number.isInteger(number) ? 0 : 2;
    return number.toLocaleString("en-US", { minimumFractionDigits: decimals, maximumFractionDigits: decimals });
  }
  return displayValue(value);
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

/** Money in is green with a plus, money out red with a minus, and a transfer blue, wherever a row has a type. */
function amountTone(row: ResourceRow): { sign: string; className: string } | null {
  const type = typeof row.type === "string" ? row.type.toLowerCase() : "";
  if (type.includes("income")) return { sign: "+", className: "font-semibold text-emerald-600" };
  if (type.includes("expense")) return { sign: "−", className: "font-semibold text-rose-600" };
  if (type.includes("transfer")) return { sign: "", className: "font-semibold text-sky-600" };
  return null;
}

/** An account's balance or lock, shown while choosing but not in the table. */
function optionText(option: ResourceChoice, t: Translate): string {
  const detail = option.metadata?.detail;
  return typeof detail === "string" ? `${t(option.label)} · ${detail}` : t(option.label);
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
  const t = useT();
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

  const [importOpen, setImportOpen] = useState(false);
  const { pageItems, page, setPage, showIndex } = usePagination(rows, `rows:${title}`);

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
          t("Record created, but its image could not be uploaded. {error}", {
            error: t(getErrorMessage(caughtError, "Try selecting the image again.")),
          }),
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
        ? t("Delete {name}? All of its transactions are deleted too.", { name: String(row.name) })
        : t("Delete this {record} record?", { record: t(title).toLowerCase() });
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
      !window.confirm(t("Remove this {field}?", { field: t(field.label).toLowerCase() }))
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
  const recordLabel = title === "Transactions" ? t("transaction") : title === "Accounts" ? t("account") : t(title).toLowerCase();
  function withRow(id: number, action: (row: ResourceRow) => void) {
    const row = rows.find((item) => item.id === id);
    if (row) action(row);
  }

  /** What a record shows for one field, in the table and in the phone cards alike. */
  function renderCell(column: string, row: ResourceRow): ReactNode {
    const field = fields.find((item) => item.name === column);
    const value = row[column];
    const relatedChoice = field?.optionsLoader
      ? fieldOptions[field.name]?.find(
          (option) => String(option.value) === String(value),
        )
      : undefined;

        return (
      <>
      {field?.type === "datetime-local" && typeof value === "string" ? (
        formatRecordDate(value)
      ) : field?.type === "image" && typeof value === "string" ? (
          <Image
            src={getStorageUrl(value) ?? ""}
            alt={t("{record} image", { record: t(title) })}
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
          (relatedChoice && t(relatedChoice.label)) ??
          (fieldOptions[field.name]
            ? field.type === "select"
              ? String(value)
                  .replaceAll("_", " ")
                  .replace(/\b\w/g, (letter) => letter.toUpperCase())
              : t("Unavailable")
            : t("Loading…"))
        ) : (
          cellValue(field, value, t)
        )}
      </>
    );
  }

  return (
    <section className={renderRows ? "scroll-mt-24" : "scroll-mt-24 overflow-hidden rounded-2xl border border-slate-200 bg-surface shadow-sm"}>
      <header className={`flex flex-wrap items-center justify-between gap-3 ${renderRows ? "pb-4" : "border-b border-slate-100 px-5 py-4"}`}>
        <div>
          <h2 className="font-semibold text-slate-950">{t(title)}</h2>
          <p className="mt-0.5 text-xs text-slate-500">
            {t(
              title === "Accounts"
                ? rows.length === 1 ? "{count} account" : "{count} accounts"
                : rows.length === 1 ? "{count} record" : "{count} records",
              { count: rows.length },
            )}
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          {title === "Transactions" && (
            <>
              {importEnabled && <button
                type="button"
                onClick={() => setImportOpen(true)}
                aria-label={t("Import a bank file")}
                title={t("Import a bank file")}
                className="inline-flex items-center gap-1.5 rounded-lg bg-orange-500 px-3 py-2 text-sm font-semibold text-white transition hover:bg-orange-600"
              >
                <Icon name="upload" />
                {t("Import")}
              </button>}
              <button
                type="button"
                onClick={exportTransactionsCsv}
                disabled={loading || rows.length === 0}
                aria-label={t("Export as CSV")}
                title={t("Export as CSV")}
                className="inline-flex items-center gap-1.5 rounded-lg border border-orange-200 bg-orange-50 px-3 py-2 text-sm font-semibold text-orange-800 transition hover:bg-orange-100 disabled:cursor-not-allowed disabled:opacity-50"
              >
                <Icon name="download" />
                {t("CSV")}
              </button>
            </>
          )}
          <button
            type="button"
            onClick={onAdd ?? (() => openForm(null))}
            aria-label={title === "Transactions" || title === "Accounts" ? t("Add {record}", { record: recordLabel }) : t("Add record")}
            className="inline-flex items-center gap-1.5 rounded-lg bg-orange-500 px-3 py-2 text-sm font-semibold text-white transition hover:bg-orange-600"
          >
            <Icon name="plus" />
            {t("Add")}
          </button>
          <button
            type="button"
            onClick={() => void refresh()}
            disabled={loading}
            aria-label={loading && rows.length > 0 ? t("Refreshing") : t("Refresh")}
            title={t("Refresh")}
            className="flex size-9 items-center justify-center rounded-lg border border-slate-200 text-slate-600 transition hover:bg-slate-50 disabled:opacity-50"
          >
            <Icon name="refresh" className={`size-4 ${loading && rows.length > 0 ? "animate-spin" : ""}`} />
          </button>
        </div>
      </header>

      {importOpen && title === "Transactions" && (
        <ImportDialog
          onClose={() => setImportOpen(false)}
          onRecorded={(count) => {
            setImportOpen(false);
            setPage(1);
            void refresh();
            window.alert(t(count === 1 ? "{count} transaction added to your account." : "{count} transactions added to your account.", { count }));
          }}
        />
      )}

      {error && !dialogOpen && (
        <div
          role="alert"
          className="mx-5 mt-5 rounded-xl bg-red-50 p-4 text-sm text-red-700"
        >
          {t(error)}
        </div>
      )}

      {dialogOpen && (
        <div className="fixed inset-0 z-40 flex items-center justify-center p-4">
          <button
            type="button"
            aria-label={t("Close dialog")}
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
            className="relative z-10 max-h-[calc(100dvh-2rem)] w-full min-w-0 max-w-4xl overflow-y-auto rounded-2xl bg-surface shadow-2xl"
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
                      ? t("Edit {record}", { record: recordLabel })
                      : t("New {record}", { record: recordLabel })}
                  </h3>
                  {title === "Transactions" && !editing && (
                    <p className="mt-1 text-sm text-slate-500">{t("Date and currency are filled in for you.")}</p>
                  )}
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
                  {t("Cancel")}
                </button>
              </div>
              {error && (
                <p role="alert" className="mb-5 rounded-xl bg-red-50 p-4 text-sm text-red-700">
                  {t(error)}
                </p>
              )}
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-3">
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
                    className={`block min-w-0 text-base font-medium text-slate-700 ${
                      field.type === "textarea"
                        ? "sm:col-span-2 xl:col-span-3"
                        : field.type === "datetime-local"
                          ? "sm:col-span-2"
                          : ""
                    }`}
                  >
                    {t(field.label)}
                    {field.type === "image" ? (
                      <div className="mt-2">
                        {editing &&
                          typeof editing[field.name] === "string" &&
                          getStorageUrl(editing[field.name] as string) && (
                            <Image
                              src={getStorageUrl(editing[field.name] as string) ?? ""}
                              alt={t("{field} preview", { field: t(field.label) })}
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
                          {t("PNG, JPG, or WebP; maximum 5 MB.")}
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
                              {t("Remove image")}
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
                            ? t("Loading options…")
                            : (fieldOptions[field.name] ?? []).length === 0
                              ? t("No records available")
                              : field.emptyLabel ? t(field.emptyLabel) : t("Choose {field}", { field: t(field.label).toLowerCase() })}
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
                              {t("Current value: {value}", { value: String(editing[field.name]) })}
                            </option>
                          )}
                        {(fieldOptions[field.name] ?? []).map((option) => (
                          <option key={option.value} value={option.value}>
                            {optionText(option, t)}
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
                          {t("Enabled")}
                        </span>
                      </span>
                    ) : field.type === "textarea" ? (
                      <textarea
                        key={`${editing?.id ?? "new"}-${field.name}`}
                        name={field.name}
                        required={field.required}
                        placeholder={field.placeholder && t(field.placeholder)}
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
                          placeholder={field.placeholder && t(field.placeholder)}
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
                            {t("Pick a color using the swatch.")}
                          </span>
                        )}
                      </>
                    )}
                    {field.hint && (
                      <span className="mt-1 block text-xs font-normal text-slate-500">{t(field.hint)}</span>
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
                    ? t("Saving...")
                    : editing
                      ? t("Save changes")
                      : title === "Transactions"
                        ? t("Create transaction")
                        : t("Create record")}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {loading && rows.length === 0 ? (
        <div className="space-y-4 p-5">
          <PandaLoader size="sm" messages={[t("Loading records…")]} />
          {[0, 1, 2, 3, 4].map((i) => (
            <div key={i} className="flex items-center gap-4">
              <Skeleton className="h-4 w-8" />
              <Skeleton className={`h-4 ${["w-1/4", "w-1/3", "w-1/5", "w-2/7", "w-1/4"][i]}`} />
              <Skeleton className="h-4 flex-1" />
              <Skeleton className="h-4 w-20" />
            </div>
          ))}
        </div>
      ) : rows.length === 0 ? (
        <PandaEmpty title={t("Nothing here yet")} />
      ) : renderRows ? (
        <CustomRows
          render={renderRows}
          rows={rows}
          pageItems={pageItems}
          edit={(id) => withRow(id, openForm)}
          remove={(id) => withRow(id, (row) => void remove(row))}
          refresh={() => void refresh()}
        />
      ) : (
        <>
        {/* Phones: one card a record, with the words first and the amount beside them. */}
        <ul className="divide-y divide-slate-100 sm:hidden">
          {pageItems.map((row) => {
            const titleColumn = MOBILE_TITLE_COLUMNS.find((column) => columns.includes(column) && filled(row[column]));
            const amountColumn = columns.includes("amount") && filled(row.amount) ? "amount" : undefined;
            // The amount carries its currency code, such as 4.50 USD, so the currency needs no line of its own.
            const currencyLabel = fieldOptions.currency_id?.find((option) => String(option.value) === String(row.currency_id))?.label;
            const currencyCode = amountColumn && currencyLabel ? currencyLabel.split(" — ")[0] : undefined;
            const tone = amountTone(row);
            const details = columns.filter((column) => column !== "id" && column !== titleColumn && column !== amountColumn
              && !(currencyCode && column === "currency_id") && filled(row[column]));
            return (
              <li key={row.id} className="px-4 py-3.5">
                <div className="flex items-start justify-between gap-3">
                  <p className="min-w-0 break-words text-base font-semibold text-slate-900">
                    {titleColumn ? renderCell(titleColumn, row) : `#${row.id}`}
                  </p>
                  {amountColumn && (
                    <p className={`shrink-0 text-base font-semibold tabular-nums ${tone?.className ?? "text-slate-900"}`}>
                      {tone?.sign}{renderCell(amountColumn, row)}
                      {currencyCode && <span className="ml-1 text-xs font-medium text-slate-500">{currencyCode}</span>}
                    </p>
                  )}
                </div>
                {details.length > 0 && (
                  <dl className="mt-2 grid grid-cols-[auto_minmax(0,1fr)] gap-x-3 gap-y-1 text-sm">
                    {details.map((column) => (
                      <Fragment key={column}>
                        <dt className="text-slate-500">{t(fields.find((field) => field.name === column)?.label ?? column)}</dt>
                        <dd className="min-w-0 truncate text-slate-700">{renderCell(column, row)}</dd>
                      </Fragment>
                    ))}
                  </dl>
                )}
                <div className="mt-2.5 flex gap-2">
                  <button type="button" onClick={() => openForm(row)} className="rounded-lg border border-slate-200 px-3 py-1.5 text-sm font-medium text-emerald-700 hover:bg-emerald-50">
                    {t("Edit")}
                  </button>
                  <button type="button" onClick={() => void remove(row)} className="rounded-lg border border-slate-200 px-3 py-1.5 text-sm font-medium text-red-600 hover:bg-red-50">
                    {t("Delete")}
                  </button>
                </div>
              </li>
            );
          })}
        </ul>
        <div className="relative hidden overflow-x-auto sm:block">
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
                      : t(fields.find((field) => field.name === column)?.label ?? column)}
                  </th>
                ))}
                <th className="px-5 py-3 font-medium">{t("Actions")}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {pageItems.map((row) => (
                <tr key={row.id} className="hover:bg-slate-50/70">
                  {columns.map((column) => {
                    const tone = column === "amount" ? amountTone(row) : null;
                    return (
                      <td
                        key={column}
                        className={`max-w-xs truncate whitespace-nowrap px-5 py-3 ${tone ? `tabular-nums ${tone.className}` : "text-slate-700"}`}
                      >
                        {tone?.sign}
                        {renderCell(column, row)}
                      </td>
                    );
                  })}
                  <td className="whitespace-nowrap px-5 py-3">
                    <button
                      type="button"
                      onClick={() => openForm(row)}
                      className="mr-3 font-medium text-emerald-700 hover:text-emerald-900"
                    >
                      {t("Edit")}
                    </button>
                    <button
                      type="button"
                      onClick={() => void remove(row)}
                      className="font-medium text-red-600 hover:text-red-800"
                    >
                      {t("Delete")}
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        </>
      )}
      <Pagination page={page} total={rows.length} label={title.toLowerCase()} onChange={setPage} />
    </section>
  );
}
