"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";
import { FALLBACK_PAGE_ICON, pageIcons, type ResourceOption } from "./resource-navigation";
import { useT } from "@/lib/i18n";
import { pageTint, type Tint } from "@/lib/tints";

/** The pages people open most, always one tap away at the bottom of a phone. */
const TABS: { label: string; short: string }[] = [
  { label: "Dashboard", short: "Home" },
  { label: "Transactions", short: "Transactions" },
  { label: "Budgets", short: "Budgets" },
  { label: "Savings goals", short: "Goals" },
];

const MORE_ICON = "M4 4h6v6H4zM14 4h6v6h-6zM4 14h6v6H4zM14 14h6v6h-6z";

const focusRing = "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-orange-300";

type Group = { group: string; resources: ResourceOption[] };

function PageIcon({ path, className }: { path: string; className: string }) {
  return (
    <svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" className={className}>
      <path d={path} />
    </svg>
  );
}

/** Phones and tablets: a bar of the main pages at the bottom, with every other page behind "More". */
/** `footer` sits under the pages in "More": the settings that do not fit in a phone's header. */
export function MobileNavigation({ groups, activeLabel, onSelect, footer }: { groups: Group[]; activeLabel: string; onSelect: (label: string) => void; footer?: ReactNode }) {
  const t = useT();
  const [moreOpen, setMoreOpen] = useState(false);
  const available = new Set(groups.flatMap((group) => group.resources.map((resource) => resource.label)));
  const tabs = TABS.filter((tab) => available.has(tab.label));
  const onTab = tabs.some((tab) => tab.label === activeLabel);

  return (
    <>
      <nav aria-label={t("Main pages")} className="fixed inset-x-0 bottom-0 z-20 border-t border-slate-200/80 bg-surface/95 pb-[env(safe-area-inset-bottom)] shadow-[0_-10px_30px_-22px_rgba(15,23,42,0.45)] backdrop-blur-md lg:hidden">
        <div className="mx-auto grid max-w-xl px-1" style={{ gridTemplateColumns: `repeat(${tabs.length + 1}, minmax(0, 1fr))` }}>
          {tabs.map((tab) => (
            <TabButton key={tab.label} label={t(tab.short)} name={t(tab.label)} icon={pageIcons[tab.label] ?? FALLBACK_PAGE_ICON} tint={pageTint(tab.label)} active={activeLabel === tab.label} onPress={() => onSelect(tab.label)} />
          ))}
          <TabButton
            label={t("More")}
            name={onTab ? t("More pages") : t("More pages, now on {page}", { page: t(activeLabel) })}
            icon={MORE_ICON}
            tint="lilac"
            active={!onTab}
            expanded={moreOpen}
            onPress={() => setMoreOpen(true)}
          />
        </div>
      </nav>
      {moreOpen && (
        <AllPagesSheet
          groups={groups}
          activeLabel={activeLabel}
          footer={footer}
          onClose={() => setMoreOpen(false)}
          onSelect={(label) => {
            setMoreOpen(false);
            onSelect(label);
          }}
        />
      )}
    </>
  );
}

function TabButton({ label, name, icon, tint, active, expanded, onPress }: { label: string; name: string; icon: string; tint: Tint; active: boolean; expanded?: boolean; onPress: () => void }) {
  return (
    <button
      type="button"
      onClick={onPress}
      aria-label={name === label ? undefined : name}
      aria-current={active && expanded === undefined ? "page" : undefined}
      aria-haspopup={expanded === undefined ? undefined : "dialog"}
      data-tint={tint}
      data-active={active || undefined}
      className={`group flex min-h-16 min-w-0 flex-col items-center justify-center gap-1 rounded-2xl px-0.5 pb-1.5 pt-2 ${focusRing} focus-visible:ring-inset`}
    >
      <span className={`tab-pill tint-icon flex h-8 w-14 max-w-full items-center justify-center rounded-full transition-colors duration-200 motion-reduce:transition-none ${active ? "bg-orange-500 text-white shadow-[0_6px_14px_-8px_rgba(234,88,12,0.9)]" : "text-slate-500 group-hover:bg-slate-100 group-hover:text-slate-700"}`}>
        <PageIcon path={icon} className="size-[21px]" />
      </span>
      <span className={`tab-label w-full truncate text-center text-[11px] leading-4 tracking-tight max-[359px]:text-[10px] max-[359px]:tracking-tighter ${active ? "font-bold text-orange-700" : "font-medium text-slate-500"}`}>{label}</span>
    </button>
  );
}

