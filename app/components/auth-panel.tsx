"use client";

import { useRef, useState, type FormEvent, type ReactNode } from "react";
import { ApiError, authApi, type User } from "@/lib/api";
import { useAppStatus } from "@/lib/app-status";
import { ForgotPasswordForm, ResetPasswordForm } from "./auth-recovery";
import { BrandMark } from "./brand-mark";
import { GoogleSignInButton, googleSignInAvailable } from "./google-sign-in";
import { PandaPeek } from "./panda";
import { PasswordInput } from "./password-input";
import {
  forgetPendingTelegram,
  opensTelegramInTab,
  rememberPendingTelegram,
  TelegramSignIn,
  TelegramSignInButton,
  type TelegramPending,
} from "./telegram-sign-in";
import { useT } from "@/lib/i18n";

export type AuthMode = "login" | "register";

type AuthPanelProps = {
  onAuthenticated: (user: User) => void;
  /** Which tab opens first. "Try free" opens registration. */
  initialMode?: AuthMode;
  /** From a reset link: opens on the new-password form. */
  reset?: { token: string; email: string } | null;
  /** A Telegram sign-in from before the page reloaded: opens on its waiting card. */
  resumeTelegram?: TelegramPending | null;
};

/**
 * Opens and closes its field smoothly. A closed field keeps what was typed but
 * is disabled, so it is neither required, submitted nor reachable by keyboard.
 */
function CollapsibleField({ open, children }: { open: boolean; children: ReactNode }) {
  return (
    <fieldset
      disabled={!open}
      inert={!open}
      className={`grid min-w-0 transition-[grid-template-rows,opacity] duration-300 ease-out motion-reduce:transition-none ${
        open ? "grid-rows-[1fr] opacity-100" : "grid-rows-[0fr] opacity-0"
      }`}
    >
      {/* The side padding leaves room for the focus ring inside the clipped area. */}
      <div className="-mx-1 min-h-0 overflow-hidden px-1">{children}</div>
    </fieldset>
  );
}

