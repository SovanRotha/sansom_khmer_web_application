"use client";

import { useCallback, useEffect, useState } from "react";
import { ApiError, authApi, notificationsApi, transactionsApi, type FinancialAccount, type Goal, type User } from "@/lib/api";
import { useAppStatus } from "@/lib/app-status";
import { forgetListPage, useCachedState } from "@/lib/page-cache";
import { AccountPanel } from "./account-panel";
import { OverviewDashboard } from "./overview-dashboard";
import { NotificationsPage } from "./notifications-page";
import { AiWorkspace } from "./ai-workspace";
import { AiInsightsPage } from "./ai-insights-page";
import { UsdExchangeRatesPage } from "./usd-exchange-rates-page";
import { AiLauncher } from "./ai-launcher";
import { AccountCards } from "./account-cards";
import { GoalCards } from "./goal-cards";
import { QuickAdd, type TransactionType } from "./quick-add";
import { ImportDialog, isImportFile } from "./import-dialog";
import { ThemeToggle } from "./theme-toggle";
import { UserAvatar } from "./user-avatar";
import { ResourceNavigation, type ResourceOption } from "./resource-navigation";
import {
  ResourceTable,
  type ResourceActions,
  type ResourceField,
} from "./resource-table";

type ResourceDefinition = ResourceOption &
  {
    fields: ResourceField[];
    actions?: ResourceActions;
    ownerScoped?: boolean;
    dashboard?: boolean;
    notificationsPage?: boolean;
    aiPage?: boolean;
    aiInsightsPage?: boolean;
    usdRatesPage?: boolean;
    pageLabel: string;
    pageGroup: string;
    description?: string;
  };

const SIDEBAR_KEY = "sansom_sidebar_collapsed";

function readSidebarCollapsed(): boolean {
  try {
    return window.localStorage.getItem(SIDEBAR_KEY) === "true";
  } catch {
    return false;
  }
}

type AuthenticatedDashboardProps = {
  user: User;
  resources: ResourceDefinition[];
  onLogout: () => void;
  onUserUpdated: (user: User) => void;
};

function ResourceWorkspace({
  pageLabel,
  resources,
  ownerId,
  refreshKey,
  onAddTransaction,
  onMoveMoney,
}: {
  pageLabel: string;
  resources: ResourceDefinition[];
  ownerId: number;
  refreshKey: number;
  onAddTransaction: () => void;
  onMoveMoney: (type: TransactionType, accountId: number) => void;
}) {
  const [activeLabel, setActiveLabel] = useCachedState(
    `tab:${pageLabel}`,
    resources.find((resource) => resource.label === pageLabel)?.label ?? resources[0].label,
  );
  const activeResource =
    resources.find((resource) => resource.label === activeLabel) ?? resources[0];
  const activeTabId = `resource-tab-${activeResource.label
    .toLowerCase()
    .replaceAll(" ", "-")}`;

  if (!activeResource.actions) {
    return null;
  }

  return (
    <section className="mx-auto max-w-[1500px]">
      <header className="mb-5">
        <h1 className="text-2xl font-semibold tracking-tight text-slate-950">
          {pageLabel}
        </h1>
        <p className="mt-1 text-sm text-slate-500">
          Related finance records, organized together.
        </p>
      </header>

      {resources.length > 1 && (
        <div
          role="tablist"
          aria-label={`${pageLabel} sections`}
          className="mb-5 flex gap-2 overflow-x-auto border-b border-slate-200 pb-2"
        >
          {resources.map((resource) => (
            <button
              key={resource.label}
              type="button"
              role="tab"
              id={`resource-tab-${resource.label.toLowerCase().replaceAll(" ", "-")}`}
              aria-controls="resource-panel"
              aria-selected={activeResource.label === resource.label}
              onClick={() => setActiveLabel(resource.label)}
              className={`shrink-0 rounded-lg px-4 py-2.5 text-sm font-medium transition ${
                activeResource.label === resource.label
                  ? "bg-orange-50 text-orange-700"
                  : "text-slate-600 hover:bg-slate-100 hover:text-slate-950"
              }`}
            >
              {resource.label}
            </button>
          ))}
        </div>
      )}

      <div
        id="resource-panel"
        role="tabpanel"
        aria-labelledby={activeTabId}
        className="space-y-4"
      >
        {activeResource.description && (
          <p className="text-sm text-slate-600">{activeResource.description}</p>
        )}
        <ResourceTable
          key={`${activeResource.label}-${refreshKey}`}
          title={activeResource.label}
          fields={activeResource.fields}
          actions={activeResource.actions}
          ownerId={ownerId}
          ownerScoped={activeResource.ownerScoped}
          onAdd={activeResource.label === "Transactions" ? onAddTransaction : undefined}
          renderRows={
            activeResource.label === "Accounts"
              ? ({ rows, pageItems, edit, remove }) => (
                  <AccountCards
                    accounts={rows as unknown as FinancialAccount[]}
                    pageAccounts={pageItems as unknown as FinancialAccount[]}
                    ownerId={ownerId}
                    onMove={onMoveMoney}
                    onEdit={edit}
                    onDelete={remove}
                  />
                )
              : activeResource.label === "Goals"
                ? ({ rows, edit, remove, refresh }) => (
                    <GoalCards
                      goals={rows as unknown as Goal[]}
                      onEdit={edit}
                      onDelete={remove}
                      onChanged={refresh}
                    />
                  )
                : undefined
          }
        />
      </div>
    </section>
  );
}

