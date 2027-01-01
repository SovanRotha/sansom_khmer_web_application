"use client";

import { useState, type FormEvent } from "react";
import { ApiError, authApi, type User } from "@/lib/api";
import { useT } from "@/lib/i18n";
import { PasswordInput } from "./password-input";

const inputClass =
  "mt-1.5 w-full rounded-xl border border-slate-200 px-4 py-3 text-base placeholder:text-sm placeholder:text-slate-400 outline-none transition focus:border-emerald-500 focus:ring-2 focus:ring-emerald-100";
const submitClass =
  "w-full rounded-xl bg-orange-500 px-4 py-3 text-sm font-semibold text-white transition hover:bg-orange-600 disabled:cursor-not-allowed disabled:opacity-60";
const linkClass = "rounded-lg font-semibold text-orange-700 hover:text-orange-800 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-orange-400";

function errorMessage(error: unknown): string {
  return error instanceof ApiError ? error.message : "Can’t reach Sansom right now. Please try again.";
}

/** "Forgot password": asks for the email and sends a reset link. */
export function ForgotPasswordForm({ onBack, onShy }: { onBack: () => void; onShy: (shy: boolean) => void }) {
  const t = useT();
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [sentTo, setSentTo] = useState<string | null>(null);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError(null);
    setSubmitting(true);
    const email = String(new FormData(event.currentTarget).get("email"));

    try {
      await authApi.forgotPassword(email);
      setSentTo(email);
    } catch (caughtError) {
      setError(errorMessage(caughtError));
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="auth-swap [--swap-from:1.25rem]">
      <h2 className="text-2xl font-semibold leading-9 tracking-tight text-slate-950 sm:text-3xl">{t("Forgot your password?")}</h2>

      {sentTo ? (
        <div className="mt-6" role="status">
          <div className="rounded-2xl bg-emerald-50 p-4 text-sm leading-6 text-emerald-800 [overflow-wrap:anywhere]">
            <p className="font-semibold">{t("Check your email")}</p>
            <p className="mt-1">{t("If an account uses {email}, we sent it a link to choose a new password. The link works for 60 minutes.", { email: sentTo })}</p>
            <p className="mt-2">{t("Connected Telegram? The link is in your Sansom bot chat too.")}</p>
          </div>
          <p className="mt-4 text-sm text-slate-500">
            {t("Nothing arrived? Check your spam folder, or")}{" "}
            <button type="button" className={linkClass} onClick={() => setSentTo(null)}>
              {t("send it again")}
            </button>
          </p>
          <button type="button" onClick={onBack} className={`mt-6 ${submitClass}`}>
            {t("Back to sign in")}
          </button>
        </div>
      ) : (
        <>
          <p className="mt-2 text-sm leading-6 text-slate-500">{t("Type the email you signed up with. We’ll send you a link to choose a new password.")}</p>
          <form className="mt-6" onSubmit={handleSubmit} onFocus={() => onShy(false)}>
            <label className="block pb-4 text-base font-medium text-slate-700">
              {t("Email")}
              <input name="email" type="email" autoComplete="email" required autoFocus placeholder={t("e.g. alex@example.com")} className={inputClass} />
            </label>
            {error && (
              <p role="alert" className="mb-4 rounded-xl bg-red-50 px-4 py-3 text-sm text-red-700">
                {t(error)}
              </p>
            )}
            <button type="submit" disabled={submitting} className={submitClass}>
              {submitting ? t("Please wait...") : t("Send reset link")}
            </button>
          </form>
          <p className="mt-5 text-center text-sm text-slate-500">
            {t("Remembered it?")}{" "}
            <button type="button" className={linkClass} onClick={onBack}>
              {t("Back to sign in")}
            </button>
          </p>
        </>
      )}
    </div>
  );
}

/** Opened from the reset link: choose a new password, then you are signed in. */
export function ResetPasswordForm({
  token,
  email,
  onAuthenticated,
  onForgot,
  onShy,
}: {
  token: string;
  email: string;
  onAuthenticated: (user: User) => void;
  /** Asks for a fresh link when this one has expired. */
  onForgot: () => void;
  onShy: (shy: boolean) => void;
}) {
  const t = useT();
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError(null);
    setSubmitting(true);
    const form = new FormData(event.currentTarget);

    try {
      const result = await authApi.resetPassword({
        token,
        email,
        password: String(form.get("password")),
        password_confirmation: String(form.get("password_confirmation")),
      });
      onAuthenticated(result.user);
    } catch (caughtError) {
      setError(errorMessage(caughtError));
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="auth-swap">
      <h2 className="text-2xl font-semibold leading-9 tracking-tight text-slate-950 sm:text-3xl">{t("Choose a new password")}</h2>
      <p className="mt-2 text-sm leading-6 text-slate-500 [overflow-wrap:anywhere]">{t("For {email}. You’ll be signed in, and signed out everywhere else.", { email })}</p>

      <form
        className="mt-6"
        onSubmit={handleSubmit}
        onFocus={(event) => onShy(event.target instanceof HTMLInputElement && event.target.type === "password")}
        onBlur={() => onShy(false)}
      >
        {/* Lets password managers save the new password against the right account. */}
        <input type="email" name="username" autoComplete="username" value={email} readOnly hidden />
        <div className="block pb-4 text-base font-medium text-slate-700">
          <label htmlFor="reset-password">{t("New password")}</label>
          <PasswordInput
            id="reset-password"
            name="password"
            autoComplete="new-password"
            required
            minLength={8}
            autoFocus
            placeholder={t("At least 8 characters")}
            wrapperClassName="mt-1.5"
            className={inputClass.replace("mt-1.5 ", "")}
          />
        </div>
        <div className="block pb-4 text-base font-medium text-slate-700">
          <label htmlFor="reset-password-confirm">{t("Confirm password")}</label>
          <PasswordInput
            id="reset-password-confirm"
            name="password_confirmation"
            autoComplete="new-password"
            required
            minLength={8}
            placeholder={t("Re-enter your password")}
            wrapperClassName="mt-1.5"
            className={inputClass.replace("mt-1.5 ", "")}
          />
        </div>
        {error && (
          <div role="alert" className="mb-4 rounded-xl bg-red-50 px-4 py-3 text-sm text-red-700">
            <p>{t(error)}</p>
            {error.includes("expired") && (
              <button type="button" className={`mt-1 ${linkClass}`} onClick={onForgot}>
                {t("Send me a new link")}
              </button>
            )}
          </div>
        )}
        <button type="submit" disabled={submitting} className={submitClass}>
          {submitting ? t("Please wait...") : t("Save new password")}
        </button>
      </form>
    </div>
  );
}
