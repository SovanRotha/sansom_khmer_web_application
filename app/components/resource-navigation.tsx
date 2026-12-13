"use client";

export type ResourceOption = {
  label: string;
  group: string;
};

type ResourceNavigationProps = {
  resources: ResourceOption[];
  activeLabel: string;
  onSelect: (resource: ResourceOption) => void;
};

export function ResourceNavigation({
  resources,
  activeLabel,
  onSelect,
}: ResourceNavigationProps) {
  const dashboardResources = resources.filter(
    (resource) => resource.label === "Dashboard",
  );
  const groups = Array.from(
    new Set(
      resources
        .filter((resource) => resource.label !== "Dashboard")
        .map((resource) => resource.group),
    ),
  ).map((group) => ({
    name: group,
    resources: resources.filter(
      (resource) => resource.group === group && resource.label !== "Dashboard",
    ),
  }));

  const iconPaths: Record<string, string> = {
    Dashboard: "M3 10.5 12 3l9 7.5M5.5 9v11h13V9M9 20v-6h6v6",
    "Currencies & rates": "M12 3v18m5-14.5c-.8-1-2.1-1.5-4-1.5-2.2 0-4 1.2-4 3s1.8 3 4 3 4 1.2 4 3-1.8 3-4 3c-1.9 0-3.2-.5-4-1.5",
    Accounts: "M3 7.5h18v13H3zM3 11h18M7 16h4M6 4h12",
    "Categories & tags": "M20 13 13 20l-9-9V4h7zM8 8h.01",
    Transactions: "M4 7h16M4 12h16M4 17h10M7 4 4 7l3 3M17 14l3 3-3 3",
    Imports: "M12 3v12m-5-5 5 5 5-5M4 17v4h16v-4",
    Budgets: "M4 20V10m5 10V4m6 16v-7m5 7V7M2 20h20",
    "Savings goals": "M12 21s-8-4.5-8-11a4.5 4.5 0 0 1 8-2.8A4.5 4.5 0 0 1 20 10c0 6.5-8 11-8 11ZM12 9v5m-2.5-2.5h5",
    Bills: "M6 3h12v18l-3-2-3 2-3-2-3 2zM9 8h6m-6 4h6",
  };

  return (
    <nav aria-label="Main navigation" className="space-y-4">
      {dashboardResources.length > 0 && (
        <div className="border-b border-slate-100 pb-4">
          {dashboardResources.map((resource) => (
            <NavigationButton
              key={resource.label}
              resource={resource}
              active={activeLabel === resource.label}
              iconPath={iconPaths[resource.label]}
              onSelect={onSelect}
            />
          ))}
        </div>
      )}
      {groups.map((group) => (
        <section key={group.name} aria-label={group.name}>
          <p className="mb-2 px-3 text-xs font-bold uppercase tracking-[0.17em] text-slate-400">
            {group.name}
          </p>
          <div className="space-y-0.5">
            {group.resources.map((resource) => (
              <NavigationButton
                key={resource.label}
                resource={resource}
                active={activeLabel === resource.label}
                iconPath={iconPaths[resource.label]}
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
  onSelect,
}: {
  resource: ResourceOption;
  active: boolean;
  iconPath?: string;
  onSelect: (resource: ResourceOption) => void;
}) {
  return (
    <button
      type="button"
      onClick={() => onSelect(resource)}
      aria-current={active ? "page" : undefined}
      className={`group relative flex min-h-11 w-full items-center gap-3 rounded-xl px-3 py-2 text-left text-base transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-orange-300 focus-visible:ring-offset-1 ${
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
        className={`size-[18px] shrink-0 ${active ? "text-orange-600" : "text-slate-400 group-hover:text-slate-600"}`}
      >
        <path d={iconPath ?? "M4 5h16v14H4zM8 9h8M8 13h8M8 17h4"} />
      </svg>
      <span className="min-w-0 flex-1 truncate">{resource.label}</span>
    </button>
  );
}
