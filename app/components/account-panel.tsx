"use client";

import Image from "next/image";
import { useEffect, useState, type FormEvent } from "react";
import {
  ApiError,
  authApi,
  currenciesApi,
  getStorageUrl,
  userProfilesApi,
  userSettingsApi,
  usersApi,
  type Currency,
  type User,
} from "@/lib/api";

type AccountPanelProps = {
  user: User;
  onUpdated: (user: User) => void;
  onClose: () => void;
  onGoToCurrencies: () => void;
};

function getErrorMessage(error: unknown): string {
  if (error instanceof ApiError) {
    const validationMessages = Object.values(error.errors ?? {}).flat();
    return validationMessages.length
      ? validationMessages.join(" ")
      : error.message;
  }

  return "Unable to save your account details.";
}

export function AccountPanel({
  user,
  onUpdated,
  onClose,
  onGoToCurrencies,
}: AccountPanelProps) {
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [currencies, setCurrencies] = useState<Currency[]>([]);
  const [currenciesLoading, setCurrenciesLoading] = useState(true);
  const [currencyError, setCurrencyError] = useState<string | null>(null);
  const now = new Date();
  const todayDate = new Date(
    now.getTime() - now.getTimezoneOffset() * 60_000,
  )
    .toISOString()
    .slice(0, 10);

  useEffect(() => {
    currenciesApi
      .list()
      .then(setCurrencies)
      .catch((caughtError: unknown) =>
        setCurrencyError(getErrorMessage(caughtError)),
      )
      .finally(() => setCurrenciesLoading(false));
  }, []);

  async function saveAccount(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setSaving(true);
    setMessage(null);
    setError(null);
    const formElement = event.currentTarget;
    const form = new FormData(formElement);

    const name = String(form.get("name") ?? "");
    const email = String(form.get("email") ?? "");
    const password = String(form.get("password") ?? "");
    const avatarFile = form.get("avatar");
    const defaultCurrencyId = String(
      form.get("default_currency_id") ?? "",
    );
    const profileInput = {
      phone_number: String(form.get("phone_number") ?? "") || null,
      date_of_birth: String(form.get("date_of_birth") ?? "") || null,
      gender: String(form.get("gender") ?? "") || null,
    };
    const settingsInput = {
      language: String(form.get("language") ?? ""),
      default_currency_id: Number(defaultCurrencyId),
      theme: String(form.get("theme") ?? ""),
      timezone: String(form.get("timezone") ?? ""),
    };

    try {
      await usersApi.update(user.id, {
        name,
        email,
        ...(password ? { password } : {}),
      });

      const profile = user.profile
        ? await userProfilesApi.update(user.profile.id, profileInput)
        : await userProfilesApi.create({
          user_id: user.id,
          ...profileInput,
        });
      if (avatarFile instanceof File && avatarFile.size > 0) {
        await userProfilesApi.uploadAvatar(profile.id, avatarFile);
      }

      if (defaultCurrencyId) {
        if (user.settings) {
          await userSettingsApi.update(user.settings.id, settingsInput);
        } else {
          await userSettingsApi.create({
            user_id: user.id,
            ...settingsInput,
          });
        }
      }

      onUpdated(await authApi.me());
      setMessage(
        defaultCurrencyId
          ? "Your account has been updated."
          : "Your personal details were updated. Add a currency to save preferences.",
      );
      formElement.reset();
    } catch (caughtError) {
      setError(getErrorMessage(caughtError));
    } finally {
      setSaving(false);
    }
  }

  async function removeAvatar() {
    if (!user.profile || !window.confirm("Remove your profile image?")) {
      return;
    }

    setSaving(true);
    setMessage(null);
    setError(null);
    try {
      await userProfilesApi.removeAvatar(user.profile.id);
      onUpdated(await authApi.me());
      setMessage("Your profile image was removed.");
    } catch (caughtError) {
      setError(getErrorMessage(caughtError));
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="fixed inset-0 z-30 flex items-center justify-center p-4">
      <button
        type="button"
        aria-label="Close account settings"
        disabled={saving}
        onClick={onClose}
        className="absolute inset-0 cursor-default bg-slate-950/45 disabled:cursor-not-allowed"
      />
      <section
        role="dialog"
        aria-modal="true"
        aria-labelledby="account-dialog-title"
        className="relative z-10 max-h-[92vh] w-full max-w-4xl space-y-5 overflow-y-auto rounded-2xl bg-slate-50 p-4 shadow-2xl sm:p-6"
      >
        <header className="flex items-start justify-between gap-4 rounded-2xl bg-gradient-to-br from-slate-950 via-slate-900 to-emerald-950 p-5 text-white sm:p-6">
          <div>
            <p className="text-xs font-semibold uppercase tracking-[0.2em] text-emerald-300">
              Personal account
            </p>
            <h2
              id="account-dialog-title"
              className="mt-2 text-xl font-semibold tracking-tight sm:text-2xl"
            >
              Account settings
            </h2>
            <p className="mt-1 text-sm text-slate-300">
              Update your personal details and preferences.
            </p>
          </div>
          <button
            type="button"
            disabled={saving}
            onClick={onClose}
            className="shrink-0 rounded-lg border border-white/20 px-3 py-2 text-sm font-medium text-white hover:bg-white/10 disabled:opacity-50"
          >
            Close
          </button>
        </header>

        <form
          key={`${user.id}-${user.updated_at}-${user.profile?.updated_at ?? ""}-${user.settings?.updated_at ?? ""}`}
          onSubmit={(event) => void saveAccount(event)}
          className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:p-7"
        >
        <div className="mb-6">
          <h3 className="font-semibold text-slate-950">Personal details</h3>
          <p className="mt-1 text-sm text-slate-500">
            Update the information associated with your account.
          </p>
        </div>

        <div className="grid gap-5 sm:grid-cols-2">
          <label className="text-base font-medium text-slate-700">
            Full name
            <input
              name="name"
              required
              defaultValue={user.name}
              placeholder="e.g. Alex Morgan"
              className="mt-1.5 w-full rounded-lg border border-slate-200 px-3 py-2.5 text-base placeholder:text-sm placeholder:text-slate-400 outline-none focus:border-emerald-500 focus:ring-2 focus:ring-emerald-100"
            />
          </label>
          <label className="text-base font-medium text-slate-700">
            Email address
            <input
              name="email"
              type="email"
              required
              defaultValue={user.email}
              placeholder="e.g. alex@example.com"
              className="mt-1.5 w-full rounded-lg border border-slate-200 px-3 py-2.5 text-base placeholder:text-sm placeholder:text-slate-400 outline-none focus:border-emerald-500 focus:ring-2 focus:ring-emerald-100"
            />
          </label>
          <label className="text-base font-medium text-slate-700">
            Phone number
            <input
              name="phone_number"
              type="tel"
              defaultValue={user.profile?.phone_number ?? ""}
              placeholder="e.g. +1 555 123 4567"
              className="mt-1.5 w-full rounded-lg border border-slate-200 px-3 py-2.5 text-base placeholder:text-sm placeholder:text-slate-400 outline-none focus:border-emerald-500 focus:ring-2 focus:ring-emerald-100"
            />
          </label>
          <label className="text-base font-medium text-slate-700">
            Date of birth
            <input
              name="date_of_birth"
              type="date"
              max={todayDate}
              defaultValue={user.profile?.date_of_birth?.slice(0, 10) ?? ""}
              className="mt-1.5 w-full rounded-lg border border-slate-200 px-3 py-2.5 text-base placeholder:text-sm placeholder:text-slate-400 outline-none focus:border-emerald-500 focus:ring-2 focus:ring-emerald-100"
            />
            <span className="mt-1 block text-xs font-normal text-slate-500">
              Example: 1990-05-21
            </span>
          </label>
          <label className="text-base font-medium text-slate-700">
            Gender
            <input
              name="gender"
              defaultValue={user.profile?.gender ?? ""}
              placeholder="e.g. Prefer not to say"
              className="mt-1.5 w-full rounded-lg border border-slate-200 px-3 py-2.5 text-base placeholder:text-sm placeholder:text-slate-400 outline-none focus:border-emerald-500 focus:ring-2 focus:ring-emerald-100"
            />
          </label>
          <div className="text-base font-medium text-slate-700">
            Profile image
            <div className="mt-1.5 flex flex-wrap items-center gap-4">
              {getStorageUrl(user.profile?.avatar) ? (
                <Image
                  src={getStorageUrl(user.profile?.avatar) ?? ""}
                  alt="Your profile"
                  width={64}
                  height={64}
                  unoptimized
                  className="size-16 rounded-full border border-slate-200 object-cover"
                />
              ) : (
                <span className="flex size-16 items-center justify-center rounded-full bg-slate-100 text-xl text-slate-500">
                  {user.name.slice(0, 1).toUpperCase()}
                </span>
              )}
              <div className="min-w-0 flex-1">
                <input
                  name="avatar"
                  type="file"
                  accept="image/png,image/jpeg,image/webp"
                  className="block w-full text-sm text-slate-600 file:mr-3 file:rounded-lg file:border-0 file:bg-emerald-50 file:px-3 file:py-2 file:font-medium file:text-emerald-800 hover:file:bg-emerald-100"
                />
                <p className="mt-1 text-xs font-normal text-slate-500">
                  PNG, JPG, or WebP; maximum 5 MB.
                </p>
                {user.profile?.avatar && (
                  <button
                    type="button"
                    disabled={saving}
                    onClick={() => void removeAvatar()}
                    className="mt-2 text-xs font-semibold text-red-600 hover:text-red-800 disabled:opacity-50"
                  >
                    Remove image
                  </button>
                )}
              </div>
            </div>
          </div>
          <label className="text-base font-medium text-slate-700 sm:col-span-2">
            New password
            <input
              name="password"
              type="password"
              minLength={8}
              autoComplete="new-password"
              placeholder="Leave blank to keep your current password"
              className="mt-1.5 w-full rounded-lg border border-slate-200 px-3 py-2.5 text-base placeholder:text-sm placeholder:text-slate-400 outline-none focus:border-emerald-500 focus:ring-2 focus:ring-emerald-100"
            />
          </label>
        </div>

        <div className="mb-6 mt-9 border-t border-slate-100 pt-7">
          <h3 className="font-semibold text-slate-950">Preferences</h3>
          <p className="mt-1 text-sm text-slate-500">
            Set the defaults used throughout your finance workspace.
          </p>
        </div>
        <div className="grid gap-5 sm:grid-cols-2">
          <label className="text-base font-medium text-slate-700">
            Language
            <input
              name="language"
              required
              maxLength={10}
              defaultValue={user.settings?.language ?? "en"}
              placeholder="e.g. en"
              className="mt-1.5 w-full rounded-lg border border-slate-200 px-3 py-2.5 text-base placeholder:text-sm placeholder:text-slate-400 outline-none focus:border-emerald-500 focus:ring-2 focus:ring-emerald-100"
            />
          </label>
          <div className="text-base font-medium text-slate-700">
            <label htmlFor="default-currency" className="block">
              Default currency
            </label>
            <select
              id="default-currency"
              name="default_currency_id"
              required={currencies.length > 0}
              defaultValue={user.settings?.default_currency_id ?? ""}
              className="mt-1.5 w-full rounded-lg border border-slate-200 bg-white px-3 py-2.5 text-base placeholder:text-sm placeholder:text-slate-400 outline-none focus:border-emerald-500 focus:ring-2 focus:ring-emerald-100"
            >
              <option value="" disabled>
                {currenciesLoading
                  ? "Loading currencies…"
                  : currencies.length
                    ? "Choose a currency (e.g. USD)"
                    : "No currencies available"}
              </option>
              {currencies.map((currency) => (
                <option key={currency.id} value={currency.id}>
                  {currency.code} — {currency.name}
                </option>
              ))}
            </select>
            {!currenciesLoading && currencies.length === 0 && !currencyError && (
              <span className="mt-2 block rounded-lg border border-amber-200 bg-amber-50 p-3 text-sm font-normal text-amber-900">
                Add a currency before saving your preferences.{" "}
                <button
                  type="button"
                  onClick={onGoToCurrencies}
                  className="font-semibold text-amber-950 underline decoration-amber-400 underline-offset-2 hover:text-amber-700"
                >
                  Go to currencies
                </button>
              </span>
            )}
          </div>
          <label className="text-base font-medium text-slate-700">
            Theme
            <input
              name="theme"
              required
              maxLength={20}
              defaultValue={user.settings?.theme ?? "light"}
              placeholder="e.g. light"
              className="mt-1.5 w-full rounded-lg border border-slate-200 px-3 py-2.5 text-base placeholder:text-sm placeholder:text-slate-400 outline-none focus:border-emerald-500 focus:ring-2 focus:ring-emerald-100"
            />
          </label>
          <label className="text-base font-medium text-slate-700">
            Time zone
            <input
              name="timezone"
              required
              maxLength={50}
              defaultValue={user.settings?.timezone ?? "Asia/Phnom_Penh"}
              placeholder="e.g. Asia/Phnom_Penh"
              className="mt-1.5 w-full rounded-lg border border-slate-200 px-3 py-2.5 text-base placeholder:text-sm placeholder:text-slate-400 outline-none focus:border-emerald-500 focus:ring-2 focus:ring-emerald-100"
            />
          </label>
        </div>

        {currencyError && (
          <p role="alert" className="mt-5 rounded-xl bg-amber-50 p-4 text-sm text-amber-800">
            Could not load currencies: {currencyError}
          </p>
        )}
        {error && (
          <p role="alert" className="mt-5 rounded-xl bg-red-50 p-4 text-sm text-red-700">
            {error}
          </p>
        )}
        {message && (
          <p role="status" className="mt-5 rounded-xl bg-emerald-50 p-4 text-sm text-emerald-800">
            {message}
          </p>
        )}
        <button
          type="submit"
          disabled={saving}
          className="mt-6 rounded-xl bg-slate-950 px-5 py-3 text-sm font-semibold text-white transition hover:bg-emerald-800 disabled:cursor-not-allowed disabled:opacity-60"
        >
          {saving ? "Saving account..." : "Save account"}
        </button>
        </form>
      </section>
    </div>
  );
}
