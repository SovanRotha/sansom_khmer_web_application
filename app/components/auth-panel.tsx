"use client";

import { useState, type FormEvent } from "react";
import { ApiError, authApi, type User } from "@/lib/api";

type AuthPanelProps = {
  onAuthenticated: (user: User) => void;
};

export function AuthPanel({ onAuthenticated }: AuthPanelProps) {
  const [mode, setMode] = useState<"login" | "register">("login");
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError(null);
    setSubmitting(true);

    const form = new FormData(event.currentTarget);
    const email = String(form.get("email"));
    const password = String(form.get("password"));

    try {
      const result =
        mode === "login"
          ? await authApi.login({ email, password })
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
          : "Unable to reach the API. Make sure the backend server is running.",
      );
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <section className="mx-auto w-full max-w-md rounded-3xl border border-slate-200 bg-white p-8 shadow-xl shadow-slate-200/50">
      <p className="mb-3 text-xs font-semibold uppercase tracking-[0.24em] text-emerald-600">
        Sansom Finance
      </p>
      <h1 className="text-3xl font-semibold tracking-tight text-slate-950">
        {mode === "login" ? "Welcome back" : "Create your account"}
      </h1>
      <p className="mt-2 text-sm leading-6 text-slate-500">
        Sign in to manage your accounts, transactions, budgets, and goals.
      </p>

      <div className="mt-6 grid grid-cols-2 rounded-xl bg-slate-100 p-1">
        {(["login", "register"] as const).map((item) => (
          <button
            key={item}
            type="button"
            onClick={() => setMode(item)}
            className={`rounded-lg px-3 py-2 text-sm font-medium capitalize transition ${
              mode === item
                ? "bg-white text-slate-950 shadow-sm"
                : "text-slate-500"
            }`}
          >
            {item}
          </button>
        ))}
      </div>

      <form className="mt-6 space-y-4" onSubmit={handleSubmit}>
        {mode === "register" && (
          <label className="block text-base font-medium text-slate-700">
            Name
            <input
              name="name"
              required
              placeholder="e.g. Alex Morgan"
              className="mt-1.5 w-full rounded-xl border border-slate-200 px-4 py-3 text-base placeholder:text-sm placeholder:text-slate-400 outline-none transition focus:border-emerald-500 focus:ring-2 focus:ring-emerald-100"
            />
          </label>
        )}
        <label className="block text-base font-medium text-slate-700">
          Email
          <input
            name="email"
            type="email"
            required
            placeholder="e.g. alex@example.com"
            className="mt-1.5 w-full rounded-xl border border-slate-200 px-4 py-3 text-base placeholder:text-sm placeholder:text-slate-400 outline-none transition focus:border-emerald-500 focus:ring-2 focus:ring-emerald-100"
          />
        </label>
        <label className="block text-base font-medium text-slate-700">
          Password
          <input
            name="password"
            type="password"
            required
            minLength={8}
            placeholder="At least 8 characters"
            className="mt-1.5 w-full rounded-xl border border-slate-200 px-4 py-3 text-base placeholder:text-sm placeholder:text-slate-400 outline-none transition focus:border-emerald-500 focus:ring-2 focus:ring-emerald-100"
          />
        </label>
        {mode === "register" && (
          <label className="block text-base font-medium text-slate-700">
            Confirm password
            <input
              name="password_confirmation"
              type="password"
              required
              minLength={8}
              placeholder="Re-enter your password"
              className="mt-1.5 w-full rounded-xl border border-slate-200 px-4 py-3 text-base placeholder:text-sm placeholder:text-slate-400 outline-none transition focus:border-emerald-500 focus:ring-2 focus:ring-emerald-100"
            />
          </label>
        )}

        {error && (
          <p role="alert" className="rounded-xl bg-red-50 px-4 py-3 text-sm text-red-700">
            {error}
          </p>
        )}

        <button
          type="submit"
          disabled={submitting}
          className="w-full rounded-xl bg-slate-950 px-4 py-3 text-sm font-semibold text-white transition hover:bg-emerald-700 disabled:cursor-not-allowed disabled:opacity-60"
        >
          {submitting ? "Please wait..." : mode === "login" ? "Sign in" : "Register"}
        </button>
      </form>
    </section>
  );
}