function AllPagesSheet({ groups, activeLabel, onClose, onSelect, footer }: { groups: Group[]; activeLabel: string; onClose: () => void; onSelect: (label: string) => void; footer?: ReactNode }) {
  const t = useT();
  const ref = useRef<HTMLDialogElement>(null);

  useEffect(() => {
    const dialog = ref.current;
    if (dialog && !dialog.open) dialog.showModal();
    return () => dialog?.close();
  }, []);

  return (
    <dialog
      ref={ref}
      aria-labelledby="all-pages-title"
      onCancel={(event) => {
        event.preventDefault();
        onClose();
      }}
      onClick={(event) => event.target === ref.current && onClose()}
      className="fixed inset-x-0 bottom-0 top-auto m-0 max-h-[85dvh] w-full max-w-none overflow-y-auto rounded-t-[28px] bg-surface p-0 text-slate-900 shadow-2xl backdrop:bg-slate-950/45 backdrop:backdrop-blur-[2px] transition-transform duration-300 ease-out starting:open:translate-y-full motion-reduce:transition-none lg:hidden"
    >
      <div className="mx-auto max-w-xl px-4 pb-[calc(1.25rem+env(safe-area-inset-bottom))] pt-2.5">
        <span aria-hidden="true" className="mx-auto block h-1.5 w-10 rounded-full bg-slate-200" />
        <div className="mt-3 flex items-center justify-between gap-3">
          <div>
            <h2 id="all-pages-title" className="text-lg font-semibold tracking-tight text-slate-950">{t("All pages")}</h2>
            <p className="text-sm text-slate-500">{t("You are on")} <b className="font-semibold text-slate-700">{t(activeLabel)}</b></p>
          </div>
          <button type="button" aria-label={t("Close")} onClick={onClose} className={`flex size-11 items-center justify-center rounded-full bg-slate-100 text-slate-600 transition hover:bg-slate-200 ${focusRing}`}>
            <PageIcon path="m6 6 12 12M18 6 6 18" className="size-5" />
          </button>
        </div>
        <nav aria-label={t("All pages")} className="mt-4">
          <ul className="grid grid-cols-3 gap-2 sm:grid-cols-4">
            {groups.flatMap((group) => group.resources).map((resource) => {
              const active = resource.label === activeLabel;
              return (
                <li key={resource.label}>
                  <button
                    type="button"
                    aria-current={active ? "page" : undefined}
                    data-tint={pageTint(resource.label)}
                    onClick={() => onSelect(resource.label)}
                    className={`flex h-full min-h-[92px] w-full flex-col items-center justify-center gap-2 rounded-2xl border px-2 py-3 text-center transition active:scale-[0.97] motion-reduce:transition-none ${focusRing} ${active ? "border-orange-200 bg-orange-50" : "border-slate-200 bg-surface hover:border-orange-200 hover:bg-orange-50/50"}`}
                  >
                    <span className={`tint-tile flex size-11 items-center justify-center rounded-xl ${active ? "bg-orange-500 text-white" : "bg-slate-100 text-slate-600"}`}>
                      <PageIcon path={pageIcons[resource.label] ?? FALLBACK_PAGE_ICON} className="size-[22px]" />
                    </span>
                    <span className={`text-xs leading-tight ${active ? "font-bold text-orange-700" : "font-medium text-slate-700"}`}>{t(resource.label)}</span>
                  </button>
                </li>
              );
            })}
          </ul>
        </nav>
        {footer}
      </div>
    </dialog>
  );
}
