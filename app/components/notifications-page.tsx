"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { ApiError, notificationsApi, type Notification, type NotificationPreferences } from "@/lib/api";
import { isPageCached, useCachedState } from "@/lib/page-cache";
import { Icon, IconTile, type IconName } from "./line-icons";
import { SkeletonList } from "./motion";
import { PandaEmpty } from "./panda";
import { Pagination } from "./pagination";
import { useT } from "@/lib/i18n";
import { formatDate as formatDateFor } from "@/lib/language";

const preferenceFields = [
  ["email_enabled", "Email notifications", "Updates by email.", "mail"],
  ["budget_alerts", "Budget alerts", "When a budget runs low.", "chart"],
  ["savings_reminders", "Savings reminders", "Keep your goals on track.", "target"],
  ["monthly_summary", "Monthly summary", "Your month at a glance.", "pie"],
  ["activity_alerts", "Changes to your records", "When something is added, changed or removed.", "edit"],
] as const;

/** The icon that stands for each kind of notification. */
function notificationIcon(type: string): IconName {
  if (type === "security") return "shield";
  if (type === "record_change") return "edit";
  if (type.startsWith("savings")) return "target";
  if (type === "bill_reminder" || type === "rent_reminder") return "calendar";
  if (type === "rent_payment") return "swap";
  if (type === "budget_alert") return "chart";
  if (type === "monthly_summary") return "pie";
  if (type === "ai_recommendation") return "trend";
  if (type === "feedback") return "mail";
  if (type.includes("transaction") || type === "payment") return "swap";
  return "bell";
}

function formatDate(value: string): string {
  return formatDateFor(new Date(value), { dateStyle: "medium", timeStyle: "short" });
}

