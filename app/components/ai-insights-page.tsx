"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { aiApi, ApiError, type AiInsight } from "@/lib/api";
import { isPageCached, useCachedState } from "@/lib/page-cache";
import { Pagination, usePagination } from "./pagination";
import { SkeletonList } from "./motion";
import { PandaEmpty } from "./panda";
import { PandaLoader } from "./panda-loader";
import { useT } from "@/lib/i18n";
import { formatDate as formatDateFor } from "@/lib/language";

type AiInsightsPageProps = { onOpenAssistant: () => void };

function insightParts(content: string) {
  const match = content.match(/Recommended next step:\s*/i);
  if (!match || match.index === undefined) return { observation: content.trim(), recommendation: "Review this insight and choose a next step that fits your plans." };
  return {
    observation: content.slice(0, match.index).replace(/^What I noticed:\s*/i, "").trim(),
    recommendation: content.slice(match.index + match[0].length).trim(),
  };
}

function formatDate(value: string | null) {
  if (!value) return null;
  const date = new Date(`${value.slice(0, 10)}T00:00:00`);
  return Number.isNaN(date.getTime()) ? value : formatDateFor(date, { dateStyle: "medium" });
}

const priorityStyles: Record<AiInsight["priority"], string> = {
  high: "bg-rose-50 text-rose-700 ring-rose-200",
  medium: "bg-amber-50 text-amber-800 ring-amber-200",
  low: "bg-emerald-50 text-emerald-700 ring-emerald-200",
};

