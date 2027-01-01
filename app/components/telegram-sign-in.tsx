"use client";

import { useEffect, useRef, useState, type FormEvent } from "react";
import { ApiError, authApi, type TelegramLoginStart, type User } from "@/lib/api";
import { useT } from "@/lib/i18n";
import { PasswordInput } from "./password-input";

const CHECK_EVERY_MS = 2000;
/** How long the server keeps a confirmed Telegram waiting for its email, as TelegramLogin::FINISH_SECONDS. */
const FINISH_SECONDS = 600;
const inputClass =
  "mt-1.5 w-full rounded-xl border border-slate-200 px-4 py-3 text-base placeholder:text-sm placeholder:text-slate-400 outline-none transition focus:border-emerald-500 focus:ring-2 focus:ring-emerald-100";
const submitClass =
  "w-full rounded-xl bg-orange-500 px-4 py-3 text-sm font-semibold text-white transition hover:bg-orange-600 disabled:cursor-not-allowed disabled:opacity-60";
const linkClass = "rounded-lg font-semibold text-orange-700 hover:text-orange-800 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-orange-400";

const PENDING_KEY = "sansom_telegram_sign_in";

/** A Telegram sign-in still waiting for its answer, and whether the card opened Telegram in a tab of its own. */
export type TelegramPending = { login: TelegramLoginStart; remember: boolean; openedTab: boolean };

/**
 * Kept for this tab only. A phone browser often reloads the page while the person is away in
 * Telegram; this lets the page pick the sign-in up again instead of starting over.
 */
export function rememberPendingTelegram(pending: TelegramPending): void {
  try {
    const keepUntil = Date.now() + (pending.login.expires_in + FINISH_SECONDS) * 1000;
    window.sessionStorage.setItem(PENDING_KEY, JSON.stringify({ login: pending.login, remember: pending.remember, keepUntil }));
  } catch {
    // Storage turned off: the sign-in still works while the page stays open.
  }
}

export function forgetPendingTelegram(): void {
  savedWhenLoaded = null;
  try {
    window.sessionStorage.removeItem(PENDING_KEY);
  } catch {
    // Nothing was kept.
  }
}

/** What was saved when the page loaded; a sign-in started since then is already on screen. */
let savedWhenLoaded: string | null | undefined;

/** The saved text as it was when the page loaded, so it can feed useSyncExternalStore; read it with pendingTelegramFrom. */
export function pendingTelegramText(): string | null {
  if (savedWhenLoaded === undefined) {
    try {
      savedWhenLoaded = window.sessionStorage.getItem(PENDING_KEY);
    } catch {
      savedWhenLoaded = null;
    }
  }
  return savedWhenLoaded;
}

export function pendingTelegramFrom(text: string | null): TelegramPending | null {
  if (!text) return null;
  try {
    const saved = JSON.parse(text) as { login?: TelegramLoginStart; remember?: boolean; keepUntil?: number };
    if (!saved.login?.key || !saved.login.secret || typeof saved.keepUntil !== "number" || saved.keepUntil < Date.now()) return null;
    // After a reload the tab that showed Telegram, if any, belongs to nobody any more.
    return { login: saved.login, remember: saved.remember !== false, openedTab: false };
  } catch {
    return null;
  }
}

/** Phones and tablets open Telegram from a tap on the card, not in an extra browser tab. */
export function opensTelegramInTab(): boolean {
  return !window.matchMedia("(pointer: coarse)").matches;
}

function errorMessage(error: unknown): string {
  return error instanceof ApiError ? error.message : "Can’t reach Sansom right now. Please try again.";
}

function TelegramLogo({ className = "size-5" }: { className?: string }) {
  return (
    <svg aria-hidden="true" viewBox="0 0 24 24" className={className}>
      <circle cx="12" cy="12" r="12" fill="#ffffff" />
      <path fill="#229ED9" d="M5.4 11.6c3.7-1.6 6.1-2.7 7.4-3.2 3.5-1.5 4.2-1.7 4.7-1.7.1 0 .4 0 .5.2.1.1.2.3.2.4v.6c-.2 2.1-1 7.2-1.5 9.5-.2 1-.6 1.3-1 1.3-.9.1-1.5-.6-2.4-1.1l-1.9-1.3c-.8-.6-.3-.9.2-1.4.1-.1 2.3-2.2 2.4-2.4 0 0 0-.1-.1-.2h-.2c-.1 0-1.9 1.2-5.3 3.5-.5.3-1 .5-1.4.5-.5 0-1.3-.3-1.9-.5-.8-.3-1.4-.4-1.3-.8 0-.2.3-.5.9-.7Z" />
    </svg>
  );
}