export function NotificationsPage({ onUnreadCountChange }: { onUnreadCountChange: (count: number) => void }) {
  const t = useT();
  const [notifications, setNotifications] = useCachedState<Notification[]>("notifications", []);
  const [preferences, setPreferences] = useCachedState<NotificationPreferences | null>("notifications:preferences", null);
  const [telegramLink, setTelegramLink] = useState<string | null>(null);
  const [unreadCount, setUnreadCount] = useCachedState("notifications:unread", 0);
  const [page, setPage] = useCachedState("notifications:page", 1);
  const [openedPage] = useState(page);
  const [total, setTotal] = useCachedState("notifications:total", 0);
  const [loading, setLoading] = useState(() => !isPageCached("notifications"));
  /** Goes up with every change made here, so an older answer cannot undo it. */
  const changesRef = useRef(0);
  const preferenceChangesRef = useRef(0);
  /** Goes up with every page asked for, so only the last one is shown. */
  const loadRef = useRef(0);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const updateUnreadCount = useCallback((count: number) => {
    setUnreadCount(count);
    onUnreadCountChange(count);
  }, [onUnreadCountChange, setUnreadCount]);

  const load = useCallback(async (nextPage: number) => {
    const thisLoad = ++loadRef.current;
    const isLatest = () => thisLoad === loadRef.current;
    try {
      let result;
      let changes;
      do {
        changes = changesRef.current;
        result = await notificationsApi.list(nextPage);
        // The last page is gone once its notifications are deleted.
        if (result.data.length === 0 && nextPage > result.meta.last_page) {
          result = await notificationsApi.list(result.meta.last_page);
        }
        // Asks again when something was read or deleted in the meantime.
      } while (isLatest() && changes !== changesRef.current);
      if (!isLatest()) return;
      setNotifications(result.data);
      updateUnreadCount(result.meta.unread_count);
      setPage(result.meta.current_page);
      setTotal(result.meta.total);
      setError(null);
    } catch (caught) {
      if (isLatest()) {
        setError(caught instanceof ApiError ? caught.message : "Unable to load notifications.");
      }
    } finally {
      if (isLatest()) setLoading(false);
    }
  }, [updateUnreadCount, setNotifications, setPage, setTotal]);

  useEffect(() => {
    // Waits a moment, so that a page opened and left at once asks for nothing.
    const timer = window.setTimeout(() => void load(openedPage), 0);
    return () => {
      window.clearTimeout(timer);
      // Leaves out an answer that arrives after the page is closed.
      loadRef.current += 1;
    };
  }, [load, openedPage]);

  useEffect(() => {
    let active = true;
    const changes = preferenceChangesRef.current;
    notificationsApi.preferences()
      .then((savedPreferences) => {
        if (active && changes === preferenceChangesRef.current) setPreferences(savedPreferences);
      })
      .catch((caught: unknown) => {
        if (active) setError(caught instanceof ApiError ? caught.message : "Unable to load your preferences.");
      });
    return () => { active = false; };
  }, [setPreferences]);

  function showPage(nextPage: number) {
    setLoading(true);
    void load(nextPage);
  }

  useEffect(() => {
    if (!telegramLink) return;
    let active = true;
    const refreshConnection = async () => {
      try {
        const updated = await notificationsApi.preferences();
        if (active) {
          setPreferences(updated);
          if (updated.telegram_linked) setTelegramLink(null);
        }
      } catch {
        // Keep the connection link available if a temporary refresh fails.
      }
    };
    const interval = window.setInterval(() => void refreshConnection(), 4000);
    return () => {
      active = false;
      window.clearInterval(interval);
    };
  }, [telegramLink, setPreferences]);

  async function markRead(item: Notification) {
    if (item.read_at) return;
    setBusy(true);
    try {
      const updated = await notificationsApi.markRead(item.id);
      changesRef.current += 1;
      setNotifications((current) => current.map((notification) => notification.id === item.id ? updated : notification));
      updateUnreadCount(Math.max(0, unreadCount - 1));
    } catch (caught) {
      setError(caught instanceof ApiError ? caught.message : "Unable to update this notification.");
    } finally { setBusy(false); }
  }

  async function markAllRead() {
    setBusy(true);
    try {
      await notificationsApi.markAllRead();
      changesRef.current += 1;
      const now = new Date().toISOString();
      setNotifications((current) => current.map((item) => item.read_at ? item : { ...item, read_at: now }));
      updateUnreadCount(0);
    } catch (caught) {
      setError(caught instanceof ApiError ? caught.message : "Unable to mark notifications as read.");
    } finally { setBusy(false); }
  }

  async function remove(item: Notification) {
    setBusy(true);
    try {
      await notificationsApi.remove(item.id);
      changesRef.current += 1;
      setNotifications((current) => current.filter((notification) => notification.id !== item.id));
      if (!item.read_at) updateUnreadCount(Math.max(0, unreadCount - 1));
      // Brings the next one up from the following page.
      void load(page);
    } catch (caught) {
      setError(caught instanceof ApiError ? caught.message : "Unable to delete this notification.");
    } finally { setBusy(false); }
  }

  async function updatePreference(key: typeof preferenceFields[number][0], value: boolean) {
    if (!preferences) return;
    const previous = preferences;
    preferenceChangesRef.current += 1;
    setPreferences({ ...previous, [key]: value });
    try {
      setPreferences(await notificationsApi.updatePreferences({ [key]: value }));
    } catch (caught) {
      setPreferences(previous);
      setError(caught instanceof ApiError ? caught.message : "Unable to save notification preferences.");
    }
  }

  async function connectTelegram() {
    setError(null);
    try {
      const result = await notificationsApi.connectTelegram();
      setTelegramLink(result.bot_link);
    } catch (caught) {
      setError(caught instanceof ApiError ? caught.message : "Unable to start Telegram linking.");
    }
  }

  async function disconnectTelegram() {
    setError(null);
    try {
      await notificationsApi.disconnectTelegram();
      setTelegramLink(null);
      setPreferences(await notificationsApi.preferences());
    } catch (caught) {
      setError(caught instanceof ApiError ? caught.message : "Unable to disconnect Telegram.");
    }
  }

  return (
    <section className="mx-auto max-w-[1100px] space-y-8">
      <header className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-slate-950">{t("Notifications")}</h1>
          <p className="mt-1 text-sm text-slate-500">{t(unreadCount === 1 ? "You have {count} unread notification." : "You have {count} unread notifications.", { count: unreadCount })}</p>
        </div>
        <button type="button" onClick={() => void markAllRead()} disabled={busy || unreadCount === 0} className="inline-flex items-center gap-2 rounded-lg border border-orange-200 bg-surface px-4 py-2.5 text-sm font-semibold text-orange-700 transition hover:bg-orange-50 disabled:cursor-not-allowed disabled:opacity-50"><Icon name="checks" />{t("Read all")}</button>
      </header>

      {error && <p role="alert" className="rounded-xl border border-red-100 bg-red-50 p-4 text-sm text-red-700">{t(error)}</p>}

      <div className="scroll-mt-24 overflow-hidden rounded-2xl border border-slate-200 bg-surface shadow-sm">
        {loading && notifications.length === 0 ? <SkeletonList rows={4} label={t("Loading notifications")} /> : notifications.length === 0 ? <PandaEmpty happy title={t("You’re all caught up")} className="p-10">{t("New updates will show up here.")}</PandaEmpty> : (
          <ul aria-busy={loading} className={`divide-y divide-slate-100 transition-opacity ${loading ? "opacity-50" : ""}`}>
            {notifications.map((item) => (
              <li key={item.id} className={`flex gap-4 p-5 ${item.read_at ? "" : "bg-orange-50/40"}`}>
                <span title={item.type.replaceAll("_", " ")} className="relative h-fit">
                  <IconTile name={notificationIcon(item.type)} className={`size-10 ${item.read_at ? "bg-slate-100 text-slate-500" : "bg-orange-100 text-orange-600"}`} />
                  {!item.read_at && <span aria-hidden="true" className="absolute -right-0.5 -top-0.5 size-2.5 rounded-full bg-orange-500 ring-2 ring-white" />}
                </span>
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-x-3 gap-y-1"><h2 className="font-semibold text-slate-900">{item.title}</h2><time className="text-xs text-slate-400" dateTime={item.created_at}>{formatDate(item.created_at)}</time></div>
                  <p className="mt-1 whitespace-pre-wrap text-sm leading-6 text-slate-600">{item.message}</p>
                </div>
                <div className="flex shrink-0 items-start gap-2">
                  {!item.read_at && <button type="button" onClick={() => void markRead(item)} disabled={busy} aria-label={t("Mark {title} as read", { title: item.title })} title={t("Mark as read")} className="flex size-8 items-center justify-center rounded-md text-orange-700 hover:bg-orange-50 hover:text-orange-900 disabled:opacity-50"><Icon name="check" /></button>}
                  <button type="button" onClick={() => void remove(item)} disabled={busy} aria-label={t("Delete {name}", { name: item.title })} title={t("Delete")} className="flex size-8 items-center justify-center rounded-md text-slate-400 hover:bg-red-50 hover:text-red-700 disabled:opacity-50"><Icon name="trash" /></button>
                </div>
              </li>
            ))}
          </ul>
        )}
        <Pagination page={page} total={total} label={t("notifications")} onChange={showPage} className="sm:px-5" />
      </div>

      <section className="rounded-2xl border border-slate-200 bg-surface p-5 shadow-sm sm:p-6">
        <div className="mb-4"><h2 className="text-lg font-semibold text-slate-900">{t("Notification preferences")}</h2></div>
        {preferences ? <div className="divide-y divide-slate-100">{preferenceFields.map(([key, title, description, icon]) => <label key={key} className="flex cursor-pointer items-center justify-between gap-4 py-4"><IconTile name={icon} /><span className="min-w-0 flex-1"><span className="block text-sm font-medium text-slate-800">{t(title)}</span><span className="mt-1 block text-xs text-slate-500">{t(description)}</span></span><input type="checkbox" checked={preferences[key]} onChange={(event) => void updatePreference(key, event.target.checked)} className="size-4 accent-orange-600" /></label>)}</div> : <p className="text-sm text-slate-500">{t("Loading preferences…")}</p>}
      </section>

      <section className="rounded-2xl border border-slate-200 bg-surface p-5 shadow-sm sm:p-6">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <h2 className="flex items-center gap-2 text-lg font-semibold text-slate-900"><IconTile name="send" className="bg-sky-50 text-sky-600" />{t("Telegram alerts")}</h2>
            <p className="mt-1 text-sm text-slate-500">{preferences?.telegram_linked
              ? preferences.telegram_account
                ? t("Connected to {account}. Alerts go to that chat.", { account: preferences.telegram_account })
                : t("Connected. Alerts go to your chat.")
              : t("Get alerts in a private chat.")}</p>
          </div>
          {preferences?.telegram_linked ? (
            <button type="button" onClick={() => void disconnectTelegram()} disabled={busy} className="rounded-lg border border-slate-200 px-4 py-2.5 text-sm font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-50">{t("Disconnect")}</button>
          ) : (
            <button type="button" onClick={() => void connectTelegram()} className="rounded-lg bg-sky-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-sky-700">{t("Connect Telegram")}</button>
          )}
        </div>
        {preferences?.telegram_linked && (
          <div className="mt-4 rounded-xl bg-sky-50 px-4 py-3 text-sm text-sky-900">
            <p className="font-semibold">📝 {t("Record spending from Telegram")}</p>
            <p className="mt-1 text-sky-800">{t("Send the bot a message such as “កាហ្វេ 2.5”, “ឡាន 10000៛” or “+500 salary”. Send /undo to remove the last one.")}</p>
            <p className="mt-3 font-semibold">🏠 {t("Record rent from Telegram")}</p>
            <p className="mt-1 text-sky-800">{t("Send “Room 3 paid 50”, or “Dara paid” for everything owed, or forward the ABA payment message. The bot sends back a receipt to forward to the tenant. Late rent alerts have a Paid in full button.")}</p>
            <p className="mt-2 text-xs text-sky-700">{t("Not your Telegram account? Disconnect it now.")}</p>
          </div>
        )}
        {telegramLink && <a href={telegramLink} target="_blank" rel="noreferrer" className="mt-4 inline-flex rounded-lg border border-sky-200 bg-sky-50 px-4 py-2.5 text-sm font-semibold text-sky-800 hover:bg-sky-100">{t("Open Telegram and tap Start")}</a>}
      </section>
    </section>
  );
}
