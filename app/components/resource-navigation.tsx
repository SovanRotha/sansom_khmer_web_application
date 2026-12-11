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
  const groups = Array.from(new Set(resources.map((resource) => resource.group))).map(
    (group) => ({
      name: group,
      resources: resources.filter((resource) => resource.group === group),
    }),
  );

  return (
    <nav className="space-y-6">
      {groups.map((group) => (
        <div key={group.name}>
          <p className="mb-2 px-3 text-xs font-semibold uppercase tracking-wide text-slate-400">
            {group.name}
          </p>
          <div className="space-y-1">
            {group.resources.map((resource) => (
              <button
                key={resource.label}
                type="button"
                onClick={() => onSelect(resource)}
                className={`w-full rounded-lg px-3 py-2 text-left text-sm transition ${
                  activeLabel === resource.label
                    ? "bg-emerald-50 font-semibold text-emerald-700"
                    : "text-slate-600 hover:bg-slate-50"
                }`}
              >
                {resource.label}
              </button>
            ))}
          </div>
        </div>
      ))}
    </nav>
  );
}