/** Telegram's own blue button. It opens the bot straight away, then the card waits for the answer. */
export function TelegramSignInButton({ onClick, disabled = false }: { onClick: () => void; disabled?: boolean }) {
  const t = useT();

  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      className="flex h-11 w-full items-center justify-center gap-2.5 rounded-full bg-[#229ED9] px-4 text-sm font-semibold text-white shadow-sm transition hover:bg-[#1c8cc2] focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-sky-200 disabled:cursor-not-allowed disabled:opacity-60"
    >
      <TelegramLogo />
      {t("Sign in with Telegram")}
    </button>
  );
}

/**
 * Waits while the person answers in the Telegram bot, showing the code to compare. Signs in when
 * they tap Yes; a Telegram with no account yet goes on to a short form for a name and email.
 */
export function TelegramSignIn({
  login,
  remember,
  openedTab,
  onAuthenticated,
  onBack,
  onRetry,
}: {
  login: TelegramLoginStart;
  remember: boolean;
  /** Telegram was opened in a tab of its own; otherwise the person opens it from the card. */
  openedTab: boolean;
  onAuthenticated: (user: User) => void;
  onBack: () => void;
  onRetry: () => void;
}) {
  const t = useT();
  const [state, setState] = useState<{ step: "waiting" } | { step: "denied" | "expired" } | { step: "finish"; name: string }>({ step: "waiting" });
  // Kept in a ref, so a new function from the parent does not restart the waiting.
  const signedIn = useRef(onAuthenticated);
  useEffect(() => {
    signedIn.current = onAuthenticated;
  });

  useEffect(() => {
    if (state.step !== "waiting") return;
    let stopped = false;
    let checking = false;
    let timer = 0;
    const later = (ms: number) => {
      window.clearTimeout(timer);
      timer = window.setTimeout(check, ms);
    };
    const check = () => {
      if (checking) return;
      checking = true;
      authApi
        .telegramCheck({ key: login.key, secret: login.secret, remember })
        .then((result) => {
          if (stopped) return;
          if (result.status === "pending") later(CHECK_EVERY_MS);
          else if (result.status === "signed_in") signedIn.current(result.user);
          else if (result.status === "needs_account") setState({ step: "finish", name: result.name });
          else {
            forgetPendingTelegram();
            setState({ step: result.status });
          }
        })
        .catch(() => {
          // A dropped connection: keep waiting, a little slower.
          if (!stopped) later(CHECK_EVERY_MS * 2);
        })
        .finally(() => {
          checking = false;
        });
    };
    // Back from Telegram: ask at once instead of waiting for the next turn.
    const comeBack = () => {
      if (document.visibilityState === "visible" && !stopped) {
        window.clearTimeout(timer);
        check();
      }
    };
    check();
    document.addEventListener("visibilitychange", comeBack);
    window.addEventListener("pageshow", comeBack);
    return () => {
      stopped = true;
      window.clearTimeout(timer);
      document.removeEventListener("visibilitychange", comeBack);
      window.removeEventListener("pageshow", comeBack);
    };
  }, [state.step, login, remember]);

  if (state.step === "finish") {
    return <TelegramFinishForm login={login} remember={remember} suggestedName={state.name} onAuthenticated={onAuthenticated} onBack={onBack} />;
  }

  if (state.step !== "waiting") {
    return (
      <div className="auth-swap" role="status">
        <h2 className="text-2xl font-semibold leading-9 tracking-tight text-slate-950 sm:text-3xl">
          {state.step === "denied" ? t("Sign-in cancelled") : t("That took too long")}
        </h2>
        <p className="mt-2 text-sm leading-6 text-slate-500">
          {state.step === "denied" ? t("You tapped No in Telegram, so nobody was signed in.") : t("The Telegram sign-in expired. Start again when you’re ready.")}
        </p>
        <button type="button" onClick={onRetry} className={`mt-6 ${submitClass}`}>
          {t("Try again")}
        </button>
        <p className="mt-5 text-center text-sm">
          <button type="button" className={linkClass} onClick={onBack}>
            {t("Back to sign in")}
          </button>
        </p>
      </div>
    );
  }

  return (
    <div className="auth-swap">
      <h2 className="text-2xl font-semibold leading-9 tracking-tight text-slate-950 sm:text-3xl">{t("Confirm in Telegram")}</h2>
      <p className="mt-2 text-sm leading-6 text-slate-500">
        {openedTab
          ? t("Telegram opened the Sansom bot. Tap Start, then tap Yes if the code there matches this one.")
          : t("Tap Open Telegram below, then tap Start in the Sansom bot. Tap Yes if the code there matches this one.")}
      </p>

      <div className="mt-6 rounded-2xl border border-sky-200 bg-sky-50 p-5 text-center">
        <p className="text-xs font-semibold uppercase tracking-[0.2em] text-sky-800">{t("Your code")}</p>
        <p className="mt-2 font-mono text-4xl font-semibold tracking-[0.35em] text-slate-950" aria-label={login.code.split("").join(" ")}>
          {login.code}
        </p>
        <p className="mt-3 flex items-center justify-center gap-2 text-sm text-sky-800" role="status">
          <span aria-hidden="true" className="size-2 animate-pulse rounded-full bg-sky-500 motion-reduce:animate-none" />
          {t("Waiting for you in Telegram…")}
        </p>
      </div>

      {/* On a phone a plain tap hands the link to the Telegram app and this page stays where it is. */}
      <a
        href={login.url}
        target={openedTab ? "_blank" : undefined}
        rel="noopener noreferrer"
        className="mt-5 flex h-11 w-full items-center justify-center gap-2.5 rounded-full bg-[#229ED9] px-4 text-sm font-semibold text-white shadow-sm transition hover:bg-[#1c8cc2] focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-sky-200"
      >
        <TelegramLogo />
        {openedTab ? t("Open Telegram again") : t("Open Telegram")}
      </a>
      <p className="mt-5 text-center text-sm text-slate-500">
        {t("Not you, or changed your mind?")}{" "}
        <button type="button" className={linkClass} onClick={onBack}>
          {t("Cancel")}
        </button>
      </p>
    </div>
  );
}

