"use client";

import { useEffect, useState } from "react";
import { rentalReportApi, type Currency, type RentalProperty, type RentalReport as Report, type RentalReportAmounts } from "@/lib/api";
import { useT } from "@/lib/i18n";
import { formatDate } from "@/lib/language";
import { useCachedState } from "@/lib/page-cache";
import { COST_CATEGORIES, money, signedMoney } from "@/lib/rental-format";
import { SkeletonList } from "./motion";
import { expenseColor, incomeColor, TrendChart } from "./overview-charts";

const cardClass = "rounded-2xl border border-slate-200 bg-surface p-5 shadow-sm";
/** A card whose table runs to its edges and scrolls sideways on a phone. */
const tableCardClass = "overflow-hidden rounded-2xl border border-slate-200 bg-surface pb-2 shadow-sm";
const selectClass =
  "rounded-xl border border-slate-200 bg-surface px-3 py-2 text-sm font-semibold text-slate-800 outline-none transition focus:border-orange-400 focus:ring-2 focus:ring-orange-100";
const buttonClass =
  "rounded-xl border border-slate-200 bg-surface px-3.5 py-2 text-sm font-semibold text-slate-700 transition hover:bg-slate-50 disabled:opacity-60";
const COLUMNS: { key: keyof RentalReportAmounts; label: string }[] = [
  { key: "billed", label: "Rent billed" },
  { key: "collected", label: "Collected" },
  { key: "owed", label: "Still owed" },
  { key: "costs", label: "Costs" },
  { key: "profit", label: "Profit" },
];

function monthLabel(period: string, style: "long" | "short"): string {
  const [year, month] = period.split("-").map(Number);
  return formatDate(new Date(year, month - 1, 1), style === "long" ? { month: "long" } : { month: "short" });
}

