"use client";

import { useState } from "react";
import { ApiError } from "@/lib/api";
import type { ResourceChoice } from "./resource-table";
import { useT } from "@/lib/i18n";

const NEW_CATEGORY = "new";
const controlClass =
  "block w-full min-w-0 rounded-lg border border-slate-200 bg-surface px-2.5 py-2 text-sm text-slate-900";

type ImportCategoryFieldProps = {
  choices: ResourceChoice[];
  value: number | null;
  /** Offered as the name of a new category, such as the AI's suggestion. */
  suggestedName: string;
  onChange: (categoryId: number | null) => void;
  onCreate: (name: string) => Promise<number>;
  /** True while a new category is being typed but not added yet. */
  onDraftChange: (drafting: boolean) => void;
};

export function ImportCategoryField({
  choices,
  value,
  suggestedName,
  onChange,
  onCreate,
  onDraftChange,
}: ImportCategoryFieldProps) {
  const t = useT();
  const [draft, setDraft] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  function updateDraft(nextDraft: string | null) {
    setDraft(nextDraft);
    setError(null);
    onDraftChange(nextDraft !== null);
  }

  async function addCategory() {
    const name = draft?.trim();
    if (!name || saving) return;
    const existing = choices.find(
      (choice) => String(choice.metadata?.name).toLowerCase() === name.toLowerCase(),
    );
    setSaving(true);
    setError(null);
    try {
      onChange(existing ? Number(existing.value) : await onCreate(name));
      updateDraft(null);
    } catch (caughtError) {
      setError(
        caughtError instanceof ApiError
          ? caughtError.message
          : "Could not add this category.",
      );
    } finally {
      setSaving(false);
    }
  }

  if (draft === null) {
    return (
      <label className="block text-xs font-semibold text-slate-600">
        {t("Category")}
        <select
          value={value ?? ""}
          onChange={(event) =>
            event.target.value === NEW_CATEGORY
              ? updateDraft(suggestedName)
              : onChange(event.target.value ? Number(event.target.value) : null)
          }
          className={`mt-1 ${controlClass}`}
        >
          <option value="">{t("No category")}</option>
          {choices.map((choice) => (
            <option key={choice.value} value={choice.value}>
              {String(choice.metadata?.name ?? choice.label)}
            </option>
          ))}
          <option value={NEW_CATEGORY}>{t("+ New category…")}</option>
        </select>
      </label>
    );
  }

  return (
    <div className="text-xs font-semibold text-slate-600">
      <label className="block">
        {t("New category")}
        <input
          autoFocus
          maxLength={100}
          value={draft}
          disabled={saving}
          placeholder={t("e.g. Food")}
          onChange={(event) => updateDraft(event.target.value)}
          onKeyDown={(event) => {
            if (event.key === "Enter") {
              event.preventDefault();
              void addCategory();
            } else if (event.key === "Escape") {
              updateDraft(null);
            }
          }}
          className={`mt-1 ${controlClass}`}
        />
      </label>
      <div className="mt-2 flex gap-2">
        <button
          type="button"
          onClick={() => void addCategory()}
          disabled={saving || !draft.trim()}
          className="rounded-lg bg-orange-500 px-3 py-1.5 text-xs font-semibold text-white hover:bg-orange-600 disabled:cursor-not-allowed disabled:opacity-50"
        >
          {saving ? t("Adding…") : t("Add")}
        </button>
        <button
          type="button"
          onClick={() => updateDraft(null)}
          disabled={saving}
          className="rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-50"
        >
          {t("Cancel")}
        </button>
      </div>
      {error && <p role="alert" className="mt-1.5 font-normal text-red-700">{t(error)}</p>}
    </div>
  );
}