/** A Telegram with no Sansom account yet: a new email makes one; an email already in use asks for its password once. */
function TelegramFinishForm({
  login,
  remember,
  suggestedName,
  onAuthenticated,
  onBack,
}: {
  login: TelegramLoginStart;
  remember: boolean;
  suggestedName: string;
  onAuthenticated: (user: User) => void;
  onBack: () => void;
}) {
  const t = useT();
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [needsPassword, setNeedsPassword] = useState(false);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError(null);
    setSubmitting(true);
    const form = new FormData(event.currentTarget);

    try {
      const result = await authApi.telegramFinish({
        key: login.key,
        secret: login.secret,
        name: String(form.get("name")),
        email: String(form.get("email")),
        password: needsPassword ? String(form.get("password")) : undefined,
        remember,
      });
      if (result.status === "needs_password") setNeedsPassword(true);
      else onAuthenticated(result.user);
    } catch (caughtError) {
      setError(errorMessage(caughtError));
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="auth-swap">
      <h2 className="text-2xl font-semibold leading-9 tracking-tight text-slate-950 sm:text-3xl">{t("Almost done")}</h2>
      <p className="mt-2 text-sm leading-6 text-slate-500">
        {t("Your Telegram is confirmed. Add your email once, and the Sansom bot will be connected to your account.")}
      </p>
      <form className="mt-6" onSubmit={handleSubmit}>
        <label className="block pb-4 text-base font-medium text-slate-700">
          {t("Name")}
          <input name="name" autoComplete="name" required maxLength={255} defaultValue={suggestedName} className={inputClass} />
        </label>
        <label className="block pb-4 text-base font-medium text-slate-700">
          {t("Email")}
          <input
            name="email"
            type="email"
            autoComplete="email"
            required
            autoFocus
            readOnly={needsPassword}
            placeholder={t("e.g. alex@example.com")}
            className={`${inputClass} read-only:bg-slate-50`}
          />
        </label>
        {needsPassword && (
          <div className="auth-swap block pb-4 text-base font-medium text-slate-700">
            <p className="mb-3 rounded-xl bg-amber-50 px-4 py-3 text-sm font-normal leading-6 text-amber-800">
              {t("This email already has a Sansom account. Type its password once to link your Telegram to it.")}
            </p>
            <label htmlFor="telegram-link-password">{t("Password")}</label>
            <PasswordInput
              id="telegram-link-password"
              name="password"
              autoComplete="current-password"
              required
              autoFocus
              wrapperClassName="mt-1.5"
              className={inputClass.replace("mt-1.5 ", "")}
            />
          </div>
        )}
        {error && (
          <p role="alert" className="mb-4 rounded-xl bg-red-50 px-4 py-3 text-sm text-red-700">
            {t(error)}
          </p>
        )}
        <button type="submit" disabled={submitting} className={submitClass}>
          {submitting ? t("Please wait...") : needsPassword ? t("Link and sign in") : t("Create my account")}
        </button>
      </form>
      <p className="mt-5 text-center text-sm">
        <button type="button" className={linkClass} onClick={onBack}>
          {t("Back to sign in")}
        </button>
      </p>
    </div>
  );
}
