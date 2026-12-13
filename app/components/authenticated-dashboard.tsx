"use client";

import { useState } from "react";
import { ApiError, authApi, type User } from "@/lib/api";
import { AccountPanel } from "./account-panel";
import { OverviewDashboard } from "./overview-dashboard";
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
    pageLabel: string;
    pageGroup: string;
    description?: string;
  };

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
}: {
  pageLabel: string;
  resources: ResourceDefinition[];
  ownerId: number;
}) {
  const [activeLabel, setActiveLabel] = useState(resources[0].label);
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
          key={activeResource.label}
          title={activeResource.label}
          fields={activeResource.fields}
          actions={activeResource.actions}
          ownerId={ownerId}
          ownerScoped={activeResource.ownerScoped}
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
  const [logoutError, setLogoutError] = useState<string | null>(null);
  const [accountOpen, setAccountOpen] = useState(false);
  const navigationResources = Array.from(
    new Map(
      resources.map((resource) => [
        resource.pageLabel,
        { label: resource.pageLabel, group: resource.pageGroup },
      ]),
    ).values(),
  );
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

  async function logout() {
    setLogoutError(null);

    try {
      await authApi.logout();
      onLogout();
    } catch (caughtError) {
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
          <aside className="fixed inset-y-0 left-0 z-20 hidden w-64 flex-col border-r border-slate-200/80 bg-white lg:flex">
            <div className="shrink-0 px-5 pb-5 pt-6">
              <div className="flex items-center gap-3">
                <span
                  className="flex size-10 items-center justify-center rounded-xl bg-orange-500 text-white shadow-sm shadow-orange-900/20"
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
                <span>
                  <span className="block text-sm font-bold tracking-tight text-slate-950">
                    Sansom
                  </span>
                  <span className="mt-0.5 block text-xs text-slate-500">
                    Personal finance
                  </span>
                </span>
              </div>
            </div>
            <div className="min-h-0 flex-1 overflow-y-auto px-3 pb-5">
              <ResourceNavigation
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
                className="flex w-full items-center gap-2.5 rounded-xl border border-slate-200/90 bg-white p-2.5 text-left shadow-sm shadow-slate-900/5 transition hover:border-orange-200 hover:shadow-md focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-orange-300 focus-visible:ring-offset-1"
              >
                <span className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-indigo-100 text-base font-semibold text-indigo-600">
                  {user.name.slice(0, 1).toUpperCase()}
                </span>
                <span className="min-w-0 flex-1">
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
                  className="size-4 shrink-0 text-slate-400"
                >
                  <circle cx="12" cy="8" r="3.5" />
                  <path d="M5.5 20c.4-3.5 2.8-5.5 6.5-5.5s6.1 2 6.5 5.5" />
                </svg>
              </button>
              <button
                type="button"
                onClick={() => void logout()}
                className="flex w-full items-center gap-3 rounded-lg px-3 py-2 text-left text-sm font-medium text-slate-600 transition hover:bg-red-50 hover:text-red-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-orange-300 focus-visible:ring-offset-1"
              >
                <svg
                  aria-hidden="true"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="1.8"
                  className="size-[18px]"
                >
                  <path d="M10 4H5.5A1.5 1.5 0 0 0 4 5.5v13A1.5 1.5 0 0 0 5.5 20H10" />
                  <path d="M14 8l4 4-4 4M8 12h10" />
                </svg>
                Sign out
              </button>
            </div>
          </aside>

          <section className="min-w-0 flex-1 lg:ml-64">
            <header className="sticky top-0 z-10 flex items-center justify-between overflow-hidden border-b border-orange-100/80 bg-gradient-to-r from-white via-white to-orange-50/70 px-5 py-3.5 shadow-[0_2px_12px_-10px_rgba(15,23,42,0.22)] backdrop-blur lg:px-8">
              <div className="flex min-w-0 items-center gap-3.5">
                <span className="relative flex size-11 shrink-0 items-center justify-center overflow-hidden rounded-2xl border border-orange-100 bg-white text-orange-600 shadow-sm shadow-orange-900/5">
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
              <div className="flex items-center gap-2 lg:hidden">
                <button
                  type="button"
                  onClick={() => setAccountOpen(true)}
                  aria-label="Open account settings"
                  className="flex size-9 items-center justify-center rounded-full bg-indigo-100 text-sm font-semibold text-indigo-600"
                >
                  {user.name.slice(0, 1).toUpperCase()}
                </button>
                <button
                  type="button"
                  onClick={() => void logout()}
                  className="rounded-lg border border-slate-200 px-3 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
                >
                  Sign out
                </button>
              </div>
            </header>

            <div className="p-5 lg:p-8">
              <div className="mb-6 lg:hidden">
                <label className="mb-2 block text-xs font-semibold uppercase tracking-wide text-slate-500">
                  Workspace
                </label>
                <select
                  value={activePageLabel}
                  onChange={(event) => setActivePageLabel(event.target.value)}
                  className="w-full rounded-xl border border-slate-200 bg-white px-3 py-3 text-sm text-slate-900"
                >
                  {navigationGroups.map(
                    ({ group, resources: groupedResources }) => (
                      <optgroup key={group} label={group}>
                        {groupedResources.map((resource) => (
                          <option key={resource.label}>{resource.label}</option>
                        ))}
                      </optgroup>
                    ),
                  )}
                </select>
              </div>

              {logoutError && (
                <p
                  role="alert"
                  className="mb-4 rounded-xl bg-red-50 p-4 text-sm text-red-700 lg:hidden"
                >
                  {logoutError}
                </p>
              )}

              {activePage.dashboard ? (
                <OverviewDashboard user={user} />
              ) : activePage.actions ? (
                <ResourceWorkspace
                  key={activePage.pageLabel}
                  pageLabel={activePage.pageLabel}
                  resources={activePageResources}
                  ownerId={user.id}
                />
              ) : null}
            </div>
          </section>
        </div>
      </main>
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
