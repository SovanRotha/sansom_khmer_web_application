"use client";

import { useEffect, useMemo, useRef, useState, type FormEvent, type ReactNode } from "react";
import {
  ApiError,
  currenciesApi,
  financialAccountsApi,
  rentalBillsApi,
  rentalExpensesApi,
  rentalPaymentsApi,
  rentalPropertiesApi,
  rentalRoomsApi,
  rentalSummaryApi,
  rentalTenantsApi,
  type Currency,
  type FinancialAccount,
  type RentalBill,
  type RentalBillInput,
  type RentalBillPreview,
  type RentalExpense,
  type RentalExpenseCategory,
  type RentalFee,
  type RentalMeter,
  type RentalPayment,
  type RentalProperty,
  type RentalRoom,
  type RentalSummary,
  type RentalTenant,
} from "@/lib/api";
import { useCachedState } from "@/lib/page-cache";
import { useT } from "@/lib/i18n";
import { formatDate } from "@/lib/language";
import { COST_CATEGORIES, money, signedMoney, WHOLE_CURRENCIES } from "@/lib/rental-format";
import { drawBillImage, shrinkPicture, type BillImageInput, type BillImageRow } from "@/lib/rental-bill-image";
import { SkeletonList } from "./motion";
import { Icon } from "./line-icons";
import { RentalReport } from "./rental-report";
import { PandaEmpty } from "./panda";

const METERS: { meter: RentalMeter; label: string; unit: string; icon: string }[] = [
  { meter: "electricity", label: "Electricity", unit: "kWh", icon: "⚡" },
  { meter: "water", label: "Water", unit: "m³", icon: "💧" },
];

const fieldClass =
  "mt-1.5 w-full rounded-xl border border-slate-200 bg-surface px-3.5 py-2.5 text-base placeholder:text-sm placeholder:text-slate-400 outline-none transition focus:border-orange-400 focus:ring-2 focus:ring-orange-100";
const labelClass = "block text-sm font-medium text-slate-700";
const primaryButton =
  "rounded-xl bg-orange-500 px-5 py-2.5 text-sm font-semibold text-white transition hover:bg-orange-600 disabled:cursor-not-allowed disabled:opacity-60";
const secondaryButton =
  "rounded-xl border border-slate-200 bg-surface px-3.5 py-2 text-sm font-semibold text-slate-700 transition hover:bg-slate-50 disabled:opacity-60";

type Data = {
  properties: RentalProperty[];
  bills: RentalBill[];
  /** Bills from months before the one shown that are not fully paid yet. */
  earlier?: RentalBill[];
  /** The month's costs of every property, and each property's profit. */
  expenses?: RentalExpense[];
  summary?: RentalSummary[];
  accounts: FinancialAccount[];
  currencies: Currency[];
};

type Dialog =
  | { kind: "property"; property?: RentalProperty }
  | { kind: "meters"; property: RentalProperty }
  | { kind: "costs"; property: RentalProperty }
  | { kind: "room"; property: RentalProperty; room?: RentalRoom }
  | { kind: "tenant"; property: RentalProperty; room: RentalRoom; tenant?: RentalTenant }
  | { kind: "bill"; property: RentalProperty; room: RentalRoom; bill?: RentalBill };

function pad(value: number): string {
  return String(value).padStart(2, "0");
}

function today(): string {
  const now = new Date();
  return `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`;
}

function thisMonth(): string {
  return today().slice(0, 7);
}

