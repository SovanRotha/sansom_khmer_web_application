"use client";

import { useEffect, useState, type FormEvent } from "react";
import { ApiError, feedbackApi, type FeedbackStatus, type FeedbackType, type UserFeedback } from "@/lib/api";
import { useCachedState } from "@/lib/page-cache";

const TYPES: { value: FeedbackType; label: string; hint: string; icon: string }[] = [
  { value: "bug", label: "Bug", hint: "Something is broken or wrong", icon: "M8 8V6a4 4 0 0 1 8 0v2M6 10h12v5a6 6 0 0 1-12 0zM12 13v6M3 13h3m12 0h3M4 8l2.5 2M20 8l-2.5 2M4 20l2.5-2M20 20l-2.5-2" },
  { value: "suggestion", label: "Suggestion", hint: "An idea to make Sansom better", icon: "M9 18h6M10 21h4M12 3a6 6 0 0 0-3.5 10.9c.6.5 1 1.2 1 2V16h5v-.1c0-.8.4-1.5 1-2A6 6 0 0 0 12 3Z" },
  { value: "other", label: "Other", hint: "A question or anything else", icon: "M4 5h16v11H9l-5 4zM8 9h8M8 12h5" },
];

const STATUS: Record<FeedbackStatus, { label: string; className: string }> = {
  open: { label: "Sent", className: "bg-sky-50 text-sky-800 ring-sky-200" },
  reviewing: { label: "Being reviewed", className: "bg-amber-50 text-amber-800 ring-amber-200" },
  resolved: { label: "Resolved", className: "bg-emerald-50 text-emerald-800 ring-emerald-200" },
  closed: { label: "Closed", className: "bg-slate-100 text-slate-600 ring-slate-200" },
};

const fieldClass =
  "mt-1.5 w-full rounded-xl border border-slate-200 bg-surface px-4 py-3 text-base placeholder:text-sm placeholder:text-slate-400 outline-none transition focus:border-emerald-500 focus:ring-2 focus:ring-emerald-100";

function formatDate(value: string): string {
  return new Intl.DateTimeFormat(undefined, { dateStyle: "medium" }).format(new Date(value));
}

function errorMessage(caught: unknown, fallback: string): string {
  if (caught instanceof ApiError) {
    const messages = Object.values(caught.errors ?? {}).flat();
    return messages.length ? messages.join(" ") : caught.message;
  }
  return fallback;
}