export function AuthenticatedDashboard({
  user,
  resources,
  onLogout,
  onUserUpdated,
}: AuthenticatedDashboardProps) {
  const [activePageLabel, setActivePageLabel] = useState(
    resources[0].pageLabel,
  );
  const { announcement, ai_enabled: aiEnabled, import_enabled: importEnabled } = useAppStatus();
  const [logoutError, setLogoutError] = useState<string | null>(null);
  const [accountOpen, setAccountOpen] = useState(false);
  const [mobileNavigationOpen, setMobileNavigationOpen] = useState(false);
  const [unreadCount, setUnreadCount] = useState(0);
  const [quickAddOpen, setQuickAddOpen] = useState(false);
  const [quickAddStart, setQuickAddStart] = useState<{ type: TransactionType; accountId: number }>();
  const [toast, setToast] = useState<{ text: string; transactionId?: number } | null>(null);
  // The upload dialog is open when this holds a value; the file is what was dropped or pasted, if anything.
  const [upload, setUpload] = useState<{ file: File | null } | null>(null);
  const [fileOverPage, setFileOverPage] = useState(false);
  /** Goes up when quick add changes the records, so the open page loads them again. */
  const [dataVersion, setDataVersion] = useState(0);
  // Safe to read storage here: this only ever renders in the browser, after sign-in.
  const [sidebarCollapsed, setSidebarCollapsed] = useState(readSidebarCollapsed);
  const [sidebarTip, setSidebarTip] = useState<{ label: string; top: number } | null>(null);
  useEffect(() => {
    let active = true;
    const refreshUnreadCount = () => {
      notificationsApi.list().then(({ meta }) => {
        if (active) setUnreadCount(meta.unread_count);
      }).catch(() => undefined);
    };
    refreshUnreadCount();
    const interval = window.setInterval(refreshUnreadCount, 60_000);
    return () => {
      active = false;
      window.clearInterval(interval);
    };
  }, []);
  const openQuickAdd = useCallback(() => {
    setToast(null);
    setQuickAddStart(undefined);
    setQuickAddOpen(true);
  }, []);

  useEffect(() => {
    function openWithKeyboard(event: KeyboardEvent) {
      const typing =
        event.target instanceof HTMLElement &&
        event.target.closest("input, textarea, select, [contenteditable]");
      if (
        event.key.toLowerCase() !== "n" ||
        event.ctrlKey || event.metaKey || event.altKey || event.repeat ||
        typing || document.querySelector('[role="dialog"]')
      ) {
        return;
      }
      event.preventDefault();
      openQuickAdd();
    }
    window.addEventListener("keydown", openWithKeyboard);
    return () => window.removeEventListener("keydown", openWithKeyboard);
  }, [openQuickAdd]);

  const onDashboard =
    (resources.find((resource) => resource.pageLabel === activePageLabel) ?? resources[0]).dashboard === true;
  const canUpload = importEnabled && onDashboard;
  const openUpload = useCallback((file?: File) => {
    setToast(null);
    setUpload({ file: file ?? null });
  }, []);

  // On the dashboard a receipt can be dropped anywhere, or a screenshot pasted, to start an upload.
  useEffect(() => {
    if (!canUpload) return;
    const dialogOpen = () => document.querySelector('[role="dialog"]') !== null;
    const carriesFiles = (event: DragEvent) => event.dataTransfer?.types.includes("Files") ?? false;
    let depth = 0;

    function enter(event: DragEvent) {
      if (!carriesFiles(event) || dialogOpen()) return;
      depth += 1;
      setFileOverPage(true);
    }
    function over(event: DragEvent) {
      if (carriesFiles(event) && !dialogOpen()) event.preventDefault();
    }
    function leave(event: DragEvent) {
      if (!carriesFiles(event)) return;
      depth = Math.max(0, depth - 1);
      if (depth === 0) setFileOverPage(false);
    }
    function drop(event: DragEvent) {
      depth = 0;
      setFileOverPage(false);
      const file = event.dataTransfer?.files[0];
      if (!file || dialogOpen()) return;
      event.preventDefault();
      openUpload(file);
    }
    function paste(event: ClipboardEvent) {
      const typing =
        event.target instanceof HTMLElement &&
        event.target.closest("input, textarea, [contenteditable]");
      const file = Array.from(event.clipboardData?.files ?? []).find(isImportFile);
      if (typing || !file || dialogOpen()) return;
      event.preventDefault();
      openUpload(file);
    }
    window.addEventListener("dragenter", enter);
    window.addEventListener("dragover", over);
    window.addEventListener("dragleave", leave);
    window.addEventListener("drop", drop);
    window.addEventListener("paste", paste);
    return () => {
      window.removeEventListener("dragenter", enter);
      window.removeEventListener("dragover", over);
      window.removeEventListener("dragleave", leave);
      window.removeEventListener("drop", drop);
      window.removeEventListener("paste", paste);
      setFileOverPage(false);
    };
  }, [canUpload, openUpload]);

  useEffect(() => {
    if (!toast) return;
    const timer = window.setTimeout(() => setToast(null), 8000);
    return () => window.clearTimeout(timer);
  }, [toast]);

  async function undoAdd(transactionId: number) {
    setToast(null);
    try {
      await transactionsApi.remove(transactionId);
      setDataVersion((version) => version + 1);
      setToast({ text: "Transaction removed." });
    } catch {
      setToast({ text: "Could not undo. Delete it in Transactions instead." });
    }
  }

  const navigationResources = Array.from(
    new Map(
      resources.map((resource) => [
        resource.pageLabel,
        {
          label: resource.pageLabel,
          group: resource.pageGroup,
        },
      ]),
    ).values(),
  ).filter((resource) => resource.label !== "Notifications" && resource.label !== "AI Assistant");
  const activePage =
    resources.find((resource) => resource.pageLabel === activePageLabel) ??
    resources[0];
  const activePageResources = resources.filter(
    (resource) => resource.pageLabel === activePageLabel,
  );
  const navigationGroups = Array.from(
    new Set(navigationResources.map((resource) => resource.group)),
  ).map((group) => ({
    group,
    resources: navigationResources.filter((resource) => resource.group === group),
  }));

  function toggleSidebar() {
    const collapsed = !sidebarCollapsed;
    setSidebarCollapsed(collapsed);
    setSidebarTip(null);
    try {
      window.localStorage.setItem(SIDEBAR_KEY, String(collapsed));
    } catch {
      // The sidebar still folds for this visit if browser storage is unavailable.
    }
  }

  /** Names the hovered or focused icon while the sidebar is folded. */
  function showSidebarTip(target: EventTarget) {
    const item =
      target instanceof Element
        ? target.closest<HTMLElement>("[data-sidebar-tip]")
        : null;
    if (!sidebarCollapsed || !item) {
      setSidebarTip(null);
      return;
    }
    const { top, height } = item.getBoundingClientRect();
    setSidebarTip({
      label: item.dataset.sidebarTip ?? "",
      top: top + height / 2,
    });
  }

  async function logout() {
    setLogoutError(null);

    try {
      await authApi.logout();
      onLogout();
    } catch (caughtError) {
      // The message needs the full width to be readable.
      setSidebarCollapsed(false);
      setSidebarTip(null);
      setLogoutError(
        caughtError instanceof ApiError
          ? caughtError.message
          : "Unable to log out.",
      );
    }
  }

  return (
    <>
      <main className="min-h-screen bg-slate-50 text-slate-900">
        <div className="flex min-h-screen">
          <aside
            id="workspace-sidebar"
            onPointerOver={(event) => showSidebarTip(event.target)}
            onPointerLeave={() => setSidebarTip(null)}
            onFocus={(event) => showSidebarTip(event.target)}
            onBlur={() => setSidebarTip(null)}
            onScrollCapture={() => setSidebarTip(null)}
            className={`fixed inset-y-0 left-0 z-20 hidden flex-col border-r border-slate-200/80 bg-surface transition-[width] duration-200 ease-out motion-reduce:transition-none lg:flex ${sidebarCollapsed ? "w-20" : "w-64"}`}
          >
            {sidebarCollapsed && sidebarTip && (
              <span
                aria-hidden="true"
                style={{ top: sidebarTip.top }}
                className="pointer-events-none fixed left-[6.25rem] z-30 -translate-y-1/2 whitespace-nowrap rounded-lg bg-slate-900 px-2.5 py-1.5 text-xs font-medium text-surface shadow-lg shadow-black/20"
              >
                {sidebarTip.label}
              </span>
            )}
            <div className="shrink-0 px-5 pb-5 pt-6">
              <div className={`flex items-center gap-3 ${sidebarCollapsed ? "flex-col" : ""}`}>
                <span
                  className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-orange-500 text-white shadow-sm shadow-black/20"
                  aria-hidden="true"
                >
                  <svg
                    viewBox="0 0 24 24"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="1.8"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    className="size-5"
                  >
                    <path d="M4 17.5 9 12l3 3 7-8M14 7h5v5" />
                  </svg>
                </span>
                <span className={sidebarCollapsed ? "sr-only" : "whitespace-nowrap"}>
                  <span className="block text-sm font-bold tracking-tight text-slate-950">
                    Sansom
                  </span>
                  <span className="mt-0.5 block text-xs text-slate-500">
                    Personal finance
                  </span>
                </span>
                <button
                  type="button"
                  onClick={toggleSidebar}
                  aria-expanded={!sidebarCollapsed}
                  aria-controls="workspace-sidebar"
                  aria-label={sidebarCollapsed ? "Expand sidebar" : "Collapse sidebar"}
                  data-sidebar-tip="Expand sidebar"
                  title={sidebarCollapsed ? undefined : "Collapse sidebar"}
                  className={`flex size-9 shrink-0 items-center justify-center rounded-lg text-slate-400 transition-colors hover:bg-slate-100 hover:text-slate-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-orange-300 ${sidebarCollapsed ? "" : "-mr-2 ml-auto"}`}
                >
                  <svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" className="size-5">
                    <rect x="3" y="4.5" width="18" height="15" rx="3" />
                    <path d="M9 4.5v15" />
                    <path d={sidebarCollapsed ? "m13.5 9.5 2.5 2.5-2.5 2.5" : "m16 9.5-2.5 2.5 2.5 2.5"} />
                  </svg>
                </button>
              </div>
            </div>
            <div className="min-h-0 flex-1 overflow-y-auto overflow-x-hidden px-3 pb-5">
              <ResourceNavigation
                collapsed={sidebarCollapsed}
                resources={navigationResources}
                activeLabel={activePageLabel}
                onSelect={(resource) =>
                  setActivePageLabel(resource.label)
                }
              />
            </div>
            <div className="shrink-0 space-y-2 border-t border-slate-200 bg-slate-50 p-3">
              {logoutError && (
                <p role="alert" className="rounded-lg bg-red-50 p-3 text-xs text-red-700">
                  {logoutError}
                </p>
              )}
              <button
                type="button"
                onClick={() => setAccountOpen(true)}
                aria-label="Open account settings"
                data-sidebar-tip="Account settings"
                className={`flex w-full items-center gap-2.5 overflow-hidden rounded-xl border border-slate-200/90 bg-surface text-left ${sidebarCollapsed ? "justify-center p-1.5" : "p-2.5"} shadow-sm shadow-black/5 transition hover:border-orange-200 hover:shadow-md focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-orange-300 focus-visible:ring-offset-1`}
              >
                <UserAvatar
                  user={user}
                  size={40}
                  className="size-10 rounded-xl"
                  fallbackClassName="bg-indigo-100 text-base font-semibold text-indigo-600"
                />
                <span className={sidebarCollapsed ? "sr-only" : "min-w-0 flex-1"}>
                  <span className="block truncate text-base font-semibold text-slate-900">
                    {user.name}
                  </span>
                  <span className="mt-0.5 block truncate text-sm text-slate-500">
                    Personal account
                  </span>
                </span>
                <svg
                  aria-hidden="true"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="1.8"
                  className={`size-4 shrink-0 text-slate-400 ${sidebarCollapsed ? "hidden" : ""}`}
                >
                  <circle cx="12" cy="8" r="3.5" />
                  <path d="M5.5 20c.4-3.5 2.8-5.5 6.5-5.5s6.1 2 6.5 5.5" />
                </svg>
              </button>
              <button
                type="button"
                onClick={() => void logout()}
                data-sidebar-tip="Sign out"
                className={`flex min-h-9 w-full items-center gap-3 whitespace-nowrap rounded-lg px-3 py-2 text-left text-sm font-medium text-slate-600 transition hover:bg-red-50 hover:text-red-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-orange-300 focus-visible:ring-offset-1 ${sidebarCollapsed ? "justify-center" : ""}`}
              >
                <svg
                  aria-hidden="true"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="1.8"
                  className="size-[18px] shrink-0"
                >
                  <path d="M10 4H5.5A1.5 1.5 0 0 0 4 5.5v13A1.5 1.5 0 0 0 5.5 20H10" />
                  <path d="M14 8l4 4-4 4M8 12h10" />
                </svg>
                <span className={sidebarCollapsed ? "sr-only" : ""}>Sign out</span>
              </button>
            </div>
          </aside>

          <section className={`min-w-0 flex-1 transition-[margin] duration-200 ease-out motion-reduce:transition-none ${sidebarCollapsed ? "lg:ml-20" : "lg:ml-64"}`}>
            <header className="sticky top-0 z-10 flex items-center justify-between overflow-hidden border-b border-orange-100/80 bg-gradient-to-r from-surface via-surface to-orange-50/70 px-5 py-3.5 shadow-[0_2px_12px_-10px_rgba(15,23,42,0.22)] backdrop-blur lg:px-8">
              <div className="flex min-w-0 items-center gap-3.5">
                <span className="relative hidden size-11 shrink-0 sm:flex items-center justify-center overflow-hidden rounded-2xl border border-orange-100 bg-surface text-orange-600 shadow-sm shadow-black/5">
                  <span className="absolute -right-2 -top-2 size-7 rounded-full bg-orange-100/80" />
                  <svg
                    aria-hidden="true"
                    viewBox="0 0 24 24"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="1.7"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    className="relative size-5"
                  >
                    <path d="M4 7.5h16v12H4zM4 11h16M8 15.5h3M7 4.5h10" />
                  </svg>
                </span>
                <div className="min-w-0">
                  <p className="flex items-center gap-2 text-[10px] font-bold uppercase tracking-[0.17em] text-orange-700">
                    <span className="size-1.5 rounded-full bg-orange-500" />
                    {activePage.pageGroup}
                  </p>
                  <p className="mt-0.5 truncate text-lg font-semibold tracking-tight text-slate-950 lg:text-xl">
                    {activePage.pageLabel}
                  </p>
                </div>
              </div>
              <div className="flex items-center gap-1.5 sm:gap-2">
                <button
                  type="button"
                  onClick={openQuickAdd}
                  aria-label="Add transaction"
                  aria-keyshortcuts="N"
                  title="Add transaction (press N)"
                  className="flex h-10 min-w-10 shrink-0 items-center justify-center gap-1.5 rounded-xl bg-orange-500 text-sm font-semibold text-white shadow-sm transition hover:bg-orange-600 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-orange-300 focus-visible:ring-offset-2 sm:px-3.5"
                >
                  <svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" className="size-5 sm:size-4">
                    <path d="M12 5v14M5 12h14" />
                  </svg>
                  <span className="hidden whitespace-nowrap sm:inline">Add transaction</span>
                </button>
                <ThemeToggle />
                <button
                  type="button"
                  onClick={() => setActivePageLabel("Notifications")}
                  aria-label={unreadCount ? `Notifications, ${unreadCount} unread` : "Notifications"}
                  title="Notifications"
                  className="relative flex size-10 shrink-0 items-center justify-center rounded-xl border border-slate-200 bg-surface text-slate-600 shadow-sm transition hover:border-orange-200 hover:bg-orange-50 hover:text-orange-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-orange-300"
                >
                  <svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" className="size-5">
                    <path d="M18 8a6 6 0 0 0-12 0c0 7-3 7-3 9h18c0-2-3-2-3-9M10 21h4" />
                  </svg>
                  {unreadCount > 0 && <span className="absolute -right-1.5 -top-1.5 flex h-5 min-w-5 items-center justify-center rounded-full border-2 border-surface bg-orange-600 px-1 text-[10px] font-bold leading-none text-white">{unreadCount > 99 ? "99+" : unreadCount}</span>}
                </button>
                <div className="flex items-center gap-1.5 sm:gap-2 lg:hidden">
                <button
                  type="button"
                  onClick={() => setAccountOpen(true)}
                  aria-label="Open account settings"
                  className="shrink-0 rounded-full focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-orange-300"
                >
                  <UserAvatar
                    user={user}
                    size={36}
                    className="size-9 rounded-full"
                    fallbackClassName="bg-indigo-100 text-sm font-semibold text-indigo-600"
                  />
                </button>
                <button
                  type="button"
                  onClick={() => void logout()}
                  aria-label="Sign out"
                  className="flex h-9 items-center whitespace-nowrap rounded-lg border border-slate-200 px-2 text-sm font-medium text-slate-700 hover:bg-slate-50 sm:px-3"
                >
                  <svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" className="size-5 sm:hidden">
                    <path d="M10 4.5H5.5v15H10M14.5 8l4 4-4 4M18 12H9.5" />
                  </svg>
                  <span className="hidden sm:inline">Sign out</span>
                </button>
                </div>
              </div>
            </header>

            {/* The space at the end keeps the last buttons clear of the AI button. */}
            <div className={`min-w-0 p-4 sm:p-5 lg:p-8 ${activePage.aiPage ? "" : "!pb-28"}`}>
              {announcement && (
                <p role="status" className="mx-auto mb-5 max-w-[1500px] whitespace-pre-line rounded-xl bg-sky-50 px-4 py-3 text-sm text-sky-800">
                  {announcement}
                </p>
              )}
              <div className="relative mb-5 lg:hidden">
                <button
                  type="button"
                  aria-label={`Workspace menu, current page: ${activePageLabel}`}
                  aria-expanded={mobileNavigationOpen}
                  aria-controls="mobile-workspace-menu"
                  onClick={() => setMobileNavigationOpen((open) => !open)}
                  className="inline-flex max-w-full items-center gap-2 rounded-xl border border-slate-200 bg-surface py-2.5 pl-3 pr-3.5 text-sm font-semibold text-slate-700 shadow-sm transition hover:border-slate-300 hover:bg-slate-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-orange-300"
                >
                  <svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" className="size-4 shrink-0 text-slate-500">
                    <rect x="3.5" y="3.5" width="7" height="7" rx="1.5" />
                    <rect x="13.5" y="3.5" width="7" height="7" rx="1.5" />
                    <rect x="3.5" y="13.5" width="7" height="7" rx="1.5" />
                    <rect x="13.5" y="13.5" width="7" height="7" rx="1.5" />
                  </svg>
                  <span className="truncate">{activePageLabel}</span>
                  <svg aria-hidden="true" viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" className={`size-4 shrink-0 text-slate-400 transition-transform ${mobileNavigationOpen ? "rotate-180" : ""}`}>
                    <path d="m5 7.5 5 5 5-5" />
                  </svg>
                </button>
                {mobileNavigationOpen && (
                  <nav id="mobile-workspace-menu" aria-label="Workspace pages" className="absolute left-0 top-full z-30 mt-2 max-h-[min(65vh,28rem)] w-64 max-w-[calc(100vw-2rem)] overflow-y-auto rounded-2xl border border-slate-200 bg-surface p-2 shadow-xl shadow-black/10">
                    {navigationGroups.map(({ group, resources: groupedResources }) => (
                      <div key={group} className="py-1">
                        <p className="px-3 py-2 text-[10px] font-bold uppercase tracking-[0.14em] text-slate-400">{group}</p>
                        {groupedResources.map((resource) => (
                          <button
                            key={resource.label}
                            type="button"
                            aria-current={activePageLabel === resource.label ? "page" : undefined}
                            onClick={() => {
                              setActivePageLabel(resource.label);
                              setMobileNavigationOpen(false);
                            }}
                            className={`block w-full rounded-xl px-3 py-2.5 text-left text-sm transition ${activePageLabel === resource.label ? "bg-orange-50 font-semibold text-orange-700" : "text-slate-700 hover:bg-slate-50"}`}
                          >
                            {resource.label}
                          </button>
                        ))}
                      </div>
                    ))}
                  </nav>
                )}
              </div>

              {logoutError && (
                <p
                  role="alert"
                  className="mb-4 rounded-xl bg-red-50 p-4 text-sm text-red-700 lg:hidden"
                >
                  {logoutError}
                </p>
              )}

              {activePage.aiPage ? (
                <AiWorkspace onOpenInsights={() => setActivePageLabel("AI Insights")} />
              ) : activePage.aiInsightsPage ? (
                <AiInsightsPage onOpenAssistant={() => setActivePageLabel("AI Assistant")} />
              ) : activePage.usdRatesPage ? (
                <UsdExchangeRatesPage />
              ) : activePage.notificationsPage ? (
                <NotificationsPage onUnreadCountChange={setUnreadCount} />
              ) : activePage.dashboard ? (
                <OverviewDashboard
                  user={user}
                  refreshKey={dataVersion}
                  onViewTransactions={() => setActivePageLabel("Transactions")}
                  onViewInsights={() => setActivePageLabel("AI Insights")}
                  onUpload={importEnabled ? openUpload : undefined}
                />
              ) : activePage.actions ? (
                <ResourceWorkspace
                  key={activePage.pageLabel}
                  pageLabel={activePage.pageLabel}
                  resources={activePageResources}
                  ownerId={user.id}
                  refreshKey={dataVersion}
                  onAddTransaction={openQuickAdd}
                  onMoveMoney={(type, accountId) => {
                    openQuickAdd();
                    setQuickAddStart({ type, accountId });
                  }}
                />
              ) : null}
            </div>
          </section>
        </div>
      </main>
      {aiEnabled && !activePage.aiPage && <AiLauncher onClick={() => setActivePageLabel("AI Assistant")} />}
      {quickAddOpen && (
        <QuickAdd
          ownerId={user.id}
          start={quickAddStart}
          onClose={() => setQuickAddOpen(false)}
          onSaved={(transaction, summary) => {
            // The newest are listed first.
            forgetListPage("rows:Transactions");
            setDataVersion((version) => version + 1);
            setToast({ text: `Added ${summary}`, transactionId: transaction.id });
          }}
          onOpenAccounts={() => {
            setQuickAddOpen(false);
            setActivePageLabel("Accounts");
          }}
        />
      )}
      {upload && (
        <ImportDialog
          initialFile={upload.file}
          onClose={() => setUpload(null)}
          onRecorded={(count) => {
            setUpload(null);
            forgetListPage("rows:Transactions");
            setDataVersion((version) => version + 1);
            setToast({ text: `Added ${count} transaction${count === 1 ? "" : "s"} from your upload` });
          }}
        />
      )}
      {fileOverPage && (
        <div aria-hidden="true" className="pointer-events-none fixed inset-3 z-50 flex items-center justify-center rounded-3xl border-2 border-dashed border-orange-400 bg-orange-50/85 backdrop-blur-sm">
          <div className="text-center">
            <p className="text-lg font-semibold text-orange-900">Drop to upload</p>
            <p className="mt-1 text-sm text-orange-800">A receipt photo, or a CSV or TXT bank statement</p>
          </div>
        </div>
      )}
      <div role="status" className="pointer-events-none fixed inset-x-4 bottom-28 z-40 flex justify-center sm:bottom-8">
        {toast && !quickAddOpen && (
          <div className="pointer-events-auto flex max-w-full items-center gap-3 rounded-xl bg-slate-900 py-2.5 pl-4 pr-2.5 text-sm font-medium text-surface shadow-xl shadow-black/25">
            <span className="min-w-0 truncate">{toast.text}</span>
            {toast.transactionId !== undefined && (
              <button
                type="button"
                onClick={() => void undoAdd(toast.transactionId!)}
                className="shrink-0 rounded-lg px-2.5 py-1 font-semibold underline underline-offset-2 hover:opacity-80 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-orange-400"
              >
                Undo
              </button>
            )}
          </div>
        )}
      </div>
      {accountOpen && (
        <AccountPanel
          user={user}
          onUpdated={onUserUpdated}
          onClose={() => setAccountOpen(false)}
          onGoToCurrencies={() => {
            setAccountOpen(false);
            setActivePageLabel("Currencies & rates");
          }}
        />
      )}
    </>
  );
}
