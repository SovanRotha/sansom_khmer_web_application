"use client";

import Image from "next/image";
import { useCallback, useEffect, useState, type FormEvent } from "react";
import { ApiError, getStorageUrl } from "@/lib/api";

export type ResourceField = {
  name: string;
  label: string;
  type?: "text" | "number" | "date" | "datetime-local" | "boolean" | "textarea" | "image" | "color" | "select";
  required?: boolean;
  hideOnCreate?: boolean;
  hideInForm?: boolean;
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
};

function displayValue(value: unknown): string {
  if (value === null || value === undefined || value === "") {
    return "—";
  }

  if (typeof value === "object") {
    return JSON.stringify(value);
  }

  return String(value);
}

function formatTransactionDateTime(value: string): string {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return value;
  return new Intl.DateTimeFormat("en-GB", {
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
  }).format(date);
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

function localDateTimeValue(value: string): string {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "";
  const localDate = new Date(date.getTime() - date.getTimezoneOffset() * 60_000);
  return localDate.toISOString().slice(0, 16);
}

function fieldValue(value: unknown, type: ResourceField["type"]): string | number {
  if (value === null || value === undefined) {
    return "";
  }

  if (type === "date" && typeof value === "string") {
    return value.slice(0, 10);
  }
  if (type === "datetime-local" && typeof value === "string") {
    return localDateTimeValue(value);
  }

  if (typeof value === "string" || typeof value === "number") {
    return value;
  }

  return "";
}

function initialFieldValue(field: ResourceField): string | number | boolean {
  return field.defaultValue ?? (field.type === "boolean" ? false : field.type === "color" ? "#6366f1" : "");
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
}: ResourceTableProps) {
  const [rows, setRows] = useState<ResourceRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [editing, setEditing] = useState<ResourceRow | null>(null);
  const [dialogOpen, setDialogOpen] = useState(false);
  const [fieldOptions, setFieldOptions] = useState<
    Record<string, ResourceChoice[]>
  >({});
  const [optionsLoading, setOptionsLoading] = useState(false);

  const loadRows = useCallback(async (): Promise<ResourceRow[]> => {
    const records = await actions.list();
    return ownerScoped
      ? records.filter((row) => Number(row.user_id) === ownerId)
      : records;
  }, [actions, ownerId, ownerScoped]);

  async function refresh() {
    setLoading(true);
    setError(null);

    try {
      setRows(await loadRows());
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
        const nextRows = await loadRows();
        if (!cancelled) {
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
  }, [loadRows]);

  useEffect(() => {
    const selectableFields = fields.filter((field) => field.optionsLoader);
    if (selectableFields.length === 0) return;

    let cancelled = false;
    setOptionsLoading(true);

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
  }, [fields, ownerId]);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const formElement = event.currentTarget;
    const formData = new FormData(formElement);
    const input: Record<string, unknown> = {};

    for (const field of fields) {
      if (field.hideInForm) continue;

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
        input[field.name] = new Date(String(value)).toISOString();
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
      await refresh();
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
    if (!window.confirm(`Delete this ${title.toLowerCase()} record?`)) {
      return;
    }

    setError(null);
    try {
      await actions.remove(row.id);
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

  const columns = ["id", ...fields.map((field) => field.name)];
  const recordLabel = title === "Transactions" ? "transaction" : title.toLowerCase();

  return (
    <section className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
      <header className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 px-5 py-4">
        <div>
          <h2 className="font-semibold text-slate-950">{title}</h2>
          <p className="mt-0.5 text-xs text-slate-500">
            {rows.length} record{rows.length === 1 ? "" : "s"}
          </p>
        </div>
        <div className="flex gap-2">
          <button
            type="button"
            onClick={() => {
              setEditing(null);
              setError(null);
              setDialogOpen(true);
            }}
            className="rounded-lg bg-emerald-700 px-3 py-2 text-sm font-semibold text-white transition hover:bg-emerald-800"
          >
            {title === "Transactions" ? "Add transaction" : "Add record"}
          </button>
          <button
            type="button"
            onClick={() => void refresh()}
            disabled={loading}
            className="rounded-lg border border-slate-200 px-3 py-2 text-sm font-semibold text-slate-700 transition hover:bg-slate-50 disabled:opacity-50"
          >
            Refresh
          </button>
        </div>
      </header>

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
            className="absolute inset-0 cursor-default bg-slate-950/45"
          />
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="resource-dialog-title"
            className="relative z-10 max-h-[90vh] w-full max-w-4xl overflow-y-auto rounded-2xl bg-white shadow-2xl"
          >
            <form onSubmit={(event) => void submit(event)} className="p-5 sm:p-7">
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
                      (Boolean(editing) || !field.hideOnCreate),
                  )
                  .map((field) => (
                  <label
                    key={field.name}
                    className={`block text-base font-medium text-slate-700 ${
                      field.type === "textarea" ? "sm:col-span-2 xl:col-span-3" : ""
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
                          className="block w-full text-sm text-slate-600 file:mr-3 file:rounded-lg file:border-0 file:bg-emerald-50 file:px-3 file:py-2 file:font-medium file:text-emerald-800 hover:file:bg-emerald-100"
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
                        className="mt-1.5 w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-base outline-none placeholder:text-slate-400 focus:border-emerald-500 focus:ring-2 focus:ring-emerald-100 disabled:bg-slate-50"
                      >
                        <option value="">
                          {optionsLoading
                            ? "Loading options…"
                            : (fieldOptions[field.name] ?? []).length === 0
                              ? "No records available"
                              : `Choose ${field.label.toLowerCase()}`}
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
                            {option.label}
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
                        className="mt-1.5 w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-base outline-none placeholder:text-sm placeholder:text-slate-400 focus:border-emerald-500 focus:ring-2 focus:ring-emerald-100"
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
                          className={`mt-1.5 w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-base outline-none placeholder:text-sm placeholder:text-slate-400 focus:border-emerald-500 focus:ring-2 focus:ring-emerald-100 ${field.type === "color" ? "h-12 cursor-pointer p-1.5" : ""}`}
                        />
                        {field.type === "color" && (
                          <span className="mt-1 block text-sm font-normal text-slate-500">
                            Pick a color using the swatch.
                          </span>
                        )}
                        {field.type === "date" && field.placeholder && (
                          <span className="mt-1 block text-sm font-normal text-slate-500">
                            Example: {field.placeholder}
                          </span>
                        )}
                      </>
                    )}
                  </label>
                ))}
              </div>
              <div className="mt-7 flex justify-end gap-3">
                <button
                  type="submit"
                  disabled={saving}
                  className="rounded-lg bg-slate-950 px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-emerald-800 disabled:cursor-not-allowed disabled:opacity-60"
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

      {loading ? (
        <div className="p-8 text-sm text-slate-500">Loading records...</div>
      ) : rows.length === 0 ? (
        <div className="p-8 text-sm text-slate-500">
          No records yet. Add one above to get started.
        </div>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full min-w-[720px] text-left text-base">
            <thead className="bg-white text-sm uppercase tracking-wide text-slate-500">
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
              {rows.map((row) => (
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
                        formatTransactionDateTime(value)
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
                      onClick={() => {
                        setEditing(row);
                        setError(null);
                        setDialogOpen(true);
                      }}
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
    </section>
  );
}
