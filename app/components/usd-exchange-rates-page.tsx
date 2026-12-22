"use client";

import { useEffect, useMemo, useState } from "react";
import { ApiError, exchangeRatesApi, type CurrencyConversion, type UsdCurrencyRate } from "@/lib/api";
import { isPageCached, useCachedState } from "@/lib/page-cache";
import { Pagination, usePagination } from "./pagination";

function formatRate(value: number, places = 8) {
  return new Intl.NumberFormat(undefined, { maximumSignificantDigits: places }).format(value);
}

function formatUpdatedAt(value: string | null) {
  if (!value) return null;
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return value;
  return new Intl.DateTimeFormat(undefined, { dateStyle: "medium", timeStyle: "short", timeZone: "Asia/Phnom_Penh" }).format(date);
}

function formatLiveTime(value: Date) {
  return new Intl.DateTimeFormat(undefined, {
    dateStyle: "medium",
    timeStyle: "medium",
    timeZone: "Asia/Phnom_Penh",
  }).format(value);
}

function currencyName(currency: UsdCurrencyRate) {
  if (currency.name !== currency.code) return currency.name;
  try {
    return new Intl.DisplayNames(["en"], { type: "currency" }).of(currency.code) ?? currency.code;
  } catch {
    return currency.code;
  }
}

function formatMoney(value: number, code: string) {
  try {
    return new Intl.NumberFormat(undefined, { style: "currency", currency: code }).format(value);
  } catch {
    return `${formatRate(value)} ${code}`;
  }
}

function currencySymbol(currency: UsdCurrencyRate) {
  if (currency.symbol !== currency.code) return currency.symbol;
  try {
    return new Intl.NumberFormat(undefined, { style: "currency", currency: currency.code, currencyDisplay: "narrowSymbol" }).formatToParts(1).find((part) => part.type === "currency")?.value ?? currency.code;
  } catch {
    return currency.code;
  }
}

const currencyRegions: Record<string, string> = {
  AED: "AE", AFN: "AF", ALL: "AL", AMD: "AM", ANG: "CW", AOA: "AO", ARS: "AR", AUD: "AU", AWG: "AW", AZN: "AZ",
  BAM: "BA", BBD: "BB", BDT: "BD", BGN: "BG", BHD: "BH", BIF: "BI", BMD: "BM", BND: "BN", BOB: "BO", BRL: "BR", BRX: "BR", BSD: "BS", BTN: "BT", BWP: "BW", BYN: "BY", BZD: "BZ",
  CAD: "CA", CDF: "CD", CHF: "CH", CLF: "CL", CLP: "CL", CNH: "CN", CNY: "CN", COP: "CO", COU: "CO", CRC: "CR", CUP: "CU", CVE: "CV", CZK: "CZ",
  DJF: "DJ", DKK: "DK", DOP: "DO", DZD: "DZ", EGP: "EG", ERN: "ER", ETB: "ET", EUR: "EU", FJD: "FJ", FKP: "FK", FOK: "FO", GBP: "GB", GEL: "GE", GGP: "GG", GHS: "GH", GIP: "GI", GMD: "GM", GNF: "GN", GTQ: "GT", GYD: "GY",
  HKD: "HK", HNL: "HN", HRK: "HR", HTG: "HT", HUF: "HU", HUX: "HU", IDR: "ID", ILS: "IL", IMP: "IM", INR: "IN", IQD: "IQ", IRR: "IR", ISK: "IS", JEP: "JE", JMD: "JM", JOD: "JO", JPY: "JP",
  KES: "KE", KGS: "KG", KHR: "KH", KID: "KI", KMF: "KM", KPW: "KP", KRW: "KR", KWD: "KW", KYD: "KY", KZT: "KZ", LAK: "LA", LBP: "LB", LKR: "LK", LRD: "LR", LSL: "LS", LYD: "LY",
  MAD: "MA", MDL: "MD", MGA: "MG", MKD: "MK", MMK: "MM", MNT: "MN", MOP: "MO", MRU: "MR", MUR: "MU", MVR: "MV", MWK: "MW", MXN: "MX", MXV: "MX", MYR: "MY", MZN: "MZ",
  NAD: "NA", NGN: "NG", NIO: "NI", NOK: "NO", NPR: "NP", NZD: "NZ", OMR: "OM", PAB: "PA", PEN: "PE", PGK: "PG", PHP: "PH", PKR: "PK", PLN: "PL", PYG: "PY", QAR: "QA", RON: "RO", RSD: "RS", RUB: "RU", RWF: "RW",
  SAR: "SA", SBD: "SB", SCR: "SC", SDG: "SD", SEK: "SE", SGD: "SG", SHP: "SH", SLE: "SL", SLL: "SL", SOS: "SO", SRD: "SR", SSP: "SS", STN: "ST", SVC: "SV", SYP: "SY", SZL: "SZ",
  THB: "TH", TJS: "TJ", TMT: "TM", TND: "TN", TOP: "TO", TRY: "TR", TTD: "TT", TVD: "TV", TWD: "TW", TZS: "TZ", UAH: "UA", UGX: "UG", USD: "US", UYU: "UY", UZS: "UZ", VED: "VE", VES: "VE", VND: "VN", VUV: "VU", WST: "WS", XCD: "AG", XCG: "CW", YER: "YE", ZAR: "ZA", ZMW: "ZM", ZWG: "ZW",
};