export function AiInsightsPage({ onOpenAssistant }: AiInsightsPageProps) {
  const t = useT();
  const [insights, setInsights] = useCachedState<AiInsight[]>("insights", []);
  const [selectedId, setSelectedId] = useCachedState<number | null>("insights:selected", null);
  /** Small screens show the list or one insight; large screens show both. */
  const [detailOpen, setDetailOpen] = useCachedState("insights:detail-open", false);
  const panelRef = useRef<HTMLDivElement>(null);
  const { pageItems, page, setPage } = usePagination(insights, "insights");
  const [loading, setLoading] = useState(() => !isPageCached("insights"));
  /** Goes up with every change made here, so an older answer cannot undo it. */
  const changesRef = useRef(0);
  const [generating, setGenerating] = useState(false);
  const [busyId, setBusyId] = useState<number | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const refresh = useCallback(async () => {
    const response = await aiApi.insights();
    setInsights(response.data);
    setSelectedId((current) => current && response.data.some((insight) => insight.id === current) ? current : response.data[0]?.id ?? null);
  }, [setInsights, setSelectedId]);

  useEffect(() => {
    let active = true;
    const changes = changesRef.current;
    aiApi.insights().then((response) => {
      if (!active || changes !== changesRef.current) return;
      setInsights(response.data);
      setSelectedId((current) => response.data.some((insight) => insight.id === current) ? current : response.data[0]?.id ?? null);
    }).catch((caught: unknown) => {
      if (active) setError(caught instanceof ApiError ? caught.message : "Unable to load your financial insights.");
    }).finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [setInsights, setSelectedId]);

  const selected = useMemo(() => insights.find((insight) => insight.id === selectedId) ?? null, [insights, selectedId]);

  function showDetail(open: boolean) {
    setDetailOpen(open);
    // Only small screens swap the two, and only they need to go back to the top.
    if (!window.matchMedia("(min-width: 1024px)").matches) {
      window.requestAnimationFrame(() => panelRef.current?.scrollIntoView({ block: "start" }));
    }
  }

  async function generate() {
    setGenerating(true);
    setError(null);
    setNotice(null);
    try {
      const generated = await aiApi.generateInsights();
      changesRef.current += 1;
      await refresh();
      if (generated[0]) setSelectedId(generated[0].id);
      setDetailOpen(false);
      setPage(1);
      setNotice("Your new tips are ready.");
    } catch (caught) {
      setError(caught instanceof ApiError ? caught.message : "Unable to generate financial insights.");
    } finally { setGenerating(false); }
  }

  async function markRead(insight: AiInsight) {
    if (insight.is_read) return;
    setBusyId(insight.id);
    try {
      const updated = await aiApi.markInsightRead(insight.id);
      changesRef.current += 1;
      setInsights((current) => current.map((item) => item.id === updated.id ? updated : item));
    } catch (caught) {
      setError(caught instanceof ApiError ? caught.message : "Unable to update this insight.");
    } finally { setBusyId(null); }
  }

  async function removeInsight(insight: AiInsight) {
    setBusyId(insight.id);
    try {
      await aiApi.deleteInsight(insight.id);
      showDetail(false);
      changesRef.current += 1;
      setInsights((current) => current.filter((item) => item.id !== insight.id));
      setSelectedId((current) => current === insight.id ? insights.find((item) => item.id !== insight.id)?.id ?? null : current);
    } catch (caught) {
      setError(caught instanceof ApiError ? caught.message : "Unable to remove this insight.");
    } finally { setBusyId(null); }
  }

  const parts = selected ? insightParts(selected.content) : null;
  const periodStart = selected ? formatDate(selected.period_start) : null;
  const periodEnd = selected ? formatDate(selected.period_end) : null;

  return (
    <section className="mx-auto max-w-[1400px] space-y-5 sm:space-y-6">
      <header className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-slate-950 sm:text-3xl">{t("Financial insights")}</h1>
          <p className="mt-2 max-w-2xl text-sm leading-6 text-slate-500">{t("Simple next steps from your spending and savings.")}</p>
        </div>
        <div className="grid w-full gap-2 min-[360px]:grid-cols-2 sm:flex sm:w-auto">
          <button type="button" onClick={onOpenAssistant} className="rounded-xl border border-slate-200 bg-surface px-3 py-2.5 text-sm font-semibold text-slate-700 transition hover:bg-slate-50 sm:px-4">{t("Ask the AI assistant")}</button>
          <button type="button" onClick={() => void generate()} disabled={generating} className="rounded-xl bg-orange-500 px-3 py-2.5 text-sm font-semibold text-white shadow-sm transition hover:bg-orange-600 disabled:cursor-wait disabled:opacity-60 sm:px-4">{generating ? t("Analyzing…") : `✦ ${t("Generate insights")}`}</button>
        </div>
      </header>

      {error && <p role="alert" className="rounded-xl border border-red-100 bg-red-50 p-4 text-sm text-red-700">{t(error)}</p>}
      {notice && <p role="status" className="rounded-xl border border-emerald-100 bg-emerald-50 p-4 text-sm text-emerald-800">{t(notice)}</p>}

      <div ref={panelRef} className="grid scroll-mt-24 grid-cols-[minmax(0,1fr)] overflow-hidden rounded-2xl border border-slate-200 bg-surface shadow-sm lg:min-h-[620px] lg:grid-cols-[340px_minmax(0,1fr)]">
        <aside className={`min-w-0 scroll-mt-24 border-slate-200 bg-slate-50/70 lg:block lg:border-r ${selected && detailOpen ? "hidden" : ""}`}>
          <div className="flex items-center justify-between border-b border-slate-200 px-5 py-4">
            <h2 className="text-sm font-semibold text-slate-800">{t("Your recommendations")}</h2>
            <span className="rounded-full bg-surface px-2.5 py-1 text-xs font-medium text-slate-500 ring-1 ring-slate-200">{insights.length}</span>
          </div>
          <div key={page} className="space-y-2 p-3 lg:max-h-[560px] lg:overflow-y-auto">
            {generating && <PandaLoader className="rounded-2xl bg-orange-50/70 py-5" messages={[t("Looking at your spending…"), t("Comparing with last month…"), t("Writing your insights…"), t("Almost done…")]} />}
            {loading ? <SkeletonList rows={3} label={t("Loading your insights")} className="px-3 py-4" /> : insights.length ? pageItems.map((insight) => (
              <button key={insight.id} type="button" onClick={() => { setSelectedId(insight.id); showDetail(true); }} className={`w-full rounded-xl border border-slate-200 bg-surface p-4 text-left transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-orange-400 ${selectedId === insight.id ? "lg:border-orange-200 lg:shadow-sm lg:ring-2 lg:ring-orange-100" : "lg:border-transparent lg:bg-transparent lg:hover:border-slate-200 lg:hover:bg-surface"}`}>
                <span className="flex items-start justify-between gap-2 lg:items-center">
                  <span className="line-clamp-2 min-w-0 text-sm font-semibold text-slate-900">{insight.title}</span>
                  {!insight.is_read && <span className="mt-1.5 size-2 shrink-0 rounded-full bg-orange-500 lg:mt-0" aria-label={t("Unread")} />}
                </span>
                <span className="mt-2 flex flex-wrap items-center gap-2">
                  <span className={`rounded-full px-2 py-0.5 text-[10px] font-bold uppercase ring-1 ${priorityStyles[insight.priority]}`}>{t(`${insight.priority} priority`)}</span>
                  <span className="text-[11px] capitalize text-slate-400">{insight.insight_type}</span>
                </span>
                <span className="mt-2 line-clamp-2 block text-xs leading-5 text-slate-500">{insightParts(insight.content).observation}</span>
              </button>
            )) : <PandaEmpty title={t("No insights yet")} className="px-5 py-8">{t("Generate one to get started.")}</PandaEmpty>}
          </div>
          <Pagination page={page} total={insights.length} label={t("recommendations")} onChange={setPage} />
        </aside>

        <div className={`min-w-0 p-4 sm:p-8 lg:block ${selected && !detailOpen ? "hidden" : ""} ${selected ? "" : "border-t border-slate-200 lg:border-t-0"}`}>
          {selected && (
            <button type="button" onClick={() => showDetail(false)} className="-ml-2 mb-4 inline-flex min-h-11 items-center gap-1.5 rounded-lg px-2 text-sm font-semibold text-orange-700 hover:bg-orange-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-orange-400 lg:hidden">
              <svg aria-hidden="true" viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className="size-4"><path d="m12.5 5-5 5 5 5" /></svg>
              {t("All insights")}
            </button>
          )}
          {selected && parts ? <article className="mx-auto max-w-3xl [overflow-wrap:anywhere]">
            <div className="flex flex-wrap items-center gap-2">
              <span className={`rounded-full px-3 py-1 text-xs font-bold uppercase ring-1 ${priorityStyles[selected.priority]}`}>{t(`${selected.priority} priority`)}</span>
              <span className="rounded-full bg-slate-100 px-3 py-1 text-xs font-medium capitalize text-slate-600">{selected.insight_type}</span>
              <span className="text-xs text-slate-400">{t("Created {date}", { date: formatDateFor(new Date(selected.created_at), { dateStyle: "medium" }) })}</span>
            </div>
            <h2 className="mt-4 text-xl font-semibold leading-tight sm:mt-5 tracking-tight text-slate-950 sm:text-3xl">{selected.title}</h2>
            {(periodStart || periodEnd) && <p className="mt-3 text-sm text-slate-500">{t("Analysis period: {start} to {end}", { start: periodStart ?? "—", end: periodEnd ?? "—" })}</p>}

            <section className="mt-5 rounded-2xl border border-slate-200 bg-slate-50/70 p-4 sm:mt-8 sm:p-6">
              <div className="flex items-center gap-2 text-sm font-semibold text-slate-800"><span className="flex size-7 items-center justify-center rounded-lg bg-slate-200 text-slate-600">◉</span>{t("What we noticed")}</div>
              <p className="mt-3 whitespace-pre-wrap text-sm leading-7 text-slate-600">{parts.observation || selected.content}</p>
            </section>

            <section className="mt-4 rounded-2xl border border-orange-200 bg-gradient-to-br from-orange-50 to-amber-50 p-4 sm:p-6">
              <div className="flex items-center gap-2 text-sm font-semibold text-orange-900"><span className="flex size-7 items-center justify-center rounded-lg bg-surface text-orange-600 shadow-sm">✦</span>{t("A practical next step")}</div>
              <p className="mt-3 whitespace-pre-wrap text-sm leading-7 text-orange-950/80">{t(parts.recommendation)}</p>
            </section>

            <div className="mt-6 flex flex-wrap justify-between gap-3 border-t border-slate-100 pt-5">
              <button type="button" disabled={busyId === selected.id} onClick={() => void removeInsight(selected)} className="rounded-lg px-3 py-2 text-sm font-medium text-slate-500 transition hover:bg-red-50 hover:text-red-700 disabled:opacity-50">{t("Remove insight")}</button>
              {!selected.is_read && <button type="button" disabled={busyId === selected.id} onClick={() => void markRead(selected)} className="rounded-xl bg-slate-900 px-4 py-2.5 text-sm font-semibold text-surface transition hover:bg-slate-700 disabled:opacity-50">{t("Mark as read")}</button>}
            </div>
          </article> : <div className="flex min-h-[320px] lg:min-h-[480px] flex-col items-center justify-center text-center">
            <span className="flex size-16 items-center justify-center rounded-2xl bg-orange-100 text-3xl text-orange-600">✦</span>
            <h2 className="mt-5 text-lg font-semibold text-slate-900">{t("Your next clear step starts here")}</h2>
            <p className="mt-2 max-w-sm text-sm leading-6 text-slate-500">{t("Generate a review for tips made for you.")}</p>
            <button type="button" onClick={() => void generate()} disabled={generating || loading} className="mt-5 rounded-xl bg-orange-500 px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-orange-600 disabled:opacity-50">{generating ? t("Analyzing…") : t("Generate my first insights")}</button>
          </div>}
        </div>
      </div>
    </section>
  );
}
