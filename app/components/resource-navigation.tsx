"use client";

import { useT } from "@/lib/i18n";
import { pageTint } from "@/lib/tints";

export type ResourceOption = {
  label: string;
  group: string;
};

type ResourceNavigationProps = {
  resources: ResourceOption[];
  activeLabel: string;
  /** Shows icons only; names stay available to screen readers and as tips. */
  collapsed?: boolean;
  onSelect: (resource: ResourceOption) => void;
};

/** The line icon for each page, drawn on a 24 by 24 grid. */
export const pageIcons: Record<string, string> = {
  Dashboard: "M3 10.5 12 3l9 7.5M5.5 9v11h13V9M9 20v-6h6v6",
  Notifications: "M18 8a6 6 0 0 0-12 0c0 7-3 7-3 9h18c0-2-3-2-3-9M10 21h4",
  "Currencies & rates": "M12 3v18m5-14.5c-.8-1-2.1-1.5-4-1.5-2.2 0-4 1.2-4 3s1.8 3 4 3 4 1.2 4 3-1.8 3-4 3c-1.9 0-3.2-.5-4-1.5",
  Accounts: "M3 7.5h18v13H3zM3 11h18M7 16h4M6 4h12",
  "Categories & tags": "M20 13 13 20l-9-9V4h7zM8 8h.01",
  Transactions: "M4 7h16M4 12h16M4 17h10M7 4 4 7l3 3M17 14l3 3-3 3",
  Imports: "M12 3v12m-5-5 5 5 5-5M4 17v4h16v-4",
  Budgets: "M4 20V10m5 10V4m6 16v-7m5 7V7M2 20h20",
  "Savings goals": "M12 21s-8-4.5-8-11a4.5 4.5 0 0 1 8-2.8A4.5 4.5 0 0 1 20 10c0 6.5-8 11-8 11ZM12 9v5m-2.5-2.5h5",
  Bills: "M6 3h12v18l-3-2-3 2-3-2-3 2zM9 8h6m-6 4h6",
  "AI Assistant": "M12 3v2m0 14v2m9-9h-2M5 12H3m15.4-6.4-1.4 1.4M7 17l-1.4 1.4m12.8 0L17 17M7 7 5.6 5.6M16 12a4 4 0 1 1-8 0 4 4 0 0 1 8 0Z",
  "AI Insights": "M4 19V5m0 14h16M8 15l3-4 3 2 5-7",
  "Currency Comparison": "M7 4 3 8l4 4M3 8h14M17 12l4 4-4 4M21 16H7",
  Feedback: "M4 5h16v11H9l-5 4zM8 9h8M8 12h5",
  Rentals: "M3 21h18M5 21V8l7-5 7 5v13M9 21v-5h6v5M9 11h.01M15 11h.01",
};

/** A page without its own icon gets a plain page. */
export const FALLBACK_PAGE_ICON = "M4 5h16v14H4zM8 9h8M8 13h8M8 17h4";

export function ResourceNavigation({
  resources,
  activeLabel,
  collapsed = false,
  onSelect,
}: ResourceNavigationProps) {
  const t = useT();
  const dashboardResources = resources.filter(
    (resource) => resource.label === "Dashboard",
  );
  const groups = Array.from(
    new Set(
      resources
        .filter((resource) => resource.label !== "Dashboard" && resource.label !== "Notifications" && resource.label !== "AI Assistant")
        .map((resource) => resource.group),
    ),
  ).map((group) => ({
    name: group,
    resources: resources.filter(
      (resource) => resource.group === group && resource.label !== "Dashboard" && resource.label !== "Notifications" && resource.label !== "AI Assistant",
    ),
  }));


  return (
    <nav aria-label={t("Main navigation")} className="space-y-4">
      {dashboardResources.length > 0 && (
        <div className={collapsed ? "" : "border-b border-slate-100 pb-4"}>
          {dashboardResources.map((resource) => (
            <NavigationButton
              key={resource.label}
              resource={resource}
              active={activeLabel === resource.label}
              iconPath={pageIcons[resource.label]}
              collapsed={collapsed}
              onSelect={onSelect}
            />
          ))}
        </div>
      )}
      {groups.map((group) => (
        <section key={group.name} aria-label={t(group.name)}>
          {collapsed ? (
            <div aria-hidden="true" className="mx-auto mb-4 h-px w-8 bg-slate-200" />
          ) : (
            <p className="mb-2 whitespace-nowrap px-3 text-xs font-bold uppercase tracking-[0.17em] text-slate-400">
              {t(group.name)}
            </p>
          )}
          <div className="space-y-0.5">
            {group.resources.map((resource) => (
              <NavigationButton
                key={resource.label}
                resource={resource}
                active={activeLabel === resource.label}
                iconPath={pageIcons[resource.label]}
                collapsed={collapsed}
              onSelect={onSelect}
              />
            ))}
          </div>
        </section>
      ))}
    </nav>
  );
}

function NavigationButton({
  resource,
  active,
  iconPath,
  collapsed,
  onSelect,
}: {
  resource: ResourceOption;
  active: boolean;
  iconPath?: string;
  collapsed: boolean;
  onSelect: (resource: ResourceOption) => void;
}) {
  const t = useT();
  return (
    <button
      type="button"
      onClick={() => onSelect(resource)}
      aria-current={active ? "page" : undefined}
      data-sidebar-tip={t(resource.label)}
      data-tint={pageTint(resource.label)}
      className={`group relative flex min-h-11 w-full items-center gap-3 rounded-xl px-3 py-2 text-left text-base transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-orange-300 focus-visible:ring-offset-1 ${collapsed ? "justify-center" : ""} ${
        active
          ? "bg-orange-50 font-semibold text-orange-800 ring-1 ring-inset ring-orange-100 before:absolute before:inset-y-2 before:left-0 before:w-0.5 before:rounded-full before:bg-orange-500"
          : "text-slate-600 hover:bg-slate-50 hover:text-slate-950"
      }`}
    >
      <svg
        aria-hidden="true"
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.7"
        strokeLinecap="round"
        strokeLinejoin="round"
        className={`tint-icon size-[18px] shrink-0 ${active ? "text-orange-600" : "text-slate-400 group-hover:text-slate-600"}`}
      >
        <path d={iconPath ?? FALLBACK_PAGE_ICON} />
      </svg>
      <span className={collapsed ? "sr-only" : "min-w-0 flex-1 truncate"}>{t(resource.label)}</span>
    </button>
  );
}