export function AuthPanel({ onAuthenticated, initialMode = "login", reset = null, resumeTelegram = null }: AuthPanelProps) {
  const t = useT();
  const [mode, setMode] = useState<AuthMode>(initialMode);
  // The sign-in and register form, or getting back into an account.
  const [view, setView] = useState<"form" | "forgot" | "reset" | "telegram">(reset ? "reset" : resumeTelegram ? "telegram" : "form");
  const formRef = useRef<HTMLFormElement>(null);
  const [telegram, setTelegram] = useState<TelegramPending | null>(resumeTelegram);
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  // The panda covers its eyes while a hidden password is being typed.
  const [shy, setShy] = useState(false);

  const { registration_enabled: canRegister } = useAppStatus();
  const registering = canRegister && mode === "register";
  // New text arrives from the side of the tab that was chosen.
  const swapClass = `auth-swap ${registering ? "[--swap-from:1.25rem]" : "[--swap-from:-1.25rem]"}`;

  function switchMode(nextMode: AuthMode) {
    setMode(nextMode);
    setError(null);
  }

  /** New accounts stay signed in; signing in follows the "Remember me" box. */
  function rememberChoice(): boolean {
    const rememberBox = formRef.current?.elements.namedItem("remember");
    return registering || !(rememberBox instanceof HTMLInputElement) || rememberBox.checked;
  }

  async function signInWithTelegram() {
    setError(null);
    setSubmitting(true);
    const remember = telegram?.remember ?? rememberChoice();
    // A computer opens Telegram in a new tab now, while the click still counts, so it is not blocked.
    // A phone does not: the extra tab is where the person would come back to, not this page.
    const tab = opensTelegramInTab() ? window.open("", "_blank") : null;
    if (tab) tab.opener = null;

    try {
      const login = await authApi.telegramStart();
      if (tab) tab.location.href = login.url;
      const pending = { login, remember, openedTab: tab !== null };
      rememberPendingTelegram(pending);
      setTelegram(pending);
      setView("telegram");
    } catch (caughtError) {
      tab?.close();
      setView("form");
      setError(caughtError instanceof ApiError ? caughtError.message : "Can’t reach Sansom right now. Please try again.");
    } finally {
      setSubmitting(false);
    }
  }

  async function signInWithGoogle(credential: string) {
    setError(null);
    setSubmitting(true);
    const remember = rememberChoice();

    try {
      const result = await authApi.google({ credential, remember });
      onAuthenticated(result.user);
    } catch (caughtError) {
      setError(caughtError instanceof ApiError ? caughtError.message : "Can’t reach Sansom right now. Please try again.");
    } finally {
      setSubmitting(false);
    }
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError(null);
    setSubmitting(true);

    const form = new FormData(event.currentTarget);
    const email = String(form.get("email"));
    const password = String(form.get("password"));

    try {
      const result =
        !registering
          ? await authApi.login({ email, password, remember: form.get("remember") === "on" })
          : await authApi.register({
              name: String(form.get("name")),
              email,
              password,
              password_confirmation: String(form.get("password_confirmation")),
            });

      onAuthenticated(result.user);
    } catch (caughtError) {
      setError(
        caughtError instanceof ApiError
          ? caughtError.message
          : "Can’t reach Sansom right now. Please try again.",
      );
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <section className="relative mx-auto mt-12 w-full max-w-md rounded-3xl border border-slate-200 bg-surface p-8 shadow-xl shadow-slate-200/50">
      <PandaPeek shy={shy} className="absolute -top-[82px] right-8 w-32" />
      {/* Large screens show the logo beside the card already. */}
      <div className="mb-5 flex items-center gap-3 lg:hidden">
        <BrandMark className="size-11" />
        <p className="text-xs font-semibold uppercase tracking-[0.24em] text-orange-700">
          {t("Sansom Finance")}
        </p>
      </div>
      {view === "forgot" && (
        <ForgotPasswordForm
          onShy={setShy}
          onBack={() => {
            setView("form");
            switchMode("login");
          }}
        />
      )}
      {view === "reset" && reset && (
        <ResetPasswordForm token={reset.token} email={reset.email} onAuthenticated={onAuthenticated} onShy={setShy} onForgot={() => setView("forgot")} />
      )}
      {view === "telegram" && telegram && (
        <TelegramSignIn
          key={telegram.login.key}
          login={telegram.login}
          remember={telegram.remember}
          openedTab={telegram.openedTab}
          onAuthenticated={(user) => {
            forgetPendingTelegram();
            onAuthenticated(user);
          }}
          onRetry={signInWithTelegram}
          onBack={() => {
            forgetPendingTelegram();
            setTelegram(null);
            setView("form");
          }}
        />
      )}
      {view === "form" && <>
      <div key={mode} className={swapClass}>
        <h2 className="text-2xl font-semibold leading-9 sm:text-3xl tracking-tight text-slate-950">
          {registering ? t("Create your account") : t("Welcome back")}
        </h2>
        <p className="mt-2 text-sm leading-6 text-slate-500">
          {registering
            ? t("Start saving in under a minute.")
            : t("Good to see you again.")}
        </p>
      </div>

      {canRegister && <div className="relative mt-6 grid grid-cols-2 rounded-xl bg-slate-100 p-1">
        <span
          aria-hidden="true"
          className={`absolute inset-y-1 left-1 w-[calc(50%-0.25rem)] rounded-lg bg-surface shadow-sm transition-transform duration-300 ease-out motion-reduce:transition-none ${
            registering ? "translate-x-full" : ""
          }`}
        />
        {(["login", "register"] as const).map((item) => (
          <button
            key={item}
            type="button"
            disabled={submitting}
            aria-pressed={mode === item}
            onClick={() => switchMode(item)}
            className={`relative rounded-lg px-3 py-2 text-sm font-medium capitalize transition-colors duration-300 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-orange-400 ${
              mode === item
                ? "text-slate-950"
                : "text-slate-500 hover:text-slate-700"
            }`}
          >
            {item === "login" ? t("Login") : t("Register")}
          </button>
        ))}
      </div>}

      <form
        ref={formRef}
        className="mt-6"
        onSubmit={handleSubmit}
        onFocus={(event) => setShy(event.target instanceof HTMLInputElement && event.target.type === "password")}
        onBlur={() => setShy(false)}
      >
        <CollapsibleField open={registering}>
          <label className="block pb-4 text-base font-medium text-slate-700">
            {t("Name")}
            <input
              name="name"
              autoComplete="name"
              required
              placeholder={t("e.g. Alex Morgan")}
              className="mt-1.5 w-full rounded-xl border border-slate-200 px-4 py-3 text-base placeholder:text-sm placeholder:text-slate-400 outline-none transition focus:border-emerald-500 focus:ring-2 focus:ring-emerald-100"
            />
          </label>
        </CollapsibleField>
        <label className="block pb-4 text-base font-medium text-slate-700">
          {t("Email")}
          <input
            name="email"
            type="email"
            autoComplete="email"
            required
            placeholder={t("e.g. alex@example.com")}
            className="mt-1.5 w-full rounded-xl border border-slate-200 px-4 py-3 text-base placeholder:text-sm placeholder:text-slate-400 outline-none transition focus:border-emerald-500 focus:ring-2 focus:ring-emerald-100"
          />
        </label>
        <div className="block pb-4 text-base font-medium text-slate-700">
          <label htmlFor="sign-in-password">{t("Password")}</label>
          <PasswordInput
            id="sign-in-password"
            name="password"
            autoComplete={registering ? "new-password" : "current-password"}
            required
            minLength={8}
            placeholder={t("At least 8 characters")}
            wrapperClassName="mt-1.5"
            className="w-full rounded-xl border border-slate-200 px-4 py-3 text-base placeholder:text-sm placeholder:text-slate-400 outline-none transition focus:border-emerald-500 focus:ring-2 focus:ring-emerald-100"
          />
        </div>
        <CollapsibleField open={!registering}>
          <div className="flex items-center justify-between gap-3 pb-5">
            <label className="flex cursor-pointer items-center gap-2.5 text-sm font-medium text-slate-700">
              <input name="remember" type="checkbox" defaultChecked className="size-4 rounded accent-orange-500" />
              {t("Remember me")}
            </label>
            <button
              type="button"
              onClick={() => {
                setError(null);
                setView("forgot");
              }}
              className="rounded-lg text-sm font-semibold text-orange-700 hover:text-orange-800 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-orange-400"
            >
              {t("Forgot password?")}
            </button>
          </div>
        </CollapsibleField>
        <CollapsibleField open={registering}>
          <div className="block pb-4 text-base font-medium text-slate-700">
            <label htmlFor="sign-in-password-confirm">{t("Confirm password")}</label>
            <PasswordInput
              id="sign-in-password-confirm"
              name="password_confirmation"
              autoComplete="new-password"
              required
              minLength={8}
              placeholder={t("Re-enter your password")}
              wrapperClassName="mt-1.5"
              className="w-full rounded-xl border border-slate-200 px-4 py-3 text-base placeholder:text-sm placeholder:text-slate-400 outline-none transition focus:border-emerald-500 focus:ring-2 focus:ring-emerald-100"
            />
          </div>
        </CollapsibleField>

        {error && (
          <p role="alert" className="mb-4 rounded-xl bg-red-50 px-4 py-3 text-sm text-red-700">
            {t(error)}
          </p>
        )}

        <button
          type="submit"
          disabled={submitting}
          className="w-full overflow-hidden rounded-xl bg-orange-500 px-4 py-3 text-sm font-semibold text-white transition hover:bg-orange-600 disabled:cursor-not-allowed disabled:opacity-60"
        >
          <span key={mode} className={`block ${swapClass}`}>
            {submitting ? t("Please wait...") : registering ? t("Register") : t("Sign in")}
          </span>
        </button>
      </form>
      <div className="mt-5">
        <div className="mb-4 flex items-center gap-3 text-xs font-medium uppercase tracking-wider text-slate-400">
          <span className="h-px flex-1 bg-slate-200" />
          {t("or")}
          <span className="h-px flex-1 bg-slate-200" />
        </div>
        <div className="space-y-3">
          {googleSignInAvailable && <GoogleSignInButton mode={registering ? "register" : "login"} onCredential={signInWithGoogle} disabled={submitting} />}
          <TelegramSignInButton onClick={signInWithTelegram} disabled={submitting} />
        </div>
      </div>
      </>}
    </section>
  );
}
