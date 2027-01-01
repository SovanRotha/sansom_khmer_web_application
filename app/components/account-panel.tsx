"use client";

import { useEffect, useMemo, useState, type ChangeEvent, type FormEvent, type ReactNode } from "react";
import {
  ApiError,
  authApi,
  currenciesApi,
  userProfilesApi,
  userSettingsApi,
  usersApi,
  type Currency,
  type User,
} from "@/lib/api";
import { parseTheme, setTheme, type Theme } from "@/lib/theme";
import { DateField } from "./date-field";
import { Icon, type IconName } from "./line-icons";
import { PasswordInput } from "./password-input";
import { useTheme } from "./theme-toggle";
import { UserAvatar } from "./user-avatar";
import { setLanguage, useLanguage, useT } from "@/lib/i18n";

type AccountPanelProps = {
  user: User;
  onUpdated: (user: User) => void;
  onClose: () => void;
  onGoToCurrencies: () => void;
};

const MAX_AVATAR_BYTES = 5 * 1024 * 1024;
const GENDERS = ["Female", "Male", "Other", "Prefer not to say"] as const;

const inputClass =
  "mt-1.5 w-full rounded-xl border border-slate-200 bg-surface px-3.5 py-2.5 text-base text-slate-900 placeholder:text-sm placeholder:text-slate-400 outline-none transition focus:border-orange-400 focus:ring-4 focus:ring-orange-100";
const labelClass = "block text-sm font-medium text-slate-700";

/** Fixed colours, so each theme shows its own look whatever theme is on now. */
const THEME_CHOICES: { value: Theme; label: string; page: string; card: string; accent: string; line: string }[] = [
  { value: "sweet", label: "Sweet", page: "#fff0f7", card: "#ffffff", accent: "#e8418f", line: "#fbd0e5" },
  { value: "light", label: "Light", page: "#f8fafc", card: "#ffffff", accent: "#f97316", line: "#e2e8f0" },
  { value: "dark", label: "Dark", page: "#0d1017", card: "#161a26", accent: "#fb923c", line: "#2a3144" },
];

function getErrorMessage(error: unknown): string {
  if (error instanceof ApiError) {
    const validationMessages = Object.values(error.errors ?? {}).flat();
    return validationMessages.length
      ? validationMessages.join(" ")
      : error.message;
  }

  return "Unable to save your account details.";
}

/** One group of settings: a coloured icon, a title and what it is for. */
function SettingsCard({
  icon,
  tint,
  title,
  description,
  children,
}: {
  icon: IconName;
  tint: string;
  title: string;
  description: string;
  children: ReactNode;
}) {
  return (
    <section data-tint={tint} className="rounded-2xl border border-slate-200 bg-surface p-5 shadow-sm sm:p-6">
      <div className="mb-5 flex items-start gap-3">
        <span aria-hidden="true" className="icon-tile flex size-10 shrink-0 items-center justify-center rounded-xl border border-orange-100 bg-orange-50 text-orange-600">
          <Icon name={icon} className="size-5" />
        </span>
        <div className="min-w-0">
          <h3 className="font-semibold text-slate-950">{title}</h3>
          <p className="mt-0.5 text-sm leading-6 text-slate-500">{description}</p>
        </div>
      </div>
      {children}
    </section>
  );
}