function shiftMonth(period: string, months: number): string {
  const [year, month] = period.split("-").map(Number);
  const date = new Date(year, month - 1 + months, 1);
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}`;
}

function monthName(period: string): string {
  const [year, month] = period.split("-").map(Number);
  return formatDate(new Date(year, month - 1, 1), { month: "long", year: "numeric" });
}

/** A date from the server, which may carry a time, as yyyy-mm-dd. */
function day(value: string | null | undefined): string {
  return value ? value.slice(0, 10) : "";
}

function shortDate(value: string): string {
  const [year, month, date] = day(value).split("-").map(Number);
  return formatDate(new Date(year, month - 1, date), { day: "numeric", month: "short" });
}

/** The room's own price, or else the property's, as the server works it out. */
function rateOf(room: RentalRoom, property: RentalProperty, meter: RentalMeter): string | null {
  return room[`${meter}_rate`] ?? property[`${meter}_rate`];
}

function errorText(caught: unknown, fallback: string): string {
  if (caught instanceof ApiError) {
    const messages = Object.values(caught.errors ?? {}).flat();
    return messages.length ? messages.join(" ") : caught.message;
  }
  return fallback;
}

function numberOrNull(value: FormDataEntryValue | null): number | null {
  const text = String(value ?? "").trim();
  return text === "" ? null : Number(text);
}

export function RentalsPage() {
  const t = useT();
  const [period, setPeriod] = useCachedState<string>("rentals:period", thisMonth());
  const [data, setData] = useCachedState<Data | null>("rentals", null);
  const [loading, setLoading] = useState(data === null);
  const [error, setError] = useState<string | null>(null);
  const [dialog, setDialog] = useState<Dialog | null>(null);
  const [view, setView] = useCachedState<"month" | "report">("rentals:view", "month");
  // Goes up after a change, to load everything again.
  const [version, setVersion] = useState(0);
  const load = () => setVersion((current) => current + 1);

  useEffect(() => {
    let cancelled = false;
    Promise.all([
      rentalPropertiesApi.list(),
      rentalBillsApi.forMonth(period),
      rentalBillsApi.owedBefore(period),
      rentalExpensesApi.forMonth(period),
      rentalSummaryApi.forMonth(period),
      financialAccountsApi.list(),
      currenciesApi.list(),
    ])
      .then(([properties, bills, earlier, expenses, summary, accounts, currencies]) => {
        if (cancelled) return;
        setData({ properties, bills, earlier, expenses, summary, accounts, currencies });
        setError(null);
      })
      .catch((caught) => { if (!cancelled) setError(errorText(caught, "Unable to load your rentals.")); })
      .finally(() => { if (!cancelled) setLoading(false); });
    return () => { cancelled = true; };
  }, [period, version, setData]);

  const currencyById = useMemo(
    () => new Map((data?.currencies ?? []).map((currency) => [currency.id, currency])),
    [data?.currencies],
  );
  const billByRoom = useMemo(
    () => new Map((data?.bills ?? []).map((bill) => [bill.room_id, bill])),
    [data?.bills],
  );
  const earlierByRoom = useMemo(() => {
    const byRoom = new Map<number, RentalBill[]>();
    (data?.earlier ?? []).forEach((bill) => byRoom.set(bill.room_id, [...(byRoom.get(bill.room_id) ?? []), bill]));
    return byRoom;
  }, [data?.earlier]);

  function saved() {
    setDialog(null);
    load();
  }

  const properties = data?.properties ?? [];

  return (
    <section className="mx-auto max-w-[1200px] space-y-6">
      <header className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-slate-950">{t("Rentals")}</h1>
          <p className="mt-1 text-sm text-slate-500">{t("Rooms you rent out, their monthly bills and who has paid.")}</p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {view === "month" && (
            <div className="flex items-center rounded-xl border border-slate-200 bg-surface">
              <button type="button" aria-label={t("Previous month")} onClick={() => setPeriod(shiftMonth(period, -1))} className="px-3 py-2 text-slate-500 hover:text-slate-900">‹</button>
              <span className="min-w-36 text-center text-sm font-semibold text-slate-800">{monthName(period)}</span>
              <button type="button" aria-label={t("Next month")} onClick={() => setPeriod(shiftMonth(period, 1))} className="px-3 py-2 text-slate-500 hover:text-slate-900">›</button>
            </div>
          )}
          <button type="button" onClick={() => setDialog({ kind: "property" })} className={primaryButton}>
            {t("Add property")}
          </button>
        </div>
      </header>

      {properties.length > 0 && <ViewTabs view={view} onChange={setView} />}

      {error && <p role="alert" className="rounded-xl bg-red-50 px-4 py-3 text-sm text-red-700">{t(error)}</p>}

      {loading && !data ? (
        <div className="rounded-2xl border border-slate-200 bg-surface"><SkeletonList rows={4} label={t("Loading your rentals")} /></div>
      ) : properties.length === 0 ? (
        <div className="rounded-2xl border border-slate-200 bg-surface">
          <PandaEmpty title={t("No properties yet")}>
            {t("Add a building or house, its rooms and tenants. Sansom then works out each month's bill from the meter readings.")}
          </PandaEmpty>
          <div className="pb-8 text-center">
            <button type="button" onClick={() => setDialog({ kind: "property" })} className={primaryButton}>{t("Add your first property")}</button>
          </div>
        </div>
      ) : view === "report" ? (
        <RentalReport
          properties={properties}
          currencyById={currencyById}
          onOpenMonth={(month) => {
            setPeriod(month);
            setView("month");
          }}
        />
      ) : (
        <>
          <MonthSummary properties={properties} bills={data?.bills ?? []} earlier={data?.earlier ?? []} summary={data?.summary ?? []} currencyById={currencyById} />
          {properties.map((property) => (
            <PropertyCard
              key={property.id}
              property={property}
              billByRoom={billByRoom}
              earlierByRoom={earlierByRoom}
              currencyById={currencyById}
              onEdit={() => setDialog({ kind: "property", property })}
              summary={data?.summary?.find((item) => item.property_id === property.id)}
              costCount={(data?.expenses ?? []).filter((expense) => expense.property_id === property.id).length}
              onMeterDay={() => setDialog({ kind: "meters", property })}
              onCosts={() => setDialog({ kind: "costs", property })}
              onAddRoom={() => setDialog({ kind: "room", property })}
              onEditRoom={(room) => setDialog({ kind: "room", property, room })}
              onTenant={(room, tenant) => setDialog({ kind: "tenant", property, room, tenant })}
              onBill={(room, bill) => setDialog({ kind: "bill", property, room, bill })}
            />
          ))}
        </>
      )}

      {dialog?.kind === "property" && data && (
        <PropertyDialog property={dialog.property} data={data} onClose={() => setDialog(null)} onSaved={saved} />
      )}
      {dialog?.kind === "costs" && data && (
        <CostsDialog
          property={dialog.property}
          period={period}
          data={data}
          currencyById={currencyById}
          summary={data.summary?.find((item) => item.property_id === dialog.property.id)}
          onClose={() => setDialog(null)}
          onChanged={load}
        />
      )}
      {dialog?.kind === "meters" && (
        <MeterDayDialog property={dialog.property} period={period} billByRoom={billByRoom} currencyById={currencyById} onClose={() => setDialog(null)} onSaved={saved} />
      )}
      {dialog?.kind === "room" && (
        <RoomDialog property={dialog.property} room={dialog.room} currency={currencyById.get(dialog.property.currency_id)} onClose={() => setDialog(null)} onSaved={saved} />
      )}
      {dialog?.kind === "tenant" && (
        <TenantDialog room={dialog.room} tenant={dialog.tenant} currency={currencyById.get(dialog.property.currency_id)} onClose={() => setDialog(null)} onSaved={saved} />
      )}
      {dialog?.kind === "bill" && data && (
        <BillDialog
          property={dialog.property}
          room={dialog.room}
          bill={dialog.bill}
          period={period}
          data={data}
          currencyById={currencyById}
          onClose={() => setDialog(null)}
          onChanged={load}
          onSaved={saved}
        />
      )}
    </section>
  );
}

const VIEW_TABS = [
  {
    view: "month",
    label: "This month",
    hint: "Bills, payments and meters",
    icon: "calendar",
    idle: "bg-orange-50 text-orange-600",
    active: "bg-orange-500 text-white",
    ring: "border-orange-300 ring-orange-200",
  },
  {
    view: "report",
    label: "Year report",
    hint: "Income, costs and profit",
    icon: "chart",
    idle: "bg-emerald-50 text-emerald-600",
    active: "bg-emerald-600 text-white",
    ring: "border-emerald-300 ring-emerald-200",
  },
] as const;

/** The two ways to see rentals, as big tabs with an icon each so the year report is easy to find. */
function ViewTabs({ view, onChange }: { view: "month" | "report"; onChange: (view: "month" | "report") => void }) {
  const t = useT();
  return (
    <div role="group" aria-label={t("Rentals view")} className="grid grid-cols-2 gap-3 sm:max-w-xl">
      {VIEW_TABS.map((tab) => {
        const selected = view === tab.view;
        return (
          <button
            key={tab.view}
            type="button"
            aria-pressed={selected}
            onClick={() => onChange(tab.view)}
            className={`group flex min-w-0 items-center gap-3 rounded-2xl border p-3 text-left transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-orange-400 sm:p-3.5 ${
              selected
                ? `bg-surface shadow-md ring-2 ${tab.ring}`
                : "border-slate-200 bg-surface/70 hover:-translate-y-0.5 hover:border-slate-300 hover:bg-surface hover:shadow-sm"
            }`}
          >
            <span className={`flex size-10 shrink-0 items-center justify-center rounded-xl transition sm:size-11 ${selected ? tab.active : tab.idle}`}>
              <Icon name={tab.icon} className="size-5" />
            </span>
            <span className="min-w-0">
              <span className={`block text-sm font-semibold sm:text-base ${selected ? "text-slate-950" : "text-slate-700"}`}>{t(tab.label)}</span>
              <span className="line-clamp-2 text-xs leading-snug text-slate-500">{t(tab.hint)}</span>
            </span>
          </button>
        );
      })}
    </div>
  );
}

/** What was billed, received and is still owed this month, and the deposits held, per currency. */
function MonthSummary({ properties, bills, earlier, summary, currencyById }: { properties: RentalProperty[]; bills: RentalBill[]; earlier: RentalBill[]; summary: RentalSummary[]; currencyById: Map<number, Currency> }) {
  const t = useT();
  const totals = new Map<number, { billed: number; paid: number; owed: number }>();
  bills.forEach((bill) => {
    const total = totals.get(bill.currency_id) ?? { billed: 0, paid: 0, owed: 0 };
    total.billed += Number(bill.total_amount);
    total.paid += bill.paid_amount;
    total.owed += bill.balance_due;
    totals.set(bill.currency_id, total);
  });
  const earlierOwed = new Map<number, number>();
  earlier.forEach((bill) => earlierOwed.set(bill.currency_id, (earlierOwed.get(bill.currency_id) ?? 0) + bill.balance_due));
  const profit = new Map<number, { profit: number; costs: number }>();
  summary.forEach((item) => {
    const total = profit.get(item.currency_id) ?? { profit: 0, costs: 0 };
    profit.set(item.currency_id, { profit: total.profit + item.profit, costs: total.costs + item.costs });
  });
  const deposits = new Map<number, number>();
  properties.forEach((property) =>
    property.rooms?.forEach((room) => {
      const amount = Number(room.current_tenant?.deposit_amount ?? 0);
      if (amount > 0) deposits.set(property.currency_id, (deposits.get(property.currency_id) ?? 0) + amount);
    }),
  );
  const rooms = properties.flatMap((property) => property.rooms ?? []);
  const rented = rooms.filter((room) => room.current_tenant).length;
  const unpaid = bills.filter((bill) => bill.status !== "paid").length + earlier.length;
  const list = (values: number[], currencyIds: number[]) =>
    currencyIds.length ? currencyIds.map((id, index) => money(values[index], currencyById.get(id))).join(" + ") : "—";
  const ids = [...totals.keys()];

  const tiles: { label: string; value: string; tone: string; note?: string; noteTone?: string }[] = [
    { label: "Billed", value: list(ids.map((id) => totals.get(id)!.billed), ids), tone: "text-slate-900" },
    { label: "Received", value: list(ids.map((id) => totals.get(id)!.paid), ids), tone: "text-emerald-700" },
    {
      label: "Still owed",
      value: list(ids.map((id) => totals.get(id)!.owed), ids),
      tone: "text-rose-700",
      note: earlierOwed.size ? t("+ {amount} from earlier months", { amount: list([...earlierOwed.values()], [...earlierOwed.keys()]) }) : undefined,
    },
    {
      label: "Profit",
      value: list([...profit.values()].map((item) => item.profit), [...profit.keys()]),
      tone: [...profit.values()].some((item) => item.profit < 0) ? "text-rose-700" : "text-emerald-700",
      note: [...profit.values()].some((item) => item.costs > 0)
        ? t("after {amount} of costs", { amount: list([...profit.values()].map((item) => item.costs), [...profit.keys()]) })
        : undefined,
      noteTone: "text-slate-500",
    },
    { label: "Deposits held", value: list([...deposits.values()], [...deposits.keys()]), tone: "text-slate-900" },
  ];

  return (
    <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
      {tiles.map((tile) => (
        <div key={tile.label} className="rounded-2xl border border-slate-200 bg-surface p-4 shadow-sm">
          <p className="text-sm text-slate-500">{t(tile.label)}</p>
          <p className={`mt-1 break-words text-xl font-semibold tracking-tight ${tile.tone}`}>{tile.value}</p>
          {tile.note && <p className={`mt-1 text-xs font-medium ${tile.noteTone ?? "text-rose-700"}`}>{tile.note}</p>}
        </div>
      ))}
      <p className="text-sm text-slate-500 sm:col-span-2 lg:col-span-5">
        {t("{rented} of {rooms} rooms rented · not fully paid: {unpaid}", { rented, rooms: rooms.length, unpaid })}
      </p>
    </div>
  );
}

function StatusPill({ bill }: { bill?: RentalBill }) {
  const t = useT();
  const styles = {
    none: ["No bill yet", "bg-slate-100 text-slate-600 ring-slate-200"],
    unpaid: ["Not paid", "bg-rose-50 text-rose-700 ring-rose-200"],
    partial: ["Partly paid", "bg-amber-50 text-amber-800 ring-amber-200"],
    paid: ["Paid", "bg-emerald-50 text-emerald-700 ring-emerald-200"],
  } as const;
  const [label, className] = styles[bill?.status ?? "none"];
  return <span className={`shrink-0 rounded-full px-2.5 py-0.5 text-xs font-semibold ring-1 ring-inset ${className}`}>{t(label)}</span>;
}

function PropertyCard({
  property,
  billByRoom,
  earlierByRoom,
  currencyById,
  summary,
  costCount,
  onEdit,
  onMeterDay,
  onCosts,
  onAddRoom,
  onEditRoom,
  onTenant,
  onBill,
}: {
  property: RentalProperty;
  billByRoom: Map<number, RentalBill>;
  earlierByRoom: Map<number, RentalBill[]>;
  currencyById: Map<number, Currency>;
  summary?: RentalSummary;
  costCount: number;
  onEdit: () => void;
  onMeterDay: () => void;
  onCosts: () => void;
  onAddRoom: () => void;
  onEditRoom: (room: RentalRoom) => void;
  onTenant: (room: RentalRoom, tenant?: RentalTenant) => void;
  onBill: (room: RentalRoom, bill?: RentalBill) => void;
}) {
  const t = useT();
  const currency = currencyById.get(property.currency_id);
  const utility = currencyById.get(property.utility_currency_id ?? property.currency_id);
  const prices = [
    property.electricity_rate !== null ? `⚡ ${money(Number(property.electricity_rate), utility)}/kWh` : null,
    property.water_rate !== null ? `💧 ${money(Number(property.water_rate), utility)}/m³` : null,
    ...(property.fees ?? []).map((fee) => `${fee.name} ${money(Number(fee.amount), currencyById.get(fee.currency_id))}`),
  ].filter(Boolean);

  return (
    <article className="rounded-2xl border border-slate-200 bg-surface shadow-sm">
      <div className="flex flex-wrap items-start justify-between gap-3 border-b border-slate-100 p-5">
        <div className="min-w-0">
          <h2 className="text-lg font-semibold text-slate-950">{property.name}</h2>
          {property.address && <p className="text-sm text-slate-500">{property.address}</p>}
          <p className="mt-1 text-sm text-slate-600">{prices.length ? prices.join(" · ") : t("No electricity or water prices yet")}</p>
        </div>
        <div className="flex flex-wrap gap-2">
          {(property.rooms ?? []).some((room) => room.current_tenant && !billByRoom.has(room.id)) && (
            <button type="button" onClick={onMeterDay} className={primaryButton}>⚡ {t("Read meters")}</button>
          )}
          <button type="button" onClick={onCosts} className={secondaryButton}>{t("Costs")}{costCount > 0 ? ` (${costCount})` : ""}</button>
          <button type="button" onClick={onEdit} className={secondaryButton}>{t("Edit")}</button>
          <button type="button" onClick={onAddRoom} className={secondaryButton}>{t("Add room")}</button>
        </div>
      </div>
      {summary && (property.rooms ?? []).length > 0 && <ProfitStrip summary={summary} currencyById={currencyById} onCosts={onCosts} />}
      {(property.rooms ?? []).length === 0 ? (
        <p className="p-5 text-sm text-slate-500">{t("No rooms yet. Add the rooms you rent out.")}</p>
      ) : (
        <ul className="divide-y divide-slate-100">
          {(property.rooms ?? []).map((room) => {
            const bill = billByRoom.get(room.id);
            const tenant = room.current_tenant ?? undefined;
            const earlier = earlierByRoom.get(room.id) ?? [];
            return (
              <li key={room.id} className="flex flex-wrap items-center gap-x-4 gap-y-2.5 px-5 py-3.5">
                <div className="min-w-0 flex-1 basis-56">
                  <button type="button" onClick={() => onEditRoom(room)} className="block text-left font-semibold text-slate-900 hover:text-orange-700">
                    {room.name}
                  </button>
                  <button type="button" onClick={() => onTenant(room, tenant)} className="block max-w-full truncate text-left text-sm">
                    {tenant ? (
                      <>
                        <span className="text-slate-700">{tenant.name}</span>
                        {tenant.phone && <span className="text-slate-500"> · {tenant.phone}</span>}
                      </>
                    ) : (
                      <span className="text-slate-400">{t("Empty · add tenant")}</span>
                    )}
                  </button>
                </div>
                <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
                  <span className="text-sm text-slate-600">{money(Number(room.rent_amount), currency)}</span>
                  <StatusPill bill={bill} />
                  {bill && bill.status !== "paid" && (
                    <span className="text-sm font-semibold text-rose-700">{money(bill.balance_due, currencyById.get(bill.currency_id))}</span>
                  )}
                  <button type="button" onClick={() => onBill(room, bill)} className={bill ? secondaryButton : primaryButton}>
                    {bill ? (bill.status === "paid" ? t("View bill") : t("Record payment")) : t("Make bill")}
                  </button>
                </div>
                {earlier.length > 0 && (
                  <div className="flex w-full flex-wrap gap-2">
                    {earlier.map((old) => (
                      <button
                        key={old.id}
                        type="button"
                        onClick={() => onBill(room, old)}
                        className="rounded-lg bg-rose-50 px-2.5 py-1 text-xs font-semibold text-rose-700 ring-1 ring-inset ring-rose-200 hover:bg-rose-100"
                      >
                        {t("{month}: {amount} still owed", { month: monthName(day(old.period).slice(0, 7)), amount: money(old.balance_due, currencyById.get(old.currency_id)) })} ›
                      </button>
                    ))}
                  </div>
                )}
              </li>
            );
          })}
        </ul>
      )}
    </article>
  );
}

/** The property's month in one line: rent billed, costs, profit, and what electricity and water earned or lost. */
function ProfitStrip({ summary, currencyById, onCosts }: { summary: RentalSummary; currencyById: Map<number, Currency>; onCosts: () => void }) {
  const t = useT();
  const currency = currencyById.get(summary.currency_id);
  const stats = [
    { label: t("Rent billed"), value: money(summary.billed, currency), tone: "text-slate-900" },
    { label: t("Costs"), value: money(summary.costs, currency), tone: "text-slate-900" },
    { label: t("Profit"), value: money(summary.profit, currency), tone: summary.profit < 0 ? "text-rose-700" : "text-emerald-700" },
  ];
  const utilities = METERS.map(({ meter, label, icon }) => ({ meter, label, icon, ...summary.utilities[meter] })).filter((item) => item.charged > 0 || item.cost !== null);

  return (
    <div className="flex flex-wrap items-center gap-x-6 gap-y-2 border-b border-slate-100 bg-slate-50/70 px-5 py-3">
      {stats.map((stat) => (
        <p key={stat.label} className="text-sm">
          <span className="text-slate-500">{stat.label} </span>
          <span className={`font-semibold ${stat.tone}`}>{stat.value}</span>
        </p>
      ))}
      {utilities.map((item) =>
        item.margin === null ? (
          <button key={item.meter} type="button" onClick={onCosts} className="rounded-lg bg-surface px-2.5 py-1 text-xs font-medium text-slate-600 ring-1 ring-inset ring-slate-200 hover:bg-slate-50">
            {item.icon} {t("Tenants paid {amount} · add what you paid to see the difference", { amount: money(item.charged, currency) })}
          </button>
        ) : (
          <span
            key={item.meter}
            title={t("Tenants paid {charged}, you paid {cost}", { charged: money(item.charged, currency), cost: money(item.cost ?? 0, currency) })}
            className={`rounded-lg px-2.5 py-1 text-xs font-semibold ring-1 ring-inset ${item.margin < 0 ? "bg-rose-50 text-rose-700 ring-rose-200" : "bg-emerald-50 text-emerald-700 ring-emerald-200"}`}
          >
            {item.icon} {t(item.label)} {signedMoney(item.margin, currency)}
            <span className="font-normal opacity-80"> · {t("tenants {charged}, you {cost}", { charged: money(item.charged, currency), cost: money(item.cost ?? 0, currency) })}</span>
          </span>
        ),
      )}
      {summary.missing_rate && <p className="w-full text-xs text-amber-700">{t("Some amounts are left out: add the exchange rate under Currencies & rates.")}</p>}
    </div>
  );
}

/** What the property cost this month: the EDC bill, water, repairs. Paid from an account, the money leaves it too. */
function CostsDialog({
  property,
  period,
  data,
  currencyById,
  summary,
  onClose,
  onChanged,
}: {
  property: RentalProperty;
  period: string;
  data: Data;
  currencyById: Map<number, Currency>;
  summary?: RentalSummary;
  onClose: () => void;
  onChanged: () => void;
}) {
  const t = useT();
  const costs = (data.expenses ?? []).filter((expense) => expense.property_id === property.id);
  const [category, setCategory] = useState<RentalExpenseCategory>("electricity");
  const utilityCurrency = property.utility_currency_id ?? property.currency_id;
  const [currencyId, setCurrencyId] = useState<number>(utilityCurrency);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [formKey, setFormKey] = useState(0);
  const currency = currencyById.get(property.currency_id);

  function pickCategory(next: RentalExpenseCategory) {
    setCategory(next);
    setCurrencyId(next === "electricity" || next === "water" ? utilityCurrency : property.currency_id);
  }

  async function add(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    setBusy(true);
    setError(null);
    try {
      await rentalExpensesApi.create({
        property_id: property.id,
        category,
        amount: Number(form.get("amount")),
        currency_id: currencyId,
        spent_on: String(form.get("spent_on")),
        period: String(form.get("period") || period),
        account_id: numberOrNull(form.get("account_id")),
        notes: String(form.get("notes") ?? "").trim() || null,
      });
      setFormKey((key) => key + 1);
      onChanged();
    } catch (caught) {
      setError(errorText(caught, "Could not save this cost."));
    } finally {
      setBusy(false);
    }
  }

  async function remove(cost: RentalExpense) {
    if (!window.confirm(t(cost.account_id ? "Delete this cost? Its money goes back into the account." : "Delete this cost?"))) return;
    setBusy(true);
    setError(null);
    try {
      await rentalExpensesApi.remove(cost.id);
      onChanged();
    } catch (caught) {
      setError(errorText(caught, "Could not delete this cost."));
    } finally {
      setBusy(false);
    }
  }

  return (
    <Modal title={`${property.name} · ${t("Costs")} · ${monthName(period)}`} onClose={onClose} busy={busy}>
      <div className="space-y-4">
        {summary && (
          <div className="grid grid-cols-3 gap-2 text-center">
            {[
              { label: t("Rent billed"), value: money(summary.billed, currency), tone: "text-slate-900" },
              { label: t("Costs"), value: money(summary.costs, currency), tone: "text-slate-900" },
              { label: t("Profit"), value: money(summary.profit, currency), tone: summary.profit < 0 ? "text-rose-700" : "text-emerald-700" },
            ].map((stat) => (
              <div key={stat.label} className="rounded-xl bg-slate-50 px-2 py-2.5">
                <p className="text-xs text-slate-500">{stat.label}</p>
                <p className={`mt-0.5 text-sm font-semibold ${stat.tone}`}>{stat.value}</p>
              </div>
            ))}
          </div>
        )}

        {costs.length === 0 ? (
          <p className="rounded-xl border border-dashed border-slate-200 px-4 py-6 text-center text-sm text-slate-500">
            {t("No costs for {month} yet. Add the EDC bill to see if electricity makes or loses money.", { month: monthName(period) })}
          </p>
        ) : (
          <ul className="divide-y divide-slate-100 rounded-xl border border-slate-200">
            {costs.map((cost) => {
              const kind = COST_CATEGORIES.find((item) => item.category === cost.category);
              return (
                <li key={cost.id} className="flex items-center justify-between gap-3 px-4 py-2.5 text-sm">
                  <span className="min-w-0">
                    <span className="font-medium text-slate-900">{kind?.icon} {t(kind?.label ?? cost.category)}</span>
                    <span className="block truncate text-xs text-slate-500">
                      {[shortDate(cost.spent_on), cost.account?.name ?? t("Not from an account"), cost.notes].filter(Boolean).join(" · ")}
                    </span>
                  </span>
                  <span className="flex shrink-0 items-center gap-3">
                    <span className="font-semibold text-slate-900">{money(Number(cost.amount), currencyById.get(cost.currency_id))}</span>
                    <button type="button" disabled={busy} aria-label={t("Delete cost")} onClick={() => remove(cost)} className="text-slate-400 hover:text-rose-600">✕</button>
                  </span>
                </li>
              );
            })}
          </ul>
        )}

        <form key={formKey} onSubmit={add} className="rounded-xl border border-orange-200 bg-orange-50/60 p-4">
          <h4 className="text-sm font-semibold text-slate-800">{t("Add a cost")}</h4>
          <div className="mt-3 flex flex-wrap gap-1.5" role="group" aria-label={t("Kind of cost")}>
            {COST_CATEGORIES.map((item) => (
              <button
                key={item.category}
                type="button"
                aria-pressed={category === item.category}
                onClick={() => pickCategory(item.category)}
                className={`rounded-lg px-2.5 py-1 text-xs font-semibold ring-1 ring-inset ${category === item.category ? "bg-orange-500 text-white ring-orange-500" : "bg-surface text-slate-700 ring-slate-200 hover:bg-slate-50"}`}
              >
                {item.icon} {t(item.label)}
              </button>
            ))}
          </div>
          <div className="mt-3 grid gap-3 sm:grid-cols-[minmax(0,1.3fr)_minmax(0,0.7fr)]">
            <label className={labelClass}>
              {t("Amount")}
              <input name="amount" required type="number" step="any" min="0" inputMode="decimal" placeholder={category === "electricity" ? "250000" : ""} className={fieldClass} />
            </label>
            <label className={labelClass}>
              {t("Currency")}
              <select value={currencyId} onChange={(event) => setCurrencyId(Number(event.target.value))} className={fieldClass}>
                {data.currencies.map((item) => <option key={item.id} value={item.id}>{item.code}</option>)}
              </select>
            </label>
            <label className={labelClass}>
              {t("Paid on")}
              <input name="spent_on" required type="date" defaultValue={today()} className={fieldClass} />
            </label>
            <label className={labelClass}>
              {t("For the month of")}
              <input name="period" required type="month" defaultValue={period} className={fieldClass} />
            </label>
            <label className={`${labelClass} sm:col-span-2`}>
              {t("Paid from")}
              <select name="account_id" defaultValue={property.account_id ?? ""} className={fieldClass}>
                <option value="">{t("Not from an account (only note it)")}</option>
                {data.accounts.map((account) => <option key={account.id} value={account.id}>{account.name}</option>)}
              </select>
            </label>
            <label className={`${labelClass} sm:col-span-2`}>
              {t("Note")}
              <input name="notes" maxLength={255} placeholder={t("Optional, e.g. new door lock")} className={fieldClass} />
            </label>
          </div>
          <p className="mt-2 text-xs text-slate-500">{t("Paid from an account, the money also leaves that account as an expense.")}</p>
          <FormError error={error} />
          <div className="mt-3 text-right">
            <button type="submit" disabled={busy} className={primaryButton}>{busy ? t("Saving…") : t("Add cost")}</button>
          </div>
        </form>
      </div>
    </Modal>
  );
}

function Modal({ title, onClose, busy = false, children }: { title: string; onClose: () => void; busy?: boolean; children: ReactNode }) {
  const t = useT();
  const dialog = useRef<HTMLElement>(null);
  const close = () => !busy && onClose();

  // Keyboard users start inside the dialog, and Escape closes it wherever the focus is.
  useEffect(() => dialog.current?.focus(), []);
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape" && !busy) onClose();
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [busy, onClose]);

  return (
    <div className="fixed inset-0 z-40 flex items-center justify-center p-2 sm:p-4">
      <button type="button" aria-label={t("Close")} tabIndex={-1} disabled={busy} onClick={close} className="absolute inset-0 bg-black/50" />
      <section ref={dialog} tabIndex={-1} role="dialog" aria-modal="true" aria-label={title} className="relative z-10 outline-none max-h-[calc(100dvh-1rem)] w-full max-w-xl overflow-y-auto rounded-2xl bg-surface p-5 shadow-2xl sm:p-6">
        <div className="flex items-start justify-between gap-3">
          <h3 className="text-lg font-bold text-slate-950">{title}</h3>
          <button type="button" disabled={busy} onClick={close} className={secondaryButton}>{t("Close")}</button>
        </div>
        <div className="mt-5">{children}</div>
      </section>
    </div>
  );
}

function FormError({ error }: { error: string | null }) {
  const t = useT();
  return error ? <p role="alert" className="mt-4 rounded-xl bg-red-50 px-4 py-3 text-sm text-red-700">{t(error)}</p> : null;
}

function CurrencySelect({ name, value, currencies, allowEmpty = false, emptyLabel = "" }: { name: string; value?: number | null; currencies: Currency[]; allowEmpty?: boolean; emptyLabel?: string }) {
  return (
    <select name={name} defaultValue={value ?? ""} className={fieldClass}>
      {allowEmpty && <option value="">{emptyLabel}</option>}
      {currencies.map((currency) => (
        <option key={currency.id} value={currency.id}>{currency.code}</option>
      ))}
    </select>
  );
}

function PropertyDialog({ property, data, onClose, onSaved }: { property?: RentalProperty; data: Data; onClose: () => void; onSaved: () => void }) {
  const t = useT();
  const { currencies, accounts } = data;
  const usd = currencies.find((currency) => currency.code.trim().toUpperCase() === "USD") ?? currencies[0];
  const khr = currencies.find((currency) => currency.code.trim().toUpperCase() === "KHR");
  const [fees, setFees] = useState<RentalFee[]>(property?.fees ?? []);
  const [qr, setQr] = useState<string | null>(property?.payment_qr ?? null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function pickQr(file: File | undefined) {
    if (!file) return;
    setError(null);
    try {
      setQr(await shrinkPicture(file));
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Could not read the QR picture.");
    }
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    setBusy(true);
    setError(null);
    const input = {
      name: String(form.get("name") ?? "").trim(),
      address: String(form.get("address") ?? "").trim() || null,
      currency_id: Number(form.get("currency_id")),
      account_id: numberOrNull(form.get("account_id")),
      utility_currency_id: numberOrNull(form.get("utility_currency_id")),
      electricity_rate: numberOrNull(form.get("electricity_rate")),
      water_rate: numberOrNull(form.get("water_rate")),
      fees: fees.filter((fee) => fee.name.trim() !== ""),
      due_day: Number(form.get("due_day") || 5),
      reading_day: numberOrNull(form.get("reading_day")),
      payment_note: String(form.get("payment_note") ?? "").trim() || null,
      payment_qr: qr,
    };
    try {
      if (property) await rentalPropertiesApi.update(property.id, input as Partial<RentalProperty>);
      else await rentalPropertiesApi.create(input as Partial<RentalProperty>);
      onSaved();
    } catch (caught) {
      setError(errorText(caught, "Could not save this property."));
      setBusy(false);
    }
  }

  async function remove() {
    if (!property || !window.confirm(t("Delete {name} with all its rooms, tenants and bills? Rent already received stays in your accounts.", { name: property.name }))) return;
    setBusy(true);
    try {
      await rentalPropertiesApi.remove(property.id);
      onSaved();
    } catch (caught) {
      setError(errorText(caught, "Could not delete this property."));
      setBusy(false);
    }
  }

  return (
    <Modal title={property ? t("Edit property") : t("Add property")} onClose={onClose} busy={busy}>
      <form onSubmit={submit} className="space-y-4">
        <label className={labelClass}>
          {t("Name")}
          <input name="name" required maxLength={100} defaultValue={property?.name} placeholder={t("e.g. Riverside rooms")} className={fieldClass} />
        </label>
        <label className={labelClass}>
          {t("Address")}
          <input name="address" maxLength={255} defaultValue={property?.address ?? ""} placeholder={t("Optional")} className={fieldClass} />
        </label>
        <div className="grid gap-4 sm:grid-cols-2">
          <label className={labelClass}>
            {t("Rent is charged in")}
            <CurrencySelect name="currency_id" value={property?.currency_id ?? usd?.id} currencies={currencies} />
          </label>
          <label className={labelClass}>
            {t("Rent usually goes into")}
            <select name="account_id" defaultValue={property?.account_id ?? ""} className={fieldClass}>
              <option value="">{t("Choose when paid")}</option>
              {accounts.map((account) => <option key={account.id} value={account.id}>{account.name}</option>)}
            </select>
          </label>
        </div>
        <fieldset className="rounded-xl border border-slate-200 p-4">
          <legend className="px-1 text-sm font-semibold text-slate-800">{t("Electricity and water prices")}</legend>
          <div className="grid gap-4 sm:grid-cols-3">
            <label className={labelClass}>
              {t("Priced in")}
              <CurrencySelect name="utility_currency_id" value={property?.utility_currency_id ?? khr?.id} currencies={currencies} allowEmpty emptyLabel={t("Same as rent")} />
            </label>
            <label className={labelClass}>
              ⚡ {t("Per kWh")}
              <input name="electricity_rate" type="number" step="any" min="0" inputMode="decimal" defaultValue={property?.electricity_rate ?? ""} placeholder="1000" className={fieldClass} />
            </label>
            <label className={labelClass}>
              💧 {t("Per m³")}
              <input name="water_rate" type="number" step="any" min="0" inputMode="decimal" defaultValue={property?.water_rate ?? ""} placeholder="2500" className={fieldClass} />
            </label>
          </div>
        </fieldset>
        <fieldset className="rounded-xl border border-slate-200 p-4">
          <legend className="px-1 text-sm font-semibold text-slate-800">{t("Fixed monthly fees")}</legend>
          <div className="space-y-2">
            {fees.map((fee, index) => (
              <div key={index} className="grid grid-cols-[1fr_7rem_6rem_auto] items-center gap-2">
                <input aria-label={t("Fee name")} value={fee.name} maxLength={50} placeholder={t("e.g. Trash")} onChange={(event) => setFees(fees.map((item, at) => (at === index ? { ...item, name: event.target.value } : item)))} className={fieldClass} />
                <input aria-label={t("Amount")} type="number" step="any" min="0" value={fee.amount} onChange={(event) => setFees(fees.map((item, at) => (at === index ? { ...item, amount: Number(event.target.value) } : item)))} className={fieldClass} />
                <select aria-label={t("Currency")} value={fee.currency_id} onChange={(event) => setFees(fees.map((item, at) => (at === index ? { ...item, currency_id: Number(event.target.value) } : item)))} className={fieldClass}>
                  {currencies.map((currency) => <option key={currency.id} value={currency.id}>{currency.code}</option>)}
                </select>
                <button type="button" aria-label={t("Remove fee")} onClick={() => setFees(fees.filter((_, at) => at !== index))} className="mt-1.5 px-2 text-slate-400 hover:text-rose-600">✕</button>
              </div>
            ))}
          </div>
          <button type="button" onClick={() => setFees([...fees, { name: "", amount: 0, currency_id: khr?.id ?? usd?.id ?? 0 }])} className={`${secondaryButton} mt-3`}>
            {t("Add fee")}
          </button>
        </fieldset>
        <div className="grid gap-4 sm:grid-cols-2">
          <label className={labelClass}>
            {t("Rent is due on day")}
            <input name="due_day" type="number" min="1" max="28" defaultValue={property?.due_day ?? 5} className={`${fieldClass} block max-w-28`} />
          </label>
          <label className={labelClass}>
            {t("Remind me to read meters on day")}
            <input name="reading_day" type="number" min="1" max="28" defaultValue={property ? property.reading_day ?? "" : 1} placeholder={t("Off")} className={`${fieldClass} block max-w-28`} />
            <span className="mt-1 block text-xs font-normal text-slate-500">{t("On Telegram and in notifications. Leave empty for no reminder.")}</span>
          </label>
        </div>
        <fieldset className="rounded-xl border border-slate-200 p-4">
          <legend className="px-1 text-sm font-semibold text-slate-800">{t("How tenants pay")}</legend>
          <p className="text-xs text-slate-500">{t("Printed on every bill you send to a tenant.")}</p>
          <label className={`${labelClass} mt-3`}>
            {t("Bank account")}
            <input name="payment_note" maxLength={255} defaultValue={property?.payment_note ?? ""} placeholder={t("e.g. ABA 000 123 456 · Sok Dara")} className={fieldClass} />
          </label>
          <div className="mt-4">
            <p className={labelClass}>{t("Your bank QR")}</p>
            {qr ? (
              <div className="mt-2 flex items-end gap-3">
                {/* eslint-disable-next-line @next/next/no-img-element -- a picture the owner picked, kept as a data URL */}
                <img src={qr} alt={t("Your bank QR")} className="h-40 w-auto rounded-lg border border-slate-200" />
                <div className="flex flex-col gap-2">
                  <label className={`${secondaryButton} cursor-pointer text-center`}>
                    {t("Change")}
                    <input type="file" accept="image/*" className="sr-only" onChange={(event) => pickQr(event.target.files?.[0])} />
                  </label>
                  <button type="button" onClick={() => setQr(null)} className="text-sm font-semibold text-rose-600 hover:text-rose-700">{t("Remove")}</button>
                </div>
              </div>
            ) : (
              <label className={`${secondaryButton} mt-2 inline-block cursor-pointer`}>
                {t("Upload QR picture")}
                <input type="file" accept="image/*" className="sr-only" onChange={(event) => pickQr(event.target.files?.[0])} />
              </label>
            )}
            <p className="mt-2 text-xs text-slate-500">{t("In your bank app, open your QR, save it as a picture, and upload it here. Tenants scan it to pay.")}</p>
          </div>
        </fieldset>
        <FormError error={error} />
        <div className="flex flex-wrap justify-between gap-2">
          {property ? <button type="button" onClick={remove} disabled={busy} className="text-sm font-semibold text-rose-600 hover:text-rose-700">{t("Delete property")}</button> : <span />}
          <button type="submit" disabled={busy} className={primaryButton}>{busy ? t("Saving…") : t("Save")}</button>
        </div>
      </form>
    </Modal>
  );
}

function RoomDialog({ property, room, currency, onClose, onSaved }: { property: RentalProperty; room?: RentalRoom; currency?: Currency; onClose: () => void; onSaved: () => void }) {
  const t = useT();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    setBusy(true);
    setError(null);
    const input = {
      property_id: property.id,
      name: String(form.get("name") ?? "").trim(),
      rent_amount: Number(form.get("rent_amount")),
      electricity_rate: numberOrNull(form.get("electricity_rate")),
      water_rate: numberOrNull(form.get("water_rate")),
    };
    try {
      if (room) await rentalRoomsApi.update(room.id, input as unknown as Partial<RentalRoom>);
      else await rentalRoomsApi.create(input as unknown as Partial<RentalRoom>);
      onSaved();
    } catch (caught) {
      setError(errorText(caught, "Could not save this room."));
      setBusy(false);
    }
  }

  async function remove() {
    if (!room || !window.confirm(t("Delete {name} with its tenants and bills?", { name: room.name }))) return;
    setBusy(true);
    try {
      await rentalRoomsApi.remove(room.id);
      onSaved();
    } catch (caught) {
      setError(errorText(caught, "Could not delete this room."));
      setBusy(false);
    }
  }

  return (
    <Modal title={room ? t("Edit {name}", { name: room.name }) : t("Add room to {name}", { name: property.name })} onClose={onClose} busy={busy}>
      <form onSubmit={submit} className="space-y-4">
        <div className="grid gap-4 sm:grid-cols-2">
          <label className={labelClass}>
            {t("Room name or number")}
            <input name="name" required maxLength={50} defaultValue={room?.name} placeholder={t("e.g. Room 3")} className={fieldClass} />
          </label>
          <label className={labelClass}>
            {t("Monthly rent")} ({currency?.code})
            <input name="rent_amount" required type="number" step="any" min="0" inputMode="decimal" defaultValue={room?.rent_amount ?? ""} placeholder="120" className={fieldClass} />
          </label>
        </div>
        <details className="rounded-xl border border-slate-200 p-4" open={Boolean(room?.electricity_rate || room?.water_rate)}>
          <summary className="cursor-pointer text-sm font-semibold text-slate-800">{t("Different prices for this room")}</summary>
          <p className="mt-2 text-sm text-slate-500">{t("Leave empty to use the property's prices.")}</p>
          <div className="mt-3 grid gap-4 sm:grid-cols-2">
            <label className={labelClass}>
              ⚡ {t("Per kWh")}
              <input name="electricity_rate" type="number" step="any" min="0" defaultValue={room?.electricity_rate ?? ""} placeholder={property.electricity_rate ?? ""} className={fieldClass} />
            </label>
            <label className={labelClass}>
              💧 {t("Per m³")}
              <input name="water_rate" type="number" step="any" min="0" defaultValue={room?.water_rate ?? ""} placeholder={property.water_rate ?? ""} className={fieldClass} />
            </label>
          </div>
        </details>
        <FormError error={error} />
        <div className="flex flex-wrap justify-between gap-2">
          {room ? <button type="button" onClick={remove} disabled={busy} className="text-sm font-semibold text-rose-600 hover:text-rose-700">{t("Delete room")}</button> : <span />}
          <button type="submit" disabled={busy} className={primaryButton}>{busy ? t("Saving…") : t("Save")}</button>
        </div>
      </form>
    </Modal>
  );
}

function TenantDialog({ room, tenant, currency, onClose, onSaved }: { room: RentalRoom; tenant?: RentalTenant; currency?: Currency; onClose: () => void; onSaved: () => void }) {
  const t = useT();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    setBusy(true);
    setError(null);
    const text = (name: string) => String(form.get(name) ?? "").trim() || null;
    const input = {
      room_id: room.id,
      name: String(form.get("name") ?? "").trim(),
      phone: text("phone"),
      move_in_date: String(form.get("move_in_date")),
      contract_end_date: text("contract_end_date"),
      move_out_date: text("move_out_date"),
      deposit_amount: Number(form.get("deposit_amount") || 0),
    };
    try {
      if (tenant) await rentalTenantsApi.update(tenant.id, input as unknown as Partial<RentalTenant>);
      else await rentalTenantsApi.create(input as unknown as Partial<RentalTenant>);
      onSaved();
    } catch (caught) {
      setError(errorText(caught, "Could not save this tenant."));
      setBusy(false);
    }
  }

  return (
    <Modal title={tenant ? t("Tenant of {room}", { room: room.name }) : t("New tenant for {room}", { room: room.name })} onClose={onClose} busy={busy}>
      <form onSubmit={submit} className="space-y-4">
        <div className="grid gap-4 sm:grid-cols-2">
          <label className={labelClass}>
            {t("Name")}
            <input name="name" required maxLength={100} defaultValue={tenant?.name} className={fieldClass} />
          </label>
          <label className={labelClass}>
            {t("Phone")}
            <input name="phone" type="tel" maxLength={30} defaultValue={tenant?.phone ?? ""} placeholder="012 345 678" className={fieldClass} />
          </label>
          <label className={labelClass}>
            {t("Moved in on")}
            <input name="move_in_date" required type="date" defaultValue={day(tenant?.move_in_date) || today()} className={fieldClass} />
          </label>
          <label className={labelClass}>
            {t("Contract ends on")}
            <input name="contract_end_date" type="date" defaultValue={day(tenant?.contract_end_date)} className={fieldClass} />
          </label>
          <label className={labelClass}>
            {t("Deposit held")} ({currency?.code})
            <input name="deposit_amount" type="number" step="any" min="0" defaultValue={tenant?.deposit_amount ?? ""} placeholder="0" className={fieldClass} />
          </label>
          {tenant && (
            <label className={labelClass}>
              {t("Moved out on")}
              <input name="move_out_date" type="date" defaultValue={day(tenant.move_out_date)} className={fieldClass} />
            </label>
          )}
        </div>
        <p className="text-sm text-slate-500">{t("The deposit is kept apart from your income. It is yours to return when the tenant moves out.")}</p>
        <FormError error={error} />
        <div className="text-right">
          <button type="submit" disabled={busy} className={primaryButton}>{busy ? t("Saving…") : t("Save")}</button>
        </div>
      </form>
    </Modal>
  );
}

function BillLines({ bill, currencyById }: { bill: Pick<RentalBill, "lines" | "currency_id"> & { total_amount: number | string }; currencyById: Map<number, Currency> }) {
  const t = useT();
  const mixed = bill.lines.some((line) => line.currency_id !== bill.currency_id);
  return (
    <div className="rounded-xl bg-slate-50 p-4 text-sm">
      <ul className="space-y-1.5">
        {bill.lines.map((line, index) => (
          <li key={index} className="flex justify-between gap-3">
            <span className="text-slate-700">
              {t(line.label)}
              {line.usage !== undefined && (
                <span className="text-slate-500">
                  {" "}({line.current} − {line.previous} = {line.usage} {line.unit} × {money(line.rate ?? 0, currencyById.get(line.currency_id))})
                </span>
              )}
            </span>
            <span className="shrink-0 font-medium text-slate-900">{money(line.amount, currencyById.get(line.currency_id))}</span>
          </li>
        ))}
      </ul>
      <p className="mt-3 flex justify-between border-t border-slate-200 pt-3 font-semibold text-slate-950">
        <span>{mixed ? t("Total (converted)") : t("Total")}</span>
        <span>{money(Number(bill.total_amount), currencyById.get(bill.currency_id))}</span>
      </p>
    </div>
  );
}

function BillDialog({
  property,
  room,
  bill,
  period,
  data,
  currencyById,
  onClose,
  onChanged,
  onSaved,
}: {
  property: RentalProperty;
  room: RentalRoom;
  bill?: RentalBill;
  period: string;
  data: Data;
  currencyById: Map<number, Currency>;
  onClose: () => void;
  onChanged: () => void;
  onSaved: () => void;
}) {
  const t = useT();
  return (
    <Modal title={`${room.name} · ${monthName(bill ? day(bill.period).slice(0, 7) : period)}`} onClose={onClose}>
      {bill ? (
        <BillPayments bill={bill} property={property} data={data} currencyById={currencyById} onChanged={onChanged} onDeleted={onSaved} />
      ) : (
        <NewBill property={property} room={room} period={period} currencyById={currencyById} onSaved={onSaved} />
      )}
      {!bill && <p className="mt-3 text-xs text-slate-500">{t("Type the numbers on each meter today. Sansom remembers them for next month.")}</p>}
    </Modal>
  );
}

type MeterRowResult = { total: number; currency_id: number } | { error: string };

/** Meter day: every room's new meter numbers on one screen, made into all the month's bills at once. */
function MeterDayDialog({
  property,
  period,
  billByRoom,
  currencyById,
  onClose,
  onSaved,
}: {
  property: RentalProperty;
  period: string;
  billByRoom: Map<number, RentalBill>;
  currencyById: Map<number, Currency>;
  onClose: () => void;
  onSaved: () => void;
}) {
  const t = useT();
  const rooms = useMemo(() => property.rooms ?? [], [property.rooms]);
  const billable = useMemo(() => rooms.filter((room) => room.current_tenant && !billByRoom.has(room.id)), [rooms, billByRoom]);
  const [values, setValues] = useState<Record<number, Record<string, string>>>({});
  const [skipped, setSkipped] = useState<Set<number>>(new Set());
  const [results, setResults] = useState<Record<number, MeterRowResult>>({});
  const [rowErrors, setRowErrors] = useState<Record<number, string>>({});
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  // Worked-out rows by their numbers, so typing in one row does not ask the server about the others again.
  const cache = useRef(new Map<string, MeterRowResult>());
  const included = billable.filter((room) => !skipped.has(room.id));

  const inputs = useMemo(
    () =>
      billable.map((room) => {
        const typed = values[room.id] ?? {};
        const value = (name: string) => (typed[name]?.trim() ? Number(typed[name]) : null);
        return {
          room_id: room.id,
          electricity_reading: value("electricity_reading"),
          water_reading: value("water_reading"),
          electricity_start: value("electricity_start"),
          water_start: value("water_start"),
        };
      }),
    [billable, values],
  );

  // Each row's total, worked out on the server as the numbers are typed.
  useEffect(() => {
    let cancelled = false;
    const timer = window.setTimeout(() => {
      Promise.all(
        inputs.map(async (input) => {
          const key = JSON.stringify(input);
          const known = cache.current.get(key);
          if (known) return [input.room_id, known] as const;
          const result: MeterRowResult = await rentalBillsApi
            .preview({ ...input, period, read_on: today() })
            .then((preview) => ({ total: Number(preview.total_amount), currency_id: preview.currency_id }))
            .catch((caught) => ({ error: errorText(caught, "Could not work out the bill.") }));
          cache.current.set(key, result);
          return [input.room_id, result] as const;
        }),
      ).then((entries) => { if (!cancelled) setResults(Object.fromEntries(entries)); });
    }, 400);
    return () => { cancelled = true; window.clearTimeout(timer); };
  }, [inputs, period]);

  function type(roomId: number, name: string, value: string) {
    setValues({ ...values, [roomId]: { ...values[roomId], [name]: value } });
    setRowErrors((current) => {
      const next = { ...current };
      delete next[roomId];
      return next;
    });
  }

  function toggle(roomId: number) {
    const next = new Set(skipped);
    if (next.has(roomId)) next.delete(roomId);
    else next.add(roomId);
    setSkipped(next);
  }

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const rows = inputs.filter((input) => !skipped.has(input.room_id));
    setBusy(true);
    setError(null);
    setRowErrors({});
    try {
      await rentalBillsApi.createMany({ property_id: property.id, period, read_on: today(), rooms: rows });
      onSaved();
    } catch (caught) {
      const byRoom: Record<number, string> = {};
      if (caught instanceof ApiError) {
        Object.entries(caught.errors ?? {}).forEach(([field, messages]) => {
          const match = /^rooms\.(\d+)\./.exec(field);
          const row = match ? rows[Number(match[1])] : undefined;
          if (row) byRoom[row.room_id] = [byRoom[row.room_id], ...messages].filter(Boolean).join(" ");
        });
      }
      setRowErrors(byRoom);
      setError(Object.keys(byRoom).length ? "Nothing was saved. Fix the rooms marked in red." : errorText(caught, "Could not make the bills."));
      setBusy(false);
    }
  }

  const totals = new Map<number, number>();
  included.forEach((room) => {
    const result = results[room.id];
    if (result && "total" in result) totals.set(result.currency_id, (totals.get(result.currency_id) ?? 0) + result.total);
  });
  const waiting = included.some((room) => !results[room.id] || "error" in results[room.id]);

  return (
    <Modal title={`${property.name} · ${t("Read meters")} · ${monthName(period)}`} onClose={onClose} busy={busy}>
      <form onSubmit={save} className="space-y-3">
        <p className="text-sm text-slate-600">{t("Type the number on each meter today. Each bill starts from last month's number.")}</p>
        <ul className="divide-y divide-slate-100 rounded-xl border border-slate-200">
          {rooms.map((room) => {
            const bill = billByRoom.get(room.id);
            if (!room.current_tenant || bill) {
              return (
                <li key={room.id} className="flex items-center justify-between gap-3 px-4 py-3 text-sm text-slate-400">
                  <span><span className="font-semibold">{room.name}</span> · {bill ? t("Bill made") : t("Empty")}</span>
                  <span>{t("Skipped")}</span>
                </li>
              );
            }
            const on = !skipped.has(room.id);
            const meters = METERS.filter(({ meter }) => rateOf(room, property, meter) !== null);
            const result = results[room.id];
            const typed = values[room.id] ?? {};
            return (
              <li key={room.id} className={`space-y-2.5 px-4 py-3 ${on ? "" : "opacity-50"} ${rowErrors[room.id] ? "bg-rose-50/60" : ""}`}>
                <div className="flex items-center justify-between gap-3">
                  <label className="flex min-w-0 items-center gap-2 text-sm">
                    <input type="checkbox" checked={on} onChange={() => toggle(room.id)} className="size-4 accent-orange-500" />
                    <span className="truncate"><span className="font-semibold text-slate-900">{room.name}</span> <span className="text-slate-500">· {room.current_tenant.name}</span></span>
                  </label>
                  <span className="shrink-0 text-sm font-semibold text-slate-900">
                    {on && result && "total" in result ? money(result.total, currencyById.get(result.currency_id)) : on ? "…" : ""}
                  </span>
                </div>
                {on && meters.length > 0 && (
                  <div className="grid gap-2 sm:grid-cols-2">
                    {meters.map(({ meter, unit, icon, label }) => {
                      const last = room.last_readings?.[meter] ?? null;
                      return (
                        <div key={meter} className="flex items-center gap-2 text-sm">
                          <span aria-hidden="true">{icon}</span>
                          {last ? (
                            <span className="shrink-0 text-slate-500" title={t("Last reading")}>{last.reading.toLocaleString("en-US")} →</span>
                          ) : (
                            <input
                              aria-label={`${room.name} ${t(label)} ${t("Starting number")}`}
                              type="number" step="any" min="0" inputMode="decimal"
                              value={typed[`${meter}_start`] ?? ""}
                              onChange={(event) => type(room.id, `${meter}_start`, event.target.value)}
                              placeholder={t("Start")}
                              className="w-24 rounded-lg border border-slate-200 bg-surface px-2.5 py-1.5 text-base outline-none focus:border-orange-400 focus:ring-2 focus:ring-orange-100"
                            />
                          )}
                          <input
                            aria-label={`${room.name} ${t(label)} ${t("Number on the meter now")}`}
                            type="number" step="any" min="0" inputMode="decimal"
                            value={typed[`${meter}_reading`] ?? ""}
                            onChange={(event) => type(room.id, `${meter}_reading`, event.target.value)}
                            placeholder={t("Now")}
                            className="w-28 min-w-0 flex-1 rounded-lg border border-slate-200 bg-surface px-2.5 py-1.5 text-base outline-none focus:border-orange-400 focus:ring-2 focus:ring-orange-100"
                          />
                          <span className="shrink-0 text-xs text-slate-400">{unit}</span>
                        </div>
                      );
                    })}
                  </div>
                )}
                {on && meters.some(({ meter }) => !typed[`${meter}_reading`]?.trim()) && !rowErrors[room.id] && !(result && "error" in result) && (
                  <p className="text-xs text-amber-700">
                    {t("No number for {meters}: not on this bill.", { meters: meters.filter(({ meter }) => !typed[`${meter}_reading`]?.trim()).map(({ icon }) => icon).join(" ") })}
                  </p>
                )}
                {on && (rowErrors[room.id] || (result && "error" in result)) && (
                  <p role="alert" className="text-xs font-medium text-rose-700">{rowErrors[room.id] ?? (result && "error" in result ? result.error : "")}</p>
                )}
              </li>
            );
          })}
        </ul>
        {totals.size > 0 && (
          <p className="flex justify-between text-sm font-semibold text-slate-900">
            <span>{t("Total of these bills")}</span>
            <span>{[...totals].map(([id, amount]) => money(amount, currencyById.get(id))).join(" + ")}</span>
          </p>
        )}
        <FormError error={error} />
        <div className="text-right">
          <button type="submit" disabled={busy || included.length === 0 || waiting} className={primaryButton}>
            {busy ? t("Saving…") : t("Make {count} bills", { count: included.length })}
          </button>
        </div>
      </form>
    </Modal>
  );
}

function NewBill({ property, room, period, currencyById, onSaved }: { property: RentalProperty; room: RentalRoom; period: string; currencyById: Map<number, Currency>; onSaved: () => void }) {
  const t = useT();
  const [readings, setReadings] = useState<Record<string, string>>({});
  const [preview, setPreview] = useState<RentalBillPreview | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const meters = METERS.filter(({ meter }) => rateOf(room, property, meter) !== null);

  const input = useMemo<RentalBillInput>(() => {
    const value = (name: string) => (readings[name]?.trim() ? Number(readings[name]) : null);
    return {
      room_id: room.id,
      period,
      read_on: today(),
      electricity_reading: value("electricity_reading"),
      water_reading: value("water_reading"),
      electricity_start: value("electricity_start"),
      water_start: value("water_start"),
    };
  }, [readings, room.id, period]);

  // Works the bill out on the server as the numbers are typed, so the owner sees the total before saving.
  useEffect(() => {
    let cancelled = false;
    const timer = window.setTimeout(() => {
      rentalBillsApi
        .preview(input)
        .then((result) => { if (!cancelled) { setPreview(result); setError(null); } })
        .catch((caught) => { if (!cancelled) { setPreview(null); setError(errorText(caught, "Could not work out the bill.")); } });
    }, 350);
    return () => { cancelled = true; window.clearTimeout(timer); };
  }, [input]);

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy(true);
    try {
      await rentalBillsApi.create(input);
      onSaved();
    } catch (caught) {
      setError(errorText(caught, "Could not save the bill."));
      setBusy(false);
    }
  }

  return (
    <form onSubmit={save} className="space-y-4">
      {meters.length === 0 && <p className="text-sm text-slate-500">{t("This property has no electricity or water prices, so the bill is the rent and fees.")}</p>}
      {meters.map(({ meter, label, unit, icon }) => {
        const last = room.last_readings?.[meter] ?? null;
        return (
          <fieldset key={meter} className="rounded-xl border border-slate-200 p-4">
            <legend className="px-1 text-sm font-semibold text-slate-800">{icon} {t(label)}</legend>
            <div className="grid gap-4 sm:grid-cols-2">
              {last ? (
                <p className="text-sm text-slate-600">
                  {t("Last reading")}: <span className="font-semibold text-slate-900">{last.reading.toLocaleString("en-US")} {unit}</span>
                  <span className="block text-xs text-slate-500">{shortDate(last.read_on)}</span>
                </p>
              ) : (
                <label className={labelClass}>
                  {t("Starting number")}
                  <input type="number" step="any" min="0" inputMode="decimal" value={readings[`${meter}_start`] ?? ""} onChange={(event) => setReadings({ ...readings, [`${meter}_start`]: event.target.value })} placeholder={t("When the tenant moved in")} className={fieldClass} />
                </label>
              )}
              <label className={labelClass}>
                {t("Number on the meter now")}
                <input type="number" step="any" min="0" inputMode="decimal" value={readings[`${meter}_reading`] ?? ""} onChange={(event) => setReadings({ ...readings, [`${meter}_reading`]: event.target.value })} placeholder={last ? String(last.reading) : ""} className={fieldClass} />
              </label>
            </div>
          </fieldset>
        );
      })}
      {preview && <BillLines bill={preview} currencyById={currencyById} />}
      <FormError error={error} />
      <p className="text-xs text-slate-500">{t("Due on day {day} of the month.", { day: property.due_day })}</p>
      <div className="text-right">
        <button type="submit" disabled={busy || !preview} className={primaryButton}>{busy ? t("Saving…") : t("Save bill")}</button>
      </div>
    </form>
  );
}

function BillPayments({ bill, property, data, currencyById, onChanged, onDeleted }: { bill: RentalBill; property: RentalProperty; data: Data; currencyById: Map<number, Currency>; onChanged: () => void; onDeleted: () => void }) {
  const t = useT();
  const [current, setCurrent] = useState(bill);
  const [busy, setBusy] = useState(false);
  // The bill or a payment's receipt, as a picture to send to the tenant.
  const [sharing, setSharing] = useState<{ kind: "bill" } | { kind: "receipt"; paymentId: number } | null>(null);
  const [error, setError] = useState<string | null>(null);
  const currency = currencyById.get(current.currency_id);
  const total = Number(current.total_amount);
  const whole = WHOLE_CURRENCIES.has(currency?.code.trim().toUpperCase() ?? "");
  // What the owner types in, kept as text so a half-typed number stays as typed.
  const [amount, setAmount] = useState(String(current.balance_due));
  // The owner types money, or a percentage of the whole bill that Sansom turns into money.
  const [unit, setUnit] = useState<"money" | "percent">("money");
  const roundMoney = (value: number) => (whole ? Math.round(value / 100) * 100 : Math.round(value * 100) / 100);
  const typed = Number(amount) || 0;
  const fromPercent = roundMoney((total * typed) / 100);
  // A rounded percentage such as 30.1% can land a few cents past what is owed: that means all of it.
  const paying = unit === "money" ? typed : fromPercent > current.balance_due && fromPercent - current.balance_due <= total * 0.001 ? current.balance_due : fromPercent;
  const payingShare = total > 0 ? Math.round((paying / total) * 1000) / 10 : 0;
  const after = Math.max(current.balance_due - paying, 0);
  const paidShare = total > 0 ? Math.min(current.paid_amount / total, 1) : 0;

  /** Keeps the same amount when switching between money and percent. */
  function switchUnit(next: "money" | "percent") {
    if (next === unit) return;
    if (amount.trim() !== "") setAmount(String(next === "percent" ? payingShare : paying));
    setUnit(next);
  }

  async function refresh() {
    const fresh = await rentalBillsApi.get(current.id);
    setCurrent(fresh);
    setAmount(String(fresh.balance_due));
    setUnit("money");
    onChanged();
  }

  async function pay(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    setBusy(true);
    setError(null);
    try {
      const payment = await rentalPaymentsApi.create({
        bill_id: current.id,
        amount: paying,
        paid_on: String(form.get("paid_on")),
        account_id: Number(form.get("account_id")),
      });
      await refresh();
      // Straight to the receipt, ready to send as proof.
      setSharing({ kind: "receipt", paymentId: payment.id });
    } catch (caught) {
      setError(errorText(caught, "Could not record this payment."));
    } finally {
      setBusy(false);
    }
  }

  async function removePayment(id: number) {
    if (!window.confirm(t("Delete this payment? Its money is taken out of the account too."))) return;
    setBusy(true);
    try {
      await rentalPaymentsApi.remove(id);
      await refresh();
    } catch (caught) {
      setError(errorText(caught, "Could not delete this payment."));
    } finally {
      setBusy(false);
    }
  }

  async function removeBill() {
    if (!window.confirm(t("Delete this bill and its payments?"))) return;
    setBusy(true);
    try {
      await rentalBillsApi.remove(current.id);
      onDeleted();
    } catch (caught) {
      setError(errorText(caught, "Could not delete this bill."));
      setBusy(false);
    }
  }

  const receiptFor = sharing?.kind === "receipt" ? (current.payments ?? []).find((payment) => payment.id === sharing.paymentId) : undefined;
  if (receiptFor) {
    return <SendReceipt bill={current} payment={receiptFor} property={property} currencyById={currencyById} onBack={() => setSharing(null)} />;
  }
  if (sharing?.kind === "bill") {
    return <SendBill bill={current} property={property} data={data} currencyById={currencyById} onBack={() => setSharing(null)} />;
  }

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between gap-3">
        <p className="text-sm text-slate-600">
          {current.tenant?.name ?? t("No tenant")} · {t("Due {date}", { date: shortDate(current.due_date) })}
        </p>
        <StatusPill bill={current} />
      </div>
      <button type="button" onClick={() => setSharing({ kind: "bill" })} className={`${secondaryButton} w-full`}>
        📤 {t("Send bill to tenant")}
      </button>
      <BillLines bill={current} currencyById={currencyById} />

      {current.paid_amount > 0 && (
        <div>
          <div className="flex justify-between text-sm">
            <span className="font-medium text-emerald-700">{t("Paid {amount} ({share}%)", { amount: money(current.paid_amount, currency), share: Math.round(paidShare * 100) })}</span>
            {current.balance_due > 0 && <span className="font-medium text-rose-700">{t("{amount} still owed", { amount: money(current.balance_due, currency) })}</span>}
          </div>
          <div className="mt-1.5 h-2 overflow-hidden rounded-full bg-rose-100" role="progressbar" aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(paidShare * 100)} aria-label={t("Paid so far")}>
            <div className="h-full rounded-full bg-emerald-500" style={{ width: `${paidShare * 100}%` }} />
          </div>
        </div>
      )}

      {(current.payments ?? []).length > 0 && (
        <div>
          <h4 className="text-sm font-semibold text-slate-800">{t("Payments")}</h4>
          <ul className="mt-2 divide-y divide-slate-100 rounded-xl border border-slate-200">
            {(current.payments ?? []).map((payment) => (
              <li key={payment.id} className="flex items-center justify-between gap-3 px-4 py-2.5 text-sm">
                <span className="text-slate-700">
                  {shortDate(payment.paid_on)} · {payment.account?.name ?? t("Account")}
                </span>
                <span className="flex items-center gap-3">
                  <span className="font-semibold text-emerald-700">{money(Number(payment.amount), currency)}</span>
                  <button type="button" onClick={() => setSharing({ kind: "receipt", paymentId: payment.id })} className="text-xs font-semibold text-orange-700 hover:text-orange-800">{t("Receipt")}</button>
                  <button type="button" disabled={busy} aria-label={t("Delete payment")} onClick={() => removePayment(payment.id)} className="text-slate-400 hover:text-rose-600">✕</button>
                </span>
              </li>
            ))}
          </ul>
        </div>
      )}

      {current.balance_due > 0 && (
        <form onSubmit={pay} className="rounded-xl border border-orange-200 bg-orange-50/60 p-4">
          <h4 className="text-sm font-semibold text-slate-800">
            {t("Record a payment")} · {t("{amount} still owed", { amount: money(current.balance_due, currency) })}
          </h4>
          <div className="mt-3 grid gap-3 sm:grid-cols-[minmax(0,1.4fr)_minmax(0,1fr)_minmax(0,1fr)]">
            <div>
              <div className="flex items-center justify-between gap-2">
                <label htmlFor="rent-payment-amount" className={`${labelClass} whitespace-nowrap`}>{t("Amount paid")}</label>
                <div role="group" aria-label={t("Type the amount as")} className="flex rounded-lg bg-slate-100 p-0.5 text-xs font-semibold">
                  {([["money", currency?.code ?? "$"], ["percent", "%"]] as const).map(([value, label]) => (
                    <button
                      key={value}
                      type="button"
                      aria-pressed={unit === value}
                      onClick={() => switchUnit(value)}
                      className={`rounded-md px-2 py-0.5 ${unit === value ? "bg-surface text-slate-900 shadow-sm" : "text-slate-500 hover:text-slate-800"}`}
                    >
                      {label}
                    </button>
                  ))}
                </div>
              </div>
              <div className="relative">
                <input
                  id="rent-payment-amount"
                  name="amount"
                  required
                  type="number"
                  step="any"
                  min="0"
                  max={unit === "percent" ? 100 : current.balance_due}
                  inputMode="decimal"
                  value={amount}
                  onChange={(event) => setAmount(event.target.value)}
                  className={`${fieldClass} pr-14`}
                />
                <span className="pointer-events-none absolute right-3.5 top-1/2 mt-[3px] -translate-y-1/2 text-sm text-slate-400">
                  {unit === "percent" ? "%" : currency?.code}
                </span>
              </div>
            </div>
            <label className={labelClass}>
              {t("Paid on")}
              <input name="paid_on" required type="date" defaultValue={today()} className={fieldClass} />
            </label>
            <label className={labelClass}>
              {t("Into account")}
              <select name="account_id" required defaultValue={property.account_id ?? data.accounts[0]?.id ?? ""} className={fieldClass}>
                {data.accounts.map((account) => <option key={account.id} value={account.id}>{account.name}</option>)}
              </select>
            </label>
          </div>
          <p aria-live="polite" className={`mt-3 text-sm font-medium ${paying > current.balance_due + 0.005 ? "text-rose-700" : "text-slate-700"}`}>
            {paying > 0 && (
              <span className="font-semibold text-slate-900">
                {t("{amount} is {share}% of the {total} bill.", { amount: money(paying, currency), share: payingShare, total: money(total, currency) })}{" "}
              </span>
            )}
            {paying > current.balance_due + 0.005
              ? t("That is more than the {amount} still owed.", { amount: money(current.balance_due, currency) })
              : after > 0.005
                ? t("After this, {amount} is still owed. It stays on this bill until paid.", { amount: money(after, currency) })
                : t("This pays the bill in full.")}
          </p>
          <div className="mt-3 text-right">
            <button type="submit" disabled={busy || data.accounts.length === 0 || paying <= 0 || paying > current.balance_due + 0.005} className={primaryButton}>{busy ? t("Saving…") : t("Record payment")}</button>
          </div>
        </form>
      )}

      <FormError error={error} />
      <button type="button" onClick={removeBill} disabled={busy} className="text-sm font-semibold text-rose-600 hover:text-rose-700">{t("Delete bill")}</button>
    </div>
  );
}

/** The bill as a picture, with the owner's way to pay, ready to send on Telegram or Messenger. */
function SendBill({ bill, property, data, currencyById, onBack }: { bill: RentalBill; property: RentalProperty; data: Data; currencyById: Map<number, Currency>; onBack: () => void }) {
  const t = useT();
  const month = monthName(day(bill.period).slice(0, 7));
  const input = useMemo<BillImageInput>(() => {
    const currency = currencyById.get(bill.currency_id);
    const earlier = (data.earlier ?? []).filter((old) => old.room_id === bill.room_id && day(old.period) < day(bill.period));
    const rows: BillImageRow[] = [];
    if (bill.paid_amount > 0) rows.push({ label: t("Paid so far"), value: money(bill.paid_amount, currency), tone: "good" });
    if (bill.paid_amount > 0 && bill.balance_due > 0) rows.push({ label: t("Still owed"), value: money(bill.balance_due, currency), tone: "bad" });
    earlier.forEach((old) => rows.push({ label: t("Still owed for {month}", { month: monthName(day(old.period).slice(0, 7)) }), value: money(old.balance_due, currencyById.get(old.currency_id)), tone: "bad" }));
    if (earlier.length > 0 && earlier.every((old) => old.currency_id === bill.currency_id)) {
      rows.push({ label: t("Total to pay now"), value: money(bill.balance_due + earlier.reduce((sum, old) => sum + old.balance_due, 0), currency), tone: "bad" });
    }
    const owes = bill.balance_due > 0 || earlier.length > 0;
    return {
      title: [property.name, bill.room?.name].filter(Boolean).join(" · "),
      subtitle: t("Bill for {month}", { month }),
      tenant: bill.tenant?.name ?? null,
      lines: bill.lines.map((line) => ({
        label: t(line.label),
        detail: line.usage !== undefined ? `${line.current} − ${line.previous} = ${line.usage} ${line.unit} × ${money(line.rate ?? 0, currencyById.get(line.currency_id))}` : undefined,
        amount: money(line.amount, currencyById.get(line.currency_id)),
      })),
      totalLabel: t("Total"),
      total: money(Number(bill.total_amount), currency),
      rows,
      due: owes ? t("Pay by {date}", { date: shortDate(bill.due_date) }) : t("Paid in full. Thank you!"),
      dueTone: owes ? undefined : "good",
      paymentTitle: t("How to pay"),
      paymentNote: owes ? property.payment_note : null,
      qr: owes ? property.payment_qr ?? null : null,
      footer: t("Made with Sansom"),
    };
  }, [bill, property, data.earlier, currencyById, month, t]);

  return (
    <SharePicture
      input={input}
      fileName={`${property.name} ${bill.room?.name ?? ""} ${day(bill.period).slice(0, 7)}`}
      shareTitle={`${bill.room?.name ?? ""} · ${month}`}
      warning={!property.payment_qr && !property.payment_note ? t("Add your bank account or QR in the property's settings to put it on the bill.") : null}
      onBack={onBack}
    />
  );
}

/** Proof of one payment for the tenant: what was paid, what is paid so far, and what is still owed. */
function SendReceipt({ bill, payment, property, currencyById, onBack }: { bill: RentalBill; payment: RentalPayment; property: RentalProperty; currencyById: Map<number, Currency>; onBack: () => void }) {
  const t = useT();
  const month = monthName(day(bill.period).slice(0, 7));
  const input = useMemo<BillImageInput>(() => {
    const currency = currencyById.get(bill.currency_id);
    const total = Number(bill.total_amount);
    // Paid up to and with this payment, so an older receipt still shows what was owed then.
    const ordered = [...(bill.payments ?? [])].sort((a, b) => day(a.paid_on).localeCompare(day(b.paid_on)) || a.id - b.id);
    const paidThen = ordered.slice(0, ordered.findIndex((item) => item.id === payment.id) + 1).reduce((sum, item) => sum + Number(item.amount), 0);
    const owedThen = Math.max(total - paidThen, 0);
    const owes = owedThen > 0.005;
    return {
      title: [property.name, bill.room?.name].filter(Boolean).join(" · "),
      subtitle: t("Payment receipt · {month}", { month }),
      tenant: bill.tenant?.name ?? null,
      lines: [{
        label: t("Paid on {date}", { date: shortDate(payment.paid_on) }),
        detail: payment.account?.name ? t("Into {account}", { account: payment.account.name }) : undefined,
        amount: money(Number(payment.amount), currency),
      }],
      totalLabel: t("Received"),
      total: money(Number(payment.amount), currency),
      rows: [
        { label: t("Bill for {month}", { month }), value: money(total, currency) },
        { label: t("Paid so far"), value: money(paidThen, currency), tone: "good" },
        ...(owes ? [{ label: t("Still owed"), value: money(owedThen, currency), tone: "bad" as const }] : []),
      ],
      due: owes ? t("Please pay the rest by {date}", { date: shortDate(bill.due_date) }) : t("Paid in full. Thank you!"),
      dueTone: owes ? undefined : "good",
      paymentTitle: t("How to pay"),
      paymentNote: owes ? property.payment_note : null,
      qr: owes ? property.payment_qr ?? null : null,
      footer: t("Thank you · Made with Sansom"),
    };
  }, [bill, payment, property, currencyById, month, t]);

  return (
    <SharePicture
      input={input}
      fileName={`${property.name} ${bill.room?.name ?? ""} receipt ${day(payment.paid_on)}`}
      shareTitle={`${bill.room?.name ?? ""} · ${t("Receipt")}`}
      onBack={onBack}
    />
  );
}

/** Draws a picture and offers the ways to send it: share, copy or save. */
function SharePicture({ input, fileName, shareTitle, warning = null, onBack }: { input: BillImageInput; fileName: string; shareTitle: string; warning?: string | null; onBack: () => void }) {
  const t = useT();
  const [picture, setPicture] = useState<{ blob: Blob; url: string } | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const name = fileName.replace(/[^\p{L}\p{N}]+/gu, "-").replace(/^-|-$/g, "") + ".png";
  const file = useMemo(() => (picture ? new File([picture.blob], name, { type: "image/png" }) : null), [picture, name]);
  const canShare = file !== null && typeof navigator !== "undefined" && typeof navigator.canShare === "function" && navigator.canShare({ files: [file] });
  const canCopy = typeof window !== "undefined" && "ClipboardItem" in window && typeof navigator.clipboard?.write === "function";

  useEffect(() => {
    let cancelled = false;
    let url: string | null = null;
    drawBillImage(input)
      .then((blob) => {
        if (cancelled) return;
        url = URL.createObjectURL(blob);
        setPicture({ blob, url });
      })
      .catch((caught) => { if (!cancelled) setError(caught instanceof Error ? caught.message : "Could not make the picture."); });
    return () => {
      cancelled = true;
      if (url) URL.revokeObjectURL(url);
    };
  }, [input]);

  async function share() {
    if (!file) return;
    try {
      await navigator.share({ files: [file], title: shareTitle });
    } catch (caught) {
      if (!(caught instanceof DOMException && caught.name === "AbortError")) setError("Could not open sharing. Save the picture instead.");
    }
  }

  async function copy() {
    if (!picture) return;
    try {
      await navigator.clipboard.write([new ClipboardItem({ "image/png": picture.blob })]);
      setNotice(t("Copied. Paste it in the chat with your tenant."));
    } catch {
      setError("Could not copy the picture. Save it instead.");
    }
  }

  return (
    <div className="space-y-4">
      <button type="button" onClick={onBack} className="text-sm font-semibold text-slate-600 hover:text-slate-900">‹ {t("Back to the bill")}</button>
      {warning && <p className="rounded-xl bg-amber-50 px-4 py-3 text-sm text-amber-800">{warning}</p>}
      <div className="max-h-[55dvh] overflow-y-auto rounded-xl border border-slate-200 bg-slate-50 p-2">
        {picture ? (
          // eslint-disable-next-line @next/next/no-img-element -- a picture drawn in the browser
          <img src={picture.url} alt={input.subtitle} className="mx-auto w-full max-w-sm rounded-lg shadow-sm" />
        ) : (
          <p className="py-16 text-center text-sm text-slate-500">{error ? "" : t("Making the picture…")}</p>
        )}
      </div>
      <FormError error={error} />
      {notice && <p role="status" className="text-sm font-medium text-emerald-700">{notice}</p>}
      <div className="flex flex-wrap justify-end gap-2">
        {picture && canCopy && <button type="button" onClick={copy} className={secondaryButton}>{t("Copy picture")}</button>}
        {picture && <a href={picture.url} download={name} className={secondaryButton}>{t("Save picture")}</a>}
        {canShare && <button type="button" onClick={share} className={primaryButton}>{t("Share…")}</button>}
      </div>
      <p className="text-xs text-slate-500">{canShare ? t("Share opens Telegram, Messenger and your other apps.") : t("Save or copy the picture, then send it to your tenant on Telegram.")}</p>
    </div>
  );
}
