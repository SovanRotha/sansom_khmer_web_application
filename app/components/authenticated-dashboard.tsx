"use client";

import { useState } from "react";
import { ApiError, authApi, type User } from "@/lib/api";
import { ResourceNavigation, type ResourceOption } from "./resource-navigation";
import { ResourceTable } from "./resource-table";

type ResourceDefinition = ResourceOption & {
  load: () => Promise<Record<string, unknown>[]>;
};

type AuthenticatedDashboardProps = {
  user: User;
  resources: ResourceDefinition[];
  onLogout: () => void;
};

export function AuthenticatedDashboard({
  user,
  resources,
  onLogout,
}: AuthenticatedDashboardProps) {
  const [activeResource, setActiveResource] = useState(resources[0]);
  const [logoutError, setLogoutError] = useState<string | null>(null);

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
    <main className="min-h-screen bg-slate-50">
      <div className="flex min-h-screen">
        <aside className="fixed inset-y-0 left-0 hidden w-72 overflow-y-auto border-r border-slate-200 bg-white p-5 lg:block">
          <div className="mb-8">
            <p className="text-xs font-semibold uppercase tracking-[0.24em] text-emerald-600">
              Sansom
            </p>
            <h1 className="mt-2 text-xl font-semibold text-slate-950">
              Finance workspace
            </h1>
          </div>
          <ResourceNavigation
            resources={resources}
            activeLabel={activeResource.label}
            onSelect={(resource) =>
              setActiveResource(
                resources.find((item) => item.label === resource.label) ??
                  resources[0],
              )
            }
          />
        </aside>

        <section className="w-full lg:ml-72">
          <header className="sticky top-0 z-10 flex items-center justify-between border-b border-slate-200 bg-white/90 px-5 py-4 backdrop-blur lg:px-8">
            <div>
              <p className="text-xs text-slate-500">Signed in as</p>
              <p className="text-sm font-semibold text-slate-950">{user.email}</p>
            </div>
            <button
              type="button"
              onClick={() => void logout()}
              className="rounded-lg border border-slate-200 px-3 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
            >
              Sign out
            </button>
          </header>

          <div className="p-5 lg:p-8">
            <div className="mb-6 lg:hidden">
              <label className="mb-2 block text-xs font-semibold uppercase tracking-wide text-slate-500">
                Resource
              </label>
              <select
                value={activeResource.label}
                onChange={(event) =>
                  setActiveResource(
                    resources.find(
                      (resource) => resource.label === event.target.value,
                    ) ?? resources[0],
                  )
                }
                className="w-full rounded-xl border border-slate-200 bg-white px-3 py-3 text-sm"
              >
                {resources.map((resource) => (
                  <option key={resource.label}>{resource.label}</option>
                ))}
              </select>
            </div>

            {logoutError && (
              <p
                role="alert"
                className="mb-4 rounded-xl bg-red-50 p-4 text-sm text-red-700"
              >
                {logoutError}
              </p>
            )}

            <ResourceTable
              key={activeResource.label}
              title={activeResource.label}
              load={activeResource.load}
            />
          </div>
        </section>
      </div>
    </main>
  );
}