export function AccountPanel({
  user,
  onUpdated,
  onClose,
  onGoToCurrencies,
}: AccountPanelProps) {
  const t = useT();
  const theme = useTheme();
  const language = useLanguage();
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [currencies, setCurrencies] = useState<Currency[]>([]);
  const [currenciesLoading, setCurrenciesLoading] = useState(true);
  const [currencyError, setCurrencyError] = useState<string | null>(null);
  // A picture chosen but not saved yet, shown in place of the current one.
  const [avatarPreview, setAvatarPreview] = useState<string | null>(null);
  const now = new Date();
  const todayDate = new Date(
    now.getTime() - now.getTimezoneOffset() * 60_000,
  )
    .toISOString()
    .slice(0, 10);
  const memberSince = new Date(user.created_at).toLocaleDateString(language === "km" ? "km-KH" : "en-US", { month: "long", year: "numeric" });
  const savedGender = user.profile?.gender ?? "";
  const timeZones = useMemo(() => (typeof Intl.supportedValuesOf === "function" ? Intl.supportedValuesOf("timeZone") : []), []);

  useEffect(() => {
    currenciesApi
      .list()
      .then(setCurrencies)
      .catch((caughtError: unknown) =>
        setCurrencyError(getErrorMessage(caughtError)),
      )
      .finally(() => setCurrenciesLoading(false));
  }, []);

  // Lets the browser free a preview once it is replaced or the window closes.
  useEffect(() => {
    if (!avatarPreview) return;
    return () => URL.revokeObjectURL(avatarPreview);
  }, [avatarPreview]);

  useEffect(() => {
    const closeOnEscape = (event: KeyboardEvent) => {
      if (event.key === "Escape" && !saving) onClose();
    };
    document.addEventListener("keydown", closeOnEscape);
    return () => document.removeEventListener("keydown", closeOnEscape);
  }, [saving, onClose]);

  function chooseAvatar(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    setError(null);
    if (!file) {
      setAvatarPreview(null);
      return;
    }
    if (file.size > MAX_AVATAR_BYTES) {
      event.target.value = "";
      setAvatarPreview(null);
      setError("That picture is bigger than 5 MB. Please choose a smaller one.");
      return;
    }
    setAvatarPreview(URL.createObjectURL(file));
  }

  async function saveAccount(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setMessage(null);
    setError(null);
    const formElement = event.currentTarget;
    const form = new FormData(formElement);

    const name = String(form.get("name") ?? "");
    const email = String(form.get("email") ?? "");
    const password = String(form.get("password") ?? "");
    if (password !== String(form.get("password_confirmation") ?? "")) {
      setError("The two new passwords don’t match.");
      return;
    }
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

    setSaving(true);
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
      setAvatarPreview(null);
    } catch (caughtError) {
      setError(getErrorMessage(caughtError));
    } finally {
      setSaving(false);
    }
  }

  async function removeAvatar() {
    if (!user.profile || !window.confirm(t("Remove your profile image?"))) {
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
    <div className="fixed inset-0 z-40 flex items-end justify-center sm:items-center sm:p-4">
      <button
        type="button"
        aria-label={t("Close account settings")}
        disabled={saving}
        onClick={onClose}
        className="absolute inset-0 cursor-default bg-slate-950/50 backdrop-blur-sm disabled:cursor-not-allowed"
      />
      <form
        key={`${user.id}-${user.updated_at}-${user.profile?.updated_at ?? ""}-${user.settings?.updated_at ?? ""}`}
        role="dialog"
        aria-modal="true"
        aria-labelledby="account-dialog-title"
        onSubmit={(event) => void saveAccount(event)}
        className="relative z-10 flex max-h-[94dvh] w-full max-w-3xl flex-col overflow-hidden rounded-t-3xl bg-slate-50 shadow-2xl sm:max-h-[92vh] sm:rounded-3xl"
      >
        {/* "relative" keeps the hidden radio and file inputs inside this scrolling part: placed against
            the whole window, a tap on one scrolled the window itself and pushed the Save bar up. */}
        <div className="relative min-h-0 flex-1 space-y-4 overflow-y-auto p-4 sm:p-6">
          {/* Who is signed in, with the photo that can be changed right here. */}
          <header data-tint="pink" className="tint-card relative overflow-hidden rounded-2xl border border-orange-100 bg-gradient-to-br from-orange-50 via-surface to-surface p-5 sm:p-6">
            <button
              type="button"
              disabled={saving}
              onClick={onClose}
              aria-label={t("Close")}
              className="absolute right-3 top-3 flex size-10 items-center justify-center rounded-full text-slate-500 transition hover:bg-slate-100 hover:text-slate-900 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-orange-400 disabled:opacity-50"
            >
              <svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" className="size-5"><path d="m6.5 6.5 11 11M17.5 6.5l-11 11" /></svg>
            </button>
            <p className="text-xs font-semibold uppercase tracking-[0.2em] text-orange-700">{t("Account settings")}</p>
            <div className="mt-4 flex flex-col gap-4 sm:flex-row sm:items-center sm:gap-5">
              <div className="relative w-fit shrink-0">
                {avatarPreview ? (
                  // A local preview of the chosen file; next/image has nothing to optimise here.
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={avatarPreview} alt={t("Your new profile image")} className="size-20 rounded-full object-cover ring-4 ring-surface sm:size-24" />
                ) : (
                  <UserAvatar
                    user={user}
                    size={96}
                    alt={t("Your profile")}
                    className="size-20 rounded-full ring-4 ring-surface sm:size-24"
                    fallbackClassName="bg-orange-100 text-3xl font-semibold text-orange-700"
                  />
                )}
                <label
                  title={t("Change photo")}
                  className="absolute -bottom-1 -right-1 flex size-9 cursor-pointer items-center justify-center rounded-full bg-orange-500 text-white shadow-md ring-4 ring-surface transition hover:bg-orange-600 has-[:focus-visible]:ring-orange-200"
                >
                  <Icon name="edit" className="size-4" />
                  <span className="sr-only">{t("Change photo")}</span>
                  <input name="avatar" type="file" accept="image/png,image/jpeg,image/webp" onChange={chooseAvatar} className="sr-only" />
                </label>
              </div>
              <div className="min-w-0 pr-8">
                <h2 id="account-dialog-title" className="truncate text-xl font-semibold tracking-tight text-slate-950 sm:text-2xl">
                  {user.name}
                </h2>
                <p className="mt-0.5 truncate text-sm text-slate-600">{user.email}</p>
                <p className="mt-1 text-xs text-slate-500">{t("Member since {date}", { date: memberSince })}</p>
                <div className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-1 text-xs">
                  {avatarPreview ? (
                    <span className="font-medium text-orange-700">{t("New photo chosen. Press Save to keep it.")}</span>
                  ) : (
                    <span className="text-slate-500">{t("PNG, JPG, or WebP; maximum 5 MB.")}</span>
                  )}
                  {user.profile?.avatar && !avatarPreview && (
                    <button
                      type="button"
                      disabled={saving}
                      onClick={() => void removeAvatar()}
                      className="font-semibold text-red-600 hover:text-red-800 disabled:opacity-50"
                    >
                      {t("Remove image")}
                    </button>
                  )}
                </div>
              </div>
            </div>
          </header>

          <SettingsCard icon="edit" tint="peach" title={t("Personal details")} description={t("Update the information associated with your account.")}>
            <div className="grid gap-4 sm:grid-cols-2">
              <label className={labelClass}>
                {t("Full name")}
                <input name="name" required autoComplete="name" defaultValue={user.name} placeholder={t("e.g. Alex Morgan")} className={inputClass} />
              </label>
              <label className={labelClass}>
                {t("Email address")}
                <input name="email" type="email" required autoComplete="email" defaultValue={user.email} placeholder={t("e.g. alex@example.com")} className={inputClass} />
              </label>
              <label className={labelClass}>
                {t("Phone number")}
                <input
                  name="phone_number"
                  type="tel"
                  autoComplete="tel"
                  defaultValue={user.profile?.phone_number ?? ""}
                  placeholder={t("e.g. {example}", { example: "+855 12 345 678" })}
                  className={inputClass}
                />
              </label>
              <label className={labelClass}>
                {t("Date of birth")}
                <DateField
                  name="date_of_birth"
                  max={todayDate}
                  defaultValue={user.profile?.date_of_birth?.slice(0, 10) ?? ""}
                  className="mt-1.5"
                  inputClassName={inputClass.replace("mt-1.5 ", "")}
                />
              </label>
              <label className={`${labelClass} sm:col-span-2`}>
                {t("Gender")}
                <select name="gender" defaultValue={savedGender} className={inputClass}>
                  <option value="">{t("Not set")}</option>
                  {GENDERS.map((gender) => (
                    <option key={gender} value={gender}>{t(gender)}</option>
                  ))}
                  {/* Anything typed before this was a list stays as it was. */}
                  {savedGender && !(GENDERS as readonly string[]).includes(savedGender) && <option value={savedGender}>{savedGender}</option>}
                </select>
              </label>
            </div>
          </SettingsCard>

          <SettingsCard icon="lock" tint="lilac" title={t("Password")} description={t("Signed up with Google or Telegram? Set a password here to sign in with your email too.")}>
            <div className="grid gap-4 sm:grid-cols-2">
              <div className={labelClass}>
                <label htmlFor="account-new-password">{t("New password")}</label>
                <PasswordInput
                  id="account-new-password"
                  name="password"
                  minLength={8}
                  autoComplete="new-password"
                  placeholder={t("At least 8 characters")}
                  wrapperClassName="mt-1.5"
                  className={inputClass.replace("mt-1.5 ", "")}
                />
              </div>
              <div className={labelClass}>
                <label htmlFor="account-confirm-password">{t("Confirm new password")}</label>
                <PasswordInput
                  id="account-confirm-password"
                  name="password_confirmation"
                  minLength={8}
                  autoComplete="new-password"
                  placeholder={t("Type it again")}
                  wrapperClassName="mt-1.5"
                  className={inputClass.replace("mt-1.5 ", "")}
                />
              </div>
            </div>
            <p className="mt-3 text-xs text-slate-500">{t("Leave both blank to keep your current password.")}</p>
          </SettingsCard>

          <SettingsCard icon="sparkles" tint="sky" title={t("Preferences")} description={t("How Sansom looks, and the language and money it uses.")}>
            <fieldset>
              <legend className={labelClass}>{t("Theme")}</legend>
              {/* Switches straight away, like the language; saving keeps it for the next sign-in. */}
              <div className="mt-1.5 grid grid-cols-3 gap-2 sm:gap-3">
                {THEME_CHOICES.map((choice) => (
                  <label
                    key={choice.value}
                    className="group relative cursor-pointer rounded-2xl border-2 border-slate-200 bg-surface p-2 transition hover:border-slate-300 has-[:checked]:border-orange-500 has-[:focus-visible]:ring-4 has-[:focus-visible]:ring-orange-100"
                  >
                    <input
                      type="radio"
                      name="theme"
                      value={choice.value}
                      checked={theme === choice.value}
                      onChange={(event) => setTheme(parseTheme(event.target.value))}
                      className="sr-only"
                    />
                    <span aria-hidden="true" className="block overflow-hidden rounded-xl border p-2" style={{ background: choice.page, borderColor: choice.line }}>
                      <span className="block h-2 w-1/2 rounded-full" style={{ background: choice.accent }} />
                      <span className="mt-1.5 block rounded-md p-1.5" style={{ background: choice.card, border: `1px solid ${choice.line}` }}>
                        <span className="block h-1.5 w-3/4 rounded-full" style={{ background: choice.line }} />
                        <span className="mt-1 block h-1.5 w-1/2 rounded-full" style={{ background: choice.line }} />
                      </span>
                    </span>
                    <span className="mt-2 flex items-center justify-center gap-1.5 text-sm font-medium text-slate-700">
                      <span className="hidden text-orange-600 group-has-[:checked]:inline">
                        <Icon name="check" className="size-4" />
                      </span>
                      {t(choice.label)}
                    </span>
                  </label>
                ))}
              </div>
            </fieldset>

            <div className="mt-5 grid gap-4 sm:grid-cols-2">
              <fieldset>
                <legend className={labelClass}>{t("Language")}</legend>
                <div className="mt-1.5 grid grid-cols-2 gap-1 rounded-xl border border-slate-200 bg-slate-100 p-1">
                  {([["en", "English"], ["km", "ខ្មែរ"]] as const).map(([value, label]) => (
                    <label
                      key={value}
                      lang={value}
                      className="relative cursor-pointer rounded-lg px-3 py-2 text-center text-sm font-medium text-slate-600 transition has-[:checked]:bg-surface has-[:checked]:text-slate-950 has-[:checked]:shadow-sm has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-orange-300"
                    >
                      <input
                        type="radio"
                        name="language"
                        value={value}
                        checked={language === value}
                        onChange={() => setLanguage(value)}
                        className="sr-only"
                      />
                      {label}
                    </label>
                  ))}
                </div>
              </fieldset>

              <div>
                <label htmlFor="default-currency" className={labelClass}>
                  {t("Default currency")}
                </label>
                <select
                  // Remounts once the options exist, so the saved currency is selected
                  // instead of the first one in the list.
                  key={currenciesLoading ? "loading" : "ready"}
                  id="default-currency"
                  name="default_currency_id"
                  required={currencies.length > 0}
                  defaultValue={user.settings?.default_currency_id ?? ""}
                  className={inputClass}
                >
                  <option value="" disabled>
                    {currenciesLoading
                      ? t("Loading currencies…")
                      : currencies.length
                        ? t("Choose a currency (e.g. USD)")
                        : t("No currencies available")}
                  </option>
                  {currencies.map((currency) => (
                    <option key={currency.id} value={currency.id}>
                      {currency.code} — {currency.name}
                    </option>
                  ))}
                </select>
                {!currenciesLoading && currencies.length === 0 && !currencyError && (
                  <span className="mt-2 block rounded-xl border border-amber-200 bg-amber-50 p-3 text-sm text-amber-900">
                    {t("Add a currency before saving your preferences.")}{" "}
                    <button
                      type="button"
                      onClick={onGoToCurrencies}
                      className="font-semibold text-amber-950 underline decoration-amber-400 underline-offset-2 hover:text-amber-700"
                    >
                      {t("Go to currencies")}
                    </button>
                  </span>
                )}
              </div>

              <label className={`${labelClass} sm:col-span-2`}>
                {t("Time zone")}
                <input
                  name="timezone"
                  required
                  maxLength={50}
                  list="account-time-zones"
                  defaultValue={user.settings?.timezone ?? "Asia/Phnom_Penh"}
                  placeholder={t("e.g. Asia/Phnom_Penh")}
                  className={inputClass}
                />
                <datalist id="account-time-zones">
                  {timeZones.map((zone) => (
                    <option key={zone} value={zone} />
                  ))}
                </datalist>
              </label>
            </div>

            {currencyError && (
              <p role="alert" className="mt-4 rounded-xl bg-amber-50 p-3 text-sm text-amber-800">
                {t("Could not load currencies: {error}", { error: t(currencyError) })}
              </p>
            )}
          </SettingsCard>
        </div>

        {/* Always in reach, however far down the person has scrolled. */}
        <footer className="flex flex-col gap-3 border-t border-slate-200 bg-surface px-4 pt-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] sm:flex-row sm:items-center sm:justify-between sm:px-6">
          {/* Empty, it takes no room, so a phone keeps the buttons low. */}
          <div className="text-sm empty:hidden sm:empty:block" aria-live="polite">
            {error && <p role="alert" className="text-red-700">{t(error)}</p>}
            {!error && message && (
              <p role="status" className="flex items-center gap-1.5 text-emerald-700">
                <Icon name="check" className="size-4 shrink-0" />
                {t(message)}
              </p>
            )}
          </div>
          <div className="flex shrink-0 gap-2">
            <button
              type="button"
              disabled={saving}
              onClick={onClose}
              className="flex-1 rounded-xl border border-slate-200 bg-surface px-4 py-2.5 text-sm font-semibold text-slate-700 transition hover:bg-slate-50 disabled:opacity-50 sm:flex-none"
            >
              {t("Cancel")}
            </button>
            <button
              type="submit"
              disabled={saving}
              className="flex-1 rounded-xl bg-orange-500 px-5 py-2.5 text-sm font-semibold text-white transition hover:bg-orange-600 disabled:cursor-not-allowed disabled:opacity-60 sm:flex-none"
            >
              {saving ? t("Saving account...") : t("Save changes")}
            </button>
          </div>
        </footer>
      </form>
    </div>
  );
}