export function FeedbackPage() {
  const [items, setItems] = useCachedState<UserFeedback[]>("feedback", []);
  const [loading, setLoading] = useState(true);
  const [type, setType] = useState<FeedbackType>("suggestion");
  const [sending, setSending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [sent, setSent] = useState(false);

  useEffect(() => {
    let cancelled = false;
    feedbackApi
      .list()
      .then((list) => { if (!cancelled) setItems(list); })
      .catch((caught) => { if (!cancelled) setError(errorMessage(caught, "Unable to load your feedback.")); })
      .finally(() => { if (!cancelled) setLoading(false); });
    return () => { cancelled = true; };
  }, [setItems]);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    const data = new FormData(form);
    setSending(true);
    setError(null);
    setSent(false);
    try {
      const created = await feedbackApi.create({
        type,
        subject: String(data.get("subject") ?? "").trim(),
        message: String(data.get("message") ?? "").trim(),
      });
      setItems((current) => [created, ...current]);
      form.reset();
      setSent(true);
    } catch (caught) {
      setError(errorMessage(caught, "Unable to send your feedback. Try again in a moment."));
    } finally {
      setSending(false);
    }
  }

  return (
    <section className="mx-auto max-w-[1100px] space-y-8">
      <header>
        <h1 className="text-2xl font-semibold tracking-tight text-slate-950">Feedback</h1>
        <p className="mt-1 text-sm text-slate-500">
          Found a bug or have an idea? Tell the Sansom team. You’ll get a notification when we review it.
        </p>
      </header>

      <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_minmax(0,24rem)]">
        <form onSubmit={submit} className="rounded-2xl border border-slate-200 bg-surface p-5 shadow-sm sm:p-6">
          <fieldset>
            <legend className="text-base font-medium text-slate-700">What kind of feedback?</legend>
            <div className="mt-2 grid grid-cols-1 gap-2 sm:grid-cols-3">
              {TYPES.map((option) => {
                const selected = option.value === type;
                return (
                  <label
                    key={option.value}
                    className={`flex cursor-pointer items-start gap-3 rounded-xl border p-3 transition has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-orange-300 ${
                      selected ? "border-orange-300 bg-orange-50" : "border-slate-200 hover:bg-slate-50"
                    }`}
                  >
                    <input
                      type="radio"
                      name="type"
                      value={option.value}
                      checked={selected}
                      onChange={() => setType(option.value)}
                      className="sr-only"
                    />
                    <svg
                      aria-hidden="true"
                      viewBox="0 0 24 24"
                      fill="none"
                      stroke="currentColor"
                      strokeWidth="1.7"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      className={`mt-0.5 size-5 shrink-0 ${selected ? "text-orange-600" : "text-slate-400"}`}
                    >
                      <path d={option.icon} />
                    </svg>
                    <span className="min-w-0">
                      <span className={`block text-sm font-semibold ${selected ? "text-orange-800" : "text-slate-800"}`}>{option.label}</span>
                      <span className="mt-0.5 block text-xs text-slate-500">{option.hint}</span>
                    </span>
                  </label>
                );
              })}
            </div>
          </fieldset>

          <label className="mt-5 block text-base font-medium text-slate-700">
            Subject
            <input
              name="subject"
              required
              maxLength={255}
              placeholder={type === "bug" ? "e.g. The budget page shows the wrong total" : "e.g. Let me export transactions to Excel"}
              className={fieldClass}
            />
          </label>

          <label className="mt-4 block text-base font-medium text-slate-700">
            Details
            <textarea
              name="message"
              required
              maxLength={5000}
              rows={6}
              placeholder={type === "bug" ? "What did you do, what happened, and what did you expect?" : "Tell us more about your idea."}
              className={`${fieldClass} resize-y`}
            />
          </label>

          {error && <p role="alert" className="mt-4 rounded-xl bg-red-50 px-4 py-3 text-sm text-red-700">{error}</p>}
          {sent && !error && (
            <p role="status" className="mt-4 rounded-xl bg-emerald-50 px-4 py-3 text-sm text-emerald-800">
              Thank you! Your feedback was sent to the Sansom team.
            </p>
          )}

          <button
            type="submit"
            disabled={sending}
            className="mt-5 w-full rounded-xl bg-orange-500 px-4 py-3 text-sm font-semibold text-white transition hover:bg-orange-600 disabled:cursor-not-allowed disabled:opacity-60 sm:w-auto sm:px-8"
          >
            {sending ? "Sending…" : "Send feedback"}
          </button>
        </form>

        <section aria-labelledby="your-feedback" className="rounded-2xl border border-slate-200 bg-surface shadow-sm">
          <h2 id="your-feedback" className="border-b border-slate-100 px-5 py-4 text-lg font-semibold text-slate-900">
            Your feedback
          </h2>
          {loading && items.length === 0 ? (
            <p className="p-6 text-center text-sm text-slate-500">Loading…</p>
          ) : items.length === 0 ? (
            <div className="p-8 text-center">
              <p className="font-semibold text-slate-800">Nothing sent yet</p>
              <p className="mt-1 text-sm text-slate-500">What you send will show here with its status.</p>
            </div>
          ) : (
            <ul className="max-h-[32rem] divide-y divide-slate-100 overflow-y-auto">
              {items.map((item) => (
                <li key={item.id} className="px-5 py-4">
                  <div className="flex items-start justify-between gap-3">
                    <p className="min-w-0 break-words font-medium text-slate-900">{item.subject}</p>
                    <span className={`shrink-0 rounded-full px-2.5 py-0.5 text-xs font-semibold ring-1 ring-inset ${STATUS[item.status].className}`}>
                      {STATUS[item.status].label}
                    </span>
                  </div>
                  <p className="mt-1 line-clamp-2 whitespace-pre-wrap break-words text-sm text-slate-600">{item.message}</p>
                  <p className="mt-1.5 text-xs text-slate-400">
                    {TYPES.find((option) => option.value === item.type)?.label ?? item.type} ·{" "}
                    <time dateTime={item.created_at}>{formatDate(item.created_at)}</time>
                  </p>
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>
    </section>
  );
}