function currencyFlag(code: string) {
  const sharedCurrencyFlags: Record<string, string> = {
    XAF: "🌍",
    XCD: "🏝️",
    XDR: "🌐",
    XOF: "🌍",
    XPF: "🌊",
  };
  if (sharedCurrencyFlags[code]) return sharedCurrencyFlags[code];
  const region = currencyRegions[code];
  if (!region) return "🌐";
  return String.fromCodePoint(...[...region].map((letter) => 127397 + letter.charCodeAt(0)));
}

export function UsdExchangeRatesPage() {
  const [rates, setRates] = useCachedState<UsdCurrencyRate[]>("rates", []);
  const [updatedAt, setUpdatedAt] = useCachedState<string | null>("rates:updated-at", null);
  const [currentTime, setCurrentTime] = useState<Date | null>(null);
  const [loading, setLoading] = useState(() => !isPageCached("rates"));
  const [error, setError] = useState<string | null>(null);
  const [search, setSearch] = useState("");
  const [baseCode, setBaseCode] = useCachedState("rates:base", "USD");
  const [fromCode, setFromCode] = useCachedState("rates:from", "USD");
  const [toCode, setToCode] = useCachedState("rates:to", "EUR");
  const [amount, setAmount] = useCachedState("rates:amount", "1");
  const [conversion, setConversion] = useCachedState<CurrencyConversion | null>("rates:conversion", null);
  const [converting, setConverting] = useState(false);
  const [activeTab, setActiveTab] = useState<"convert" | "compare">("convert");

  useEffect(() => {
    let active = true;
    exchangeRatesApi.usdRates().then((response) => {
      if (!active) return;
      setRates(response.data);
      setUpdatedAt(response.meta.updated_at);
      setToCode((current) => response.data.some((currency) => currency.code === current) ? current : response.data.find((currency) => currency.code !== "USD")?.code ?? "USD");
      setError(null);
    }).catch((caught: unknown) => {
      if (active) setError(caught instanceof ApiError ? caught.message : "Unable to load currency rates.");
    }).finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [setRates, setUpdatedAt, setToCode]);

  useEffect(() => {
    const timer = window.setInterval(() => setCurrentTime(new Date()), 1000);
    return () => window.clearInterval(timer);
  }, []);

  function refreshRates() {
    setLoading(true);
    setError(null);
    exchangeRatesApi.usdRates().then((response) => {
      setRates(response.data);
      setUpdatedAt(response.meta.updated_at);
      setToCode((current) => response.data.some((currency) => currency.code === current) ? current : response.data.find((currency) => currency.code !== "USD")?.code ?? "USD");
    }).catch((caught: unknown) => {
      setError(caught instanceof ApiError ? caught.message : "Unable to load currency rates.");
    }).finally(() => setLoading(false));
  }

  async function convertAmount() {
    const numericAmount = Number(amount);
    if (!Number.isFinite(numericAmount) || numericAmount <= 0) {
      setError("Enter an amount greater than zero to convert.");
      return;
    }
    setConverting(true);
    setError(null);
    try {
      setConversion(await exchangeRatesApi.convert({ from: fromCode, to: toCode, amount: numericAmount }));
    } catch (caught) {
      setError(caught instanceof ApiError ? caught.message : "Unable to convert this currency amount.");
    } finally {
      setConverting(false);
    }
  }

  const visibleRates = useMemo(() => {
    const query = search.trim().toLowerCase();
    if (!query) return rates;
    return rates.filter((item) => item.code.toLowerCase().includes(query) || currencyName(item).toLowerCase().includes(query));
  }, [rates, search]);
  const baseCurrency = rates.find((item) => item.code === baseCode) ?? rates.find((item) => item.code === "USD");
  const baseUsdRate = baseCurrency?.rate ?? null;
  const { pageItems: pageRates, page, setPage } = usePagination(visibleRates, "rates");
  const conversionRate = conversion?.rate ?? null;
  const formattedUpdatedAt = formatUpdatedAt(updatedAt);

  return (
    <section className="mx-auto max-w-[1400px] space-y-6">
      <header className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="text-xs font-bold uppercase tracking-[0.16em] text-orange-700">Live currency reference</p>
          <h1 className="mt-1 text-3xl font-semibold tracking-tight text-slate-950">Currency comparison</h1>
          <p className="mt-2 max-w-2xl text-sm leading-6 text-slate-500">Choose any active currency as your base and compare its value with every other currency. USD remains available as the default.</p>
        </div>
        <button type="button" onClick={refreshRates} disabled={loading} className="inline-flex items-center gap-2 rounded-xl bg-orange-500 px-4 py-2.5 text-sm font-semibold text-white shadow-sm transition hover:bg-orange-600 disabled:cursor-wait disabled:opacity-60">
          <svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className={`size-4 ${loading ? "animate-spin" : ""}`}><path d="M20 7v5h-5M4 17v-5h5" /><path d="M5.6 9A7 7 0 0 1 18 6l2 6M4 12l2 6a7 7 0 0 0 12.4-3" /></svg>
          {loading ? "Updating rates…" : "Refresh rates"}
        </button>
      </header>

      <div role="tablist" aria-label="Currency tools" className="grid max-w-lg grid-cols-2 rounded-2xl bg-slate-200/80 p-1.5">
        <button type="button" role="tab" aria-selected={activeTab === "convert"} onClick={() => setActiveTab("convert")} className={`rounded-xl px-5 py-3 text-sm font-semibold transition ${activeTab === "convert" ? "bg-orange-500 text-white shadow-sm hover:bg-orange-600" : "text-slate-600 hover:bg-surface/70"}`}>Convert</button>
        <button type="button" role="tab" aria-selected={activeTab === "compare"} onClick={() => setActiveTab("compare")} className={`rounded-xl px-5 py-3 text-sm font-semibold transition ${activeTab === "compare" ? "bg-orange-500 text-white shadow-sm hover:bg-orange-600" : "text-slate-600 hover:bg-surface/70"}`}>Compare rates</button>
      </div>

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <div className="rounded-2xl border border-orange-100 bg-gradient-to-br from-orange-50 to-surface p-5">
          <p className="text-xs font-semibold uppercase tracking-wide text-orange-700">Currency coverage</p>
          <p className="mt-2 text-2xl font-semibold text-slate-950">{rates.length}</p>
          <p className="mt-1 text-xs text-slate-500">Currencies returned by FastForex</p>
        </div>
        <div className="rounded-2xl border border-slate-200 bg-surface p-5">
          <p className="text-xs font-semibold uppercase tracking-wide text-slate-400">Current time · Cambodia</p>
          <p className="mt-2 text-lg font-semibold tabular-nums text-slate-950">{currentTime ? formatLiveTime(currentTime) : "Starting live clock…"}</p>
          <p className="mt-1 text-xs text-slate-500">Rates updated {formattedUpdatedAt ?? (loading ? "when available" : "when refreshed")} · FastForex</p>
        </div>
      </div>

      {error && <div role="alert" className="rounded-xl border border-red-100 bg-red-50 p-4 text-sm text-red-700">{error}</div>}

      {activeTab === "convert" ? <section className="mx-auto max-w-4xl overflow-hidden rounded-3xl border border-orange-100 bg-gradient-to-br from-surface via-surface to-orange-50 shadow-xl shadow-black/5">
        <div className="border-b border-orange-100 bg-gradient-to-r from-orange-50 via-amber-50 to-orange-100 px-5 py-6 text-slate-950 sm:px-8">
          <p className="text-xs font-bold uppercase tracking-[0.16em] text-orange-700">Live mid-market converter</p>
          <h2 className="mt-2 text-xl font-semibold sm:text-2xl">Convert currencies</h2>
          <p className="mt-1 text-sm text-slate-600">Enter an amount and choose any currencies supported by FastForex.</p>
        </div>
        <div className="space-y-5 p-5 sm:p-8">
          <div className="grid items-center gap-3 lg:grid-cols-[1fr_auto_1fr]">
            <div className="rounded-2xl border border-slate-200 bg-surface p-4 shadow-sm sm:p-5">
              <label htmlFor="convert-from" className="text-xs font-semibold uppercase tracking-wide text-slate-400">You send</label>
              <div className="mt-3 flex flex-wrap items-center gap-3">
                <select id="convert-from" value={fromCode} onChange={(event) => { setFromCode(event.target.value); setConversion(null); }} disabled={rates.length === 0} className="min-w-32 flex-1 rounded-xl border border-slate-200 bg-slate-50 px-3 py-3 text-sm font-semibold text-slate-900 outline-none focus:border-orange-300 focus:ring-2 focus:ring-orange-100">
                  {rates.map((currency) => <option key={currency.code} value={currency.code}>{currencyFlag(currency.code)} {currency.code}</option>)}
                </select>
                <input aria-label="Amount to convert" type="number" min="0" step="any" inputMode="decimal" value={amount} onChange={(event) => { setAmount(event.target.value); setConversion(null); }} className="w-full min-w-24 flex-1 border-0 bg-transparent text-right text-3xl font-semibold tabular-nums text-slate-950 outline-none placeholder:text-slate-300 sm:w-36" />
              </div>
            </div>

            <button type="button" onClick={() => { setFromCode(toCode); setToCode(fromCode); setConversion(null); }} aria-label="Swap currencies" className="mx-auto -my-1 flex size-12 items-center justify-center rounded-full border-4 border-surface bg-orange-50 text-orange-700 shadow-sm transition hover:rotate-180 hover:bg-orange-100 lg:my-0">
              <svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" className="size-5"><path d="m7 7 3-3 3 3M10 4v11a4 4 0 0 0 4 4h3" /><path d="m17 17-3 3 3 3" transform="translate(0 -2)" /></svg>
            </button>

            <div className="rounded-2xl border border-orange-200 bg-orange-50/70 p-4 shadow-sm sm:p-5">
              <label htmlFor="convert-to" className="text-xs font-semibold uppercase tracking-wide text-orange-700">They receive</label>
              <div className="mt-3 flex flex-wrap items-center gap-3">
                <select id="convert-to" value={toCode} onChange={(event) => { setToCode(event.target.value); setConversion(null); }} disabled={rates.length === 0} className="min-w-32 flex-1 rounded-xl border border-orange-200 bg-surface px-3 py-3 text-sm font-semibold text-slate-900 outline-none focus:ring-2 focus:ring-orange-200">
                  {rates.map((currency) => <option key={currency.code} value={currency.code}>{currencyFlag(currency.code)} {currency.code}</option>)}
                </select>
                <output aria-live="polite" className="min-w-fit max-w-full flex-1 text-right text-3xl font-semibold tabular-nums text-slate-950 [overflow-wrap:anywhere]">{conversion ? formatMoney(conversion.result, toCode) : "—"}</output>
              </div>
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl bg-slate-100/80 px-4 py-3">
            <p className="text-sm font-medium text-slate-700">{conversionRate === null ? "Enter an amount and convert to get a live quote" : `1 ${fromCode} = ${formatRate(conversionRate)} ${toCode}`}</p>
            <p className="text-xs text-slate-500">FastForex midpoint rate</p>
          </div>
          <div className="flex flex-wrap items-center justify-between gap-3">
            <p className="max-w-xl text-xs leading-5 text-slate-400">Reference conversion only. Banks and money-transfer providers may apply fees or different rates.</p>
            <div className="flex flex-wrap gap-2">
              <button type="button" onClick={() => void convertAmount()} disabled={converting || rates.length === 0} className="rounded-xl bg-orange-500 px-5 py-3 text-sm font-semibold text-white shadow-sm transition hover:bg-orange-600 disabled:cursor-wait disabled:opacity-60">{converting ? "Converting…" : "Convert amount"}</button>
              <button type="button" onClick={() => setActiveTab("compare")} className="rounded-xl border border-slate-200 bg-surface px-5 py-3 text-sm font-semibold text-slate-700 transition hover:border-orange-200 hover:bg-orange-50">Compare all currencies</button>
            </div>
          </div>
        </div>
      </section> : <section className="scroll-mt-24 overflow-hidden rounded-2xl border border-slate-200 bg-surface shadow-sm">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 p-4 sm:px-6">
          <div>
            <h2 className="text-base font-semibold text-slate-900">{baseCurrency ? `Compared with ${baseCurrency.code}` : "Currency comparison"}</h2>
            <p className="mt-1 text-xs text-slate-500">Cross-rates are calculated from FastForex’s USD reference rates and may differ from your bank.</p>
          </div>
          <div className="flex w-full flex-wrap gap-2 sm:w-auto sm:flex-nowrap">
            <label className="sr-only" htmlFor="currency-base-select">Compare from currency</label>
            <select id="currency-base-select" value={baseCurrency?.code ?? baseCode} onChange={(event) => setBaseCode(event.target.value)} disabled={rates.length === 0} className="min-w-36 rounded-xl border border-slate-200 bg-slate-50 px-3 py-2.5 text-sm font-semibold text-slate-700 outline-none focus:border-orange-300 focus:bg-surface focus:ring-2 focus:ring-orange-100">
              {rates.map((currency) => <option key={currency.code} value={currency.code}>{currencyFlag(currency.code)} {currency.code} · {currencyName(currency)}</option>)}
            </select>
            <label className="relative block min-w-0 flex-1 sm:w-64 sm:flex-none">
              <span className="sr-only">Search currencies</span>
              <svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" className="absolute left-3 top-1/2 size-4 -translate-y-1/2 text-slate-400"><circle cx="10.8" cy="10.8" r="6.8" /><path d="m16 16 4 4" /></svg>
              <input value={search} onChange={(event) => { setSearch(event.target.value); setPage(1); }} placeholder="Search currency" className="w-full rounded-xl border border-slate-200 bg-slate-50 py-2.5 pl-9 pr-3 text-sm outline-none transition placeholder:text-slate-400 focus:border-orange-300 focus:bg-surface focus:ring-2 focus:ring-orange-100" />
            </label>
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full min-w-[680px] text-left">
            <thead className="bg-slate-50 text-[11px] font-semibold uppercase tracking-wide text-slate-400">
              <tr><th className="px-6 py-3">Currency</th><th className="px-6 py-3">1 {baseCurrency?.code ?? baseCode} equals</th><th className="px-6 py-3">1 unit equals {baseCurrency?.code ?? baseCode}</th><th className="px-6 py-3">Status</th></tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {loading && rates.length === 0 ? Array.from({ length: 5 }, (_, index) => <tr key={index}><td colSpan={4} className="px-6 py-5"><span className="block h-4 animate-pulse rounded bg-slate-100" /></td></tr>) : pageRates.map((currency) => {
                const isBaseCurrency = currency.code === (baseCurrency?.code ?? baseCode);
                const rate = isBaseCurrency ? 1 : currency.rate !== null && baseUsdRate !== null && baseUsdRate > 0 ? currency.rate / baseUsdRate : null;
                const inverse = rate && rate > 0 ? 1 / rate : null;
                return <tr key={currency.code} className={`transition hover:bg-orange-50/30 ${isBaseCurrency ? "bg-orange-50/40" : ""}`}>
                  <td className="px-6 py-4"><div className="flex items-center gap-3"><span aria-hidden="true" className={`flex size-10 items-center justify-center rounded-xl text-xl ${isBaseCurrency ? "bg-orange-100" : "bg-slate-100"}`}>{currencyFlag(currency.code)}</span><span><span className="block text-sm font-semibold text-slate-900">{currency.code}{isBaseCurrency && <span className="ml-2 rounded-full bg-orange-100 px-2 py-0.5 text-[10px] font-semibold uppercase text-orange-700">Base</span>}</span><span className="mt-0.5 block text-xs text-slate-500">{currencyName(currency)}</span></span></div></td>
                  <td className="px-6 py-4"><span className="text-sm font-semibold tabular-nums text-slate-900">{rate === null ? "—" : `${currencySymbol(currency)} ${formatRate(rate)}`}</span><span className="ml-1 text-xs text-slate-400">{currency.code}</span></td>
                  <td className="px-6 py-4"><span className="text-sm tabular-nums text-slate-700">{inverse === null ? "—" : `${baseCurrency ? currencySymbol(baseCurrency) : "$"} ${formatRate(inverse)}`}</span><span className="ml-1 text-xs text-slate-400">{baseCurrency?.code ?? baseCode}</span></td>
                  <td className="px-6 py-4">{rate === null ? <span className="rounded-full bg-amber-50 px-2.5 py-1 text-xs font-medium text-amber-700">Unavailable</span> : <span className="inline-flex items-center gap-1.5 text-xs font-medium text-emerald-700"><span className="size-1.5 rounded-full bg-emerald-500" />Available</span>}</td>
                </tr>;
              })}
              {!loading && visibleRates.length === 0 && <tr><td colSpan={4} className="px-6 py-12 text-center text-sm text-slate-500">{rates.length ? "No currencies match your search." : "No active currencies found. Add currencies in Currencies & rates to see them here."}</td></tr>}
            </tbody>
          </table>
        </div>
        <Pagination page={page} total={visibleRates.length} label="currencies" onChange={setPage} className="sm:px-6" />
      </section>}
    </section>
  );
}