/** A value for a spreadsheet cell, quoted when it holds a comma, quote or line break. */
function csvCell(value: string | number): string {
  const text = String(value);
  return /[",\r\n]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
}

function LegendKey({ color, label }: { color: string; label: string }) {
  return (
    <span className="flex items-center gap-1.5 text-xs text-slate-500">
      <i className="h-0.5 w-3.5 rounded-full" style={{ backgroundColor: color }} />
      {label}
    </span>
  );
}

/**
 * A year of rentals for one property or all of them: what was billed, collected and is still
 * owed, what it cost and the profit, month by month, with each property and room, and a download
 * that opens in Excel.
 */
export function RentalReport({
  properties,
  currencyById,
  onOpenMonth,
}: {
  properties: RentalProperty[];
  currencyById: Map<number, Currency>;
  onOpenMonth: (period: string) => void;
}) {
  const t = useT();
  const [year, setYear] = useCachedState<number>("rentals:report-year", new Date().getFullYear());
  const [chosenProperty, setChosenProperty] = useCachedState<number | null>("rentals:report-property", null);
  const [report, setReport] = useCachedState<Report | null>("rentals:report", null);
  const [loading, setLoading] = useState(report === null);
  const [error, setError] = useState<string | null>(null);
  // A property deleted since it was chosen means all of them again.
  const propertyId = properties.some((property) => property.id === chosenProperty) ? chosenProperty : null;

  useEffect(() => {
    let cancelled = false;
    rentalReportApi
      .forYear(year, propertyId)
      .then((next) => {
        if (cancelled) return;
        setReport(next);
        setError(null);
      })
      .catch(() => { if (!cancelled) setError("Unable to load the report."); })
      .finally(() => { if (!cancelled) setLoading(false); });
    return () => { cancelled = true; };
  }, [year, propertyId, setReport]);

  const currency = report?.currency_id ? currencyById.get(report.currency_id) : undefined;
  const show = (amount: number) => money(amount, currency);
  const propertyName = new Map(properties.map((property) => [property.id, property.name]));

  // This year stops at this month, unless bills were already made for later ones.
  const now = new Date();
  const lastWithData = report ? report.months.findLastIndex((month) => month.billed > 0 || month.costs > 0) : -1;
  const shownMonths = report
    ? report.months.slice(0, report.year === now.getFullYear() ? Math.max(now.getMonth() + 1, lastWithData + 1) : 12)
    : [];
  const totals = report?.totals;
  const collectedShare = totals && totals.billed > 0 ? Math.round((totals.collected / totals.billed) * 100) : null;
  const costs = report
    ? COST_CATEGORIES.map((item) => ({ ...item, amount: report.costs_by_category[item.category] ?? 0 }))
        .filter((item) => item.amount > 0)
        .sort((left, right) => right.amount - left.amount)
    : [];
  const hasAnything = Boolean(totals && (totals.billed > 0 || totals.costs > 0));

  function choose(next: { year?: number; property?: number | null }) {
    setLoading(true);
    if (next.year !== undefined) setYear(next.year);
    if (next.property !== undefined) setChosenProperty(next.property);
  }

  function download() {
    if (!report) return;
    const rows: (string | number)[][] = [
      [t("Sansom rentals report"), String(report.year), propertyId ? propertyName.get(propertyId) ?? "" : t("All properties")],
      [t("Currency"), currency?.code ?? ""],
      [],
      [t("Month"), ...COLUMNS.map((column) => t(column.label))],
      ...report.months.map((month) => [monthLabel(month.period, "long"), ...COLUMNS.map((column) => month[column.key])]),
      [t("Total"), ...COLUMNS.map((column) => report.totals[column.key])],
      [],
      [t("Property"), ...COLUMNS.map((column) => t(column.label))],
      ...report.properties.map((property) => [property.name, ...COLUMNS.map((column) => property[column.key])]),
      [],
      [t("Room"), t("Tenant"), t("Rent billed"), t("Collected"), t("Still owed"), t("Bills"), t("Paid on time"), t("Late")],
      ...report.rooms.map((room) => [
        `${propertyName.get(room.property_id) ?? ""} · ${room.room}`,
        room.tenant ?? "",
        room.billed,
        room.collected,
        room.owed,
        room.bills,
        room.paid_on_time,
        room.late,
      ]),
      [],
      [t("Costs"), t("Amount")],
      ...costs.map((item) => [t(item.label), item.amount]),
    ];
    // The byte-order mark tells Excel the file is UTF-8, so Khmer names show as written.
    const csv = "\uFEFF" + rows.map((row) => row.map(csvCell).join(",")).join("\r\n");
    const url = URL.createObjectURL(new Blob([csv], { type: "text/csv;charset=utf-8" }));
    const link = document.createElement("a");
    link.href = url;
    link.download = `sansom-rentals-${report.year}.csv`;
    document.body.append(link);
    link.click();
    link.remove();
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  return (
    <div className="space-y-4" aria-busy={loading}>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap gap-2">
          <select aria-label={t("Year")} value={year} onChange={(event) => choose({ year: Number(event.target.value) })} className={selectClass}>
            {(report?.years ?? [year]).map((option) => <option key={option} value={option}>{option}</option>)}
          </select>
          {properties.length > 1 && (
            <select
              aria-label={t("Property")}
              value={propertyId ?? ""}
              onChange={(event) => choose({ property: event.target.value === "" ? null : Number(event.target.value) })}
              className={selectClass}
            >
              <option value="">{t("All properties")}</option>
              {properties.map((property) => <option key={property.id} value={property.id}>{property.name}</option>)}
            </select>
          )}
        </div>
        <button type="button" onClick={download} disabled={!report || !hasAnything} className={buttonClass}>
          ⬇ {t("Download for Excel")}
        </button>
      </div>

      {error && <p role="alert" className="rounded-xl bg-red-50 px-4 py-3 text-sm text-red-700">{t(error)}</p>}
      {report?.missing_rate && (
        <p className="rounded-xl bg-amber-50 px-4 py-3 text-sm text-amber-900">
          {t("Some amounts are left out because there is no saved exchange rate for them. Add it under Currencies & rates.")}
        </p>
      )}

      {!report || !totals ? (
        <div className="rounded-2xl border border-slate-200 bg-surface"><SkeletonList rows={4} label={t("Loading the report")} /></div>
      ) : (
        <div className={`space-y-4 transition-opacity ${loading ? "opacity-60" : ""}`}>
          <div className="grid grid-cols-2 gap-3 lg:grid-cols-5">
            {[
              { label: "Rent billed", value: show(totals.billed), tone: "text-slate-900" },
              {
                label: "Collected",
                value: show(totals.collected),
                tone: "text-emerald-700",
                note: collectedShare !== null ? t("{percent}% of rent billed", { percent: collectedShare }) : undefined,
              },
              { label: "Still owed", value: show(totals.owed), tone: totals.owed > 0 ? "text-rose-700" : "text-slate-900" },
              { label: "Costs", value: show(totals.costs), tone: "text-slate-900" },
              {
                label: "Profit",
                value: show(totals.profit),
                tone: totals.profit < 0 ? "text-rose-700" : "text-emerald-700",
                note: t("Rent billed less costs"),
              },
            ].map((tile) => (
              <div key={tile.label} className="rounded-2xl border border-slate-200 bg-surface p-4 shadow-sm last:col-span-2 lg:last:col-span-1">
                <p className="text-sm text-slate-500">{t(tile.label)} · {report.year}</p>
                <p className={`mt-1 break-words text-xl font-semibold tracking-tight tabular-nums ${tile.tone}`}>{tile.value}</p>
                {tile.note && <p className="mt-1 text-xs text-slate-500">{tile.note}</p>}
              </div>
            ))}
          </div>

          {!hasAnything ? (
            <p className={`${cardClass} text-center text-sm text-slate-500`}>{t("No bills or costs in {year} yet.", { year: report.year })}</p>
          ) : (
            <>
              <section className={cardClass} aria-labelledby="rental-report-chart">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h2 id="rental-report-chart" className="font-semibold text-slate-950">{t("Money in and out, month by month")}</h2>
                  <div className="flex gap-3">
                    <LegendKey color={incomeColor} label={t("Collected")} />
                    <LegendKey color={expenseColor} label={t("Costs")} />
                  </div>
                </div>
                <div className="mt-3">
                  <TrendChart
                    label={t("Rent collected and costs in {year}", { year: report.year })}
                    labels={shownMonths.map((month) => monthLabel(month.period, "short"))}
                    height={200}
                    formatValue={show}
                    series={[
                      { label: t("Collected"), color: incomeColor, values: shownMonths.map((month) => month.collected), area: true },
                      { label: t("Costs"), color: expenseColor, values: shownMonths.map((month) => month.costs), area: true },
                    ]}
                  />
                </div>
              </section>

              <section className={tableCardClass} aria-labelledby="rental-report-months">
                <h2 id="rental-report-months" className="px-5 pt-5 font-semibold text-slate-950">{t("Each month")}</h2>
                <p className="px-5 text-xs text-slate-500">{t("Tap a month to open its bills.")}</p>
                <div className="mt-3 overflow-x-auto">
                  <table className="w-full min-w-[640px] text-sm tabular-nums">
                    <thead>
                      <tr className="border-y border-slate-100 text-left text-xs text-slate-500">
                        <th scope="col" className="px-5 py-2 font-medium">{t("Month")}</th>
                        {COLUMNS.map((column) => <th key={column.key} scope="col" className="px-3 py-2 text-right font-medium">{t(column.label)}</th>)}
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {shownMonths.map((month) => {
                        const empty = month.billed === 0 && month.costs === 0;
                        return (
                          <tr key={month.period} className={empty ? "text-slate-400" : "text-slate-800"}>
                            <th scope="row" className="px-5 py-2.5 text-left font-medium">
                              <button type="button" onClick={() => onOpenMonth(month.period)} className="rounded-md hover:text-orange-700 hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-orange-400">
                                {monthLabel(month.period, "long")}
                              </button>
                            </th>
                            {COLUMNS.map((column) => {
                              const value = month[column.key];
                              const tone = empty ? "" : column.key === "owed" && value > 0 ? "text-rose-700" : column.key === "profit" ? (value < 0 ? "text-rose-700" : "text-emerald-700") : "";
                              return <td key={column.key} className={`px-3 py-2.5 text-right ${tone}`}>{empty ? "—" : show(value)}</td>;
                            })}
                          </tr>
                        );
                      })}
                    </tbody>
                    <tfoot>
                      <tr className="border-t-2 border-slate-200 font-semibold text-slate-950">
                        <th scope="row" className="px-5 py-3 text-left">{t("Total")}</th>
                        {COLUMNS.map((column) => <td key={column.key} className="px-3 py-3 text-right">{show(totals[column.key])}</td>)}
                      </tr>
                    </tfoot>
                  </table>
                </div>
              </section>

              <div className="grid gap-4 lg:grid-cols-2">
                <section className={cardClass} aria-labelledby="rental-report-costs">
                  <h2 id="rental-report-costs" className="font-semibold text-slate-950">{t("Where the money went")}</h2>
                  {costs.length === 0 ? (
                    <p className="mt-3 text-sm text-slate-500">{t("No costs recorded. Add what you pay, such as the EDC bill or repairs, under Costs on each property.")}</p>
                  ) : (
                    <ul className="mt-4 space-y-3">
                      {costs.map((item) => {
                        const share = totals.costs > 0 ? item.amount / totals.costs : 0;
                        return (
                          <li key={item.category}>
                            <div className="flex items-baseline justify-between gap-3 text-sm">
                              <span className="text-slate-700"><span aria-hidden="true">{item.icon}</span> {t(item.label)}</span>
                              <span className="font-semibold tabular-nums text-slate-900">
                                {show(item.amount)} <span className="ml-1 text-xs font-normal text-slate-500">{Math.round(share * 100)}%</span>
                              </span>
                            </div>
                            <div className="mt-1.5 h-1.5 overflow-hidden rounded-full bg-slate-100">
                              <div className="h-full rounded-full" style={{ width: `${Math.max(2, share * 100)}%`, backgroundColor: expenseColor }} />
                            </div>
                          </li>
                        );
                      })}
                    </ul>
                  )}
                </section>

                <section className={cardClass} aria-labelledby="rental-report-utilities">
                  <h2 id="rental-report-utilities" className="font-semibold text-slate-950">{t("Electricity and water")}</h2>
                  <p className="text-xs text-slate-500">{t("What tenants paid for them, against what you paid.")}</p>
                  <dl className="mt-4 space-y-4">
                    {(["electricity", "water"] as const).map((meter) => {
                      const utility = report.utilities[meter];
                      return (
                        <div key={meter} className="text-sm">
                          <dt className="font-medium text-slate-900">{meter === "electricity" ? "⚡" : "💧"} {t(meter === "electricity" ? "Electricity" : "Water")}</dt>
                          <dd className="mt-1 flex flex-wrap gap-x-4 gap-y-1 tabular-nums text-slate-600">
                            <span>{t("Tenants paid")} <b className="text-slate-900">{show(utility.charged)}</b></span>
                            {utility.cost !== null && utility.margin !== null ? (
                              <>
                                <span>{t("You paid")} <b className="text-slate-900">{show(utility.cost)}</b></span>
                                <span className={utility.margin < 0 ? "font-semibold text-rose-700" : "font-semibold text-emerald-700"}>
                                  {signedMoney(utility.margin, currency)}
                                </span>
                              </>
                            ) : (
                              <span className="text-slate-500">{t("Add what you paid under Costs to see the difference.")}</span>
                            )}
                          </dd>
                        </div>
                      );
                    })}
                  </dl>
                </section>
              </div>

              {propertyId === null && report.properties.length > 1 && (
                <section className={tableCardClass} aria-labelledby="rental-report-properties">
                  <h2 id="rental-report-properties" className="px-5 pt-5 font-semibold text-slate-950">{t("Each property")}</h2>
                  <div className="mt-3 overflow-x-auto">
                    <table className="w-full min-w-[640px] text-sm tabular-nums">
                      <thead>
                        <tr className="border-y border-slate-100 text-left text-xs text-slate-500">
                          <th scope="col" className="px-5 py-2 font-medium">{t("Property")}</th>
                          {COLUMNS.map((column) => <th key={column.key} scope="col" className="px-3 py-2 text-right font-medium">{t(column.label)}</th>)}
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100">
                        {report.properties.map((property) => (
                          <tr key={property.property_id} className="text-slate-800">
                            <th scope="row" className="px-5 py-2.5 text-left font-medium">{property.name}</th>
                            {COLUMNS.map((column) => (
                              <td key={column.key} className={`px-3 py-2.5 text-right ${column.key === "profit" ? (property.profit < 0 ? "text-rose-700" : "text-emerald-700") : ""}`}>
                                {show(property[column.key])}
                              </td>
                            ))}
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </section>
              )}

              {report.rooms.length > 0 && (
                <section className={tableCardClass} aria-labelledby="rental-report-rooms">
                  <h2 id="rental-report-rooms" className="px-5 pt-5 font-semibold text-slate-950">{t("Each room")}</h2>
                  <p className="px-5 text-xs text-slate-500">{t("Who pays on time, and what is still owed.")}</p>
                  <div className="mt-3 overflow-x-auto">
                    <table className="w-full min-w-[640px] text-sm tabular-nums">
                      <thead>
                        <tr className="border-y border-slate-100 text-left text-xs text-slate-500">
                          <th scope="col" className="px-5 py-2 font-medium">{t("Room")}</th>
                          <th scope="col" className="px-3 py-2 text-right font-medium">{t("Rent billed")}</th>
                          <th scope="col" className="px-3 py-2 text-right font-medium">{t("Collected")}</th>
                          <th scope="col" className="px-3 py-2 text-right font-medium">{t("Still owed")}</th>
                          <th scope="col" className="px-5 py-2 text-right font-medium">{t("Paid on time")}</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100">
                        {report.rooms.map((room) => (
                          <tr key={room.room_id} className="text-slate-800">
                            <th scope="row" className="px-5 py-2.5 text-left font-normal">
                              <span className="font-medium text-slate-900">{room.room}</span>
                              <span className="block text-xs text-slate-500">
                                {[propertyId === null && properties.length > 1 ? propertyName.get(room.property_id) : null, room.tenant].filter(Boolean).join(" · ") || t("No tenant")}
                              </span>
                            </th>
                            <td className="px-3 py-2.5 text-right">{show(room.billed)}</td>
                            <td className="px-3 py-2.5 text-right text-emerald-700">{show(room.collected)}</td>
                            <td className={`px-3 py-2.5 text-right ${room.owed > 0 ? "font-semibold text-rose-700" : "text-slate-500"}`}>{room.owed > 0 ? show(room.owed) : "—"}</td>
                            <td className="px-5 py-2.5 text-right">
                              <span className="text-slate-700">{t("{paid} of {bills}", { paid: room.paid_on_time, bills: room.bills })}</span>
                              {room.late > 0 && (
                                <span className="ml-2 rounded-full bg-rose-50 px-2 py-0.5 text-xs font-semibold text-rose-700">
                                  {t("{count} late", { count: room.late })}
                                </span>
                              )}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </section>
              )}
            </>
          )}
        </div>
      )}
    </div>
  );
}
