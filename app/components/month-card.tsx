"use client";

import { useEffect, useRef, useState } from "react";
import { useLanguage, useT } from "@/lib/i18n";
import { formatDate, translateNow as tNow } from "@/lib/language";
import type { Streak } from "@/lib/streak";

export type MonthSummary = {
  month: Date;
  spent: number;
  income: number;
  /** Expenses only. */
  count: number;
  /** Null when nothing came in, so a rate means nothing. */
  savingsRate: number | null;
  top: { name: string; emoji: string; amount: number; share: number } | null;
  biggestDay: { date: Date; amount: number } | null;
};

const W = 1080;
const H = 1920;
const INK = "#1F2937";
const MUTED = "#6B7280";

/** Such as $412, $37.50 or ៛165,000. */
function cardMoney(value: number, symbol: string): string {
  const digits = value < 1000 && !Number.isInteger(Math.round(value * 100) / 100) ? 2 : 0;
  return `${symbol}${value.toLocaleString("en-US", { minimumFractionDigits: digits, maximumFractionDigits: digits })}`;
}

/** The fun line at the bottom, picked from the month's numbers. */
function funLine(summary: MonthSummary): string {
  if (summary.spent <= 0) return tNow("A quiet month... or did you forget to record? 🤔");
  if (summary.savingsRate !== null && summary.savingsRate >= 30) return tNow("Saving like a pro! 🐼💪");
  if (summary.savingsRate !== null && summary.savingsRate < 0) return tNow("Spent more than I earned... next month I'll do better 😅");
  if (summary.top && summary.top.share >= 0.4) return tNow("{category} won this month 😅", { category: summary.top.name });
  return tNow("Recording every day, no money gets lost 🐼");
}

function cssFont(variable: string, fallback: string): string {
  const value = getComputedStyle(document.documentElement).getPropertyValue(variable).trim();
  return value || fallback;
}

function roundRect(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number) {
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, r);
}

/** Writes one line, made smaller until it fits the width. */
function fitText(ctx: CanvasRenderingContext2D, text: string, x: number, y: number, maxWidth: number, size: number, weight: number, family: string, min = 26) {
  let current = size;
  do {
    ctx.font = `${weight} ${current}px ${family}`;
    if (ctx.measureText(text).width <= maxWidth) break;
    current -= 2;
  } while (current > min);
  ctx.fillText(text, x, y, maxWidth);
}

/** Splits at spaces into at most two lines that fit, for the fun line. */
function twoLines(ctx: CanvasRenderingContext2D, text: string, maxWidth: number): string[] {
  if (ctx.measureText(text).width <= maxWidth) return [text];
  const words = text.split(" ");
  let best = [text];
  let bestWidth = Infinity;
  for (let i = 1; i < words.length; i++) {
    const lines = [words.slice(0, i).join(" "), words.slice(i).join(" ")];
    const width = Math.max(...lines.map((line) => ctx.measureText(line).width));
    if (width < bestWidth) {
      best = lines;
      bestWidth = width;
    }
  }
  return best;
}

let pandaImage: Promise<HTMLImageElement> | null = null;
function loadPanda(): Promise<HTMLImageElement> {
  pandaImage ??= new Promise((resolve, reject) => {
    const image = new Image();
    image.onload = () => resolve(image);
    image.onerror = reject;
    image.src = "/sansom-panda.svg";
  });
  return pandaImage;
}

async function drawCard(
  canvas: HTMLCanvasElement,
  summary: MonthSummary,
  streak: Streak,
  symbol: string,
  hideAmounts: boolean,
) {
  const sans = cssFont("--font-sans", "system-ui, sans-serif");
  const family = `${sans}, "Apple Color Emoji", "Segoe UI Emoji", "Noto Color Emoji", sans-serif`;
  // Khmer and Latin both have to be ready before anything is drawn.
  await Promise.all([
    document.fonts.load(`700 60px ${sans}`, "ខែនេះខ្ញុំចាយ Sansom $0123"),
    document.fonts.load(`400 60px ${sans}`, "ខែនេះខ្ញុំចាយ Sansom $0123"),
  ]).catch(() => undefined);
  const panda = await loadPanda().catch(() => null);

  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext("2d");
  if (!ctx) return;
  ctx.textAlign = "center";
  ctx.textBaseline = "alphabetic";

  // Brand orange, with soft light circles.
  const bg = ctx.createLinearGradient(0, 0, 0, H);
  bg.addColorStop(0, "#FDBA74");
  bg.addColorStop(0.35, "#F97316");
  bg.addColorStop(1, "#C2410C");
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, W, H);
  ctx.fillStyle = "rgba(255,247,237,0.10)";
  for (const [x, y, r] of [[930, 170, 260], [120, 760, 200], [980, 1380, 230], [90, 1720, 160]]) {
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();
  }

  // Logo, with a white ring.
  ctx.save();
  ctx.beginPath();
  ctx.arc(W / 2, 250, 140, 0, Math.PI * 2);
  ctx.fillStyle = "#FFF7ED";
  ctx.fill();
  ctx.beginPath();
  ctx.arc(W / 2, 250, 128, 0, Math.PI * 2);
  ctx.clip();
  if (panda) ctx.drawImage(panda, W / 2 - 128, 250 - 128, 256, 256);
  ctx.restore();

  ctx.fillStyle = "rgba(255,255,255,0.85)";
  ctx.font = `600 36px ${family}`;
  ctx.fillText(tNow("My month in money"), W / 2, 470);
  ctx.fillStyle = "#FFFFFF";
  fitText(ctx, formatDate(summary.month, { month: "long", year: "numeric" }), W / 2, 550, 900, 72, 800, family);

  // The headline number.
  ctx.shadowColor = "rgba(124,45,18,0.25)";
  ctx.shadowBlur = 40;
  ctx.shadowOffsetY = 14;
  ctx.fillStyle = "#FFFFFF";
  roundRect(ctx, 80, 610, W - 160, 330, 48);
  ctx.fill();
  ctx.shadowColor = "transparent";
  ctx.fillStyle = MUTED;
  ctx.font = `600 38px ${family}`;
  ctx.fillText(tNow("I spent"), W / 2, 700);
  ctx.fillStyle = INK;
  fitText(ctx, hideAmounts ? "•••" : cardMoney(summary.spent, symbol), W / 2, 845, W - 240, 150, 800, family, 60);
  ctx.fillStyle = MUTED;
  ctx.font = `500 32px ${family}`;
  ctx.fillText(tNow("{count} expenses recorded", { count: summary.count }), W / 2, 905);

  // Four tiles.
  const tiles: { emoji: string; label: string; value: string; note?: string }[] = [
    {
      emoji: summary.top?.emoji ?? "🛍️",
      label: tNow("Spent most on"),
      value: summary.top?.name ?? "—",
      note: summary.top ? (hideAmounts ? `${Math.round(summary.top.share * 100)}%` : cardMoney(summary.top.amount, symbol)) : undefined,
    },
    {
      emoji: "📈",
      label: tNow("Biggest day"),
      value: summary.biggestDay ? formatDate(summary.biggestDay.date, { day: "numeric", month: "short" }) : "—",
      note: summary.biggestDay && !hideAmounts ? cardMoney(summary.biggestDay.amount, symbol) : undefined,
    },
    {
      emoji: "💰",
      label: tNow("Saved"),
      value: summary.savingsRate === null ? "—" : `${Math.round(summary.savingsRate)}%`,
      note: summary.savingsRate === null ? undefined : tNow("of what came in"),
    },
    {
      emoji: "🔥",
      label: tNow("Streak"),
      value: tNow(streak.current === 1 ? "{count} day" : "{count} days", { count: streak.current }),
      note: tNow("Best: {count}", { count: streak.best }),
    },
  ];
  tiles.forEach((tile, index) => {
    const x = index % 2 === 0 ? 80 : 560;
    const y = 990 + Math.floor(index / 2) * 300;
    const w = 440;
    ctx.fillStyle = "rgba(255,255,255,0.93)";
    roundRect(ctx, x, y, w, 270, 40);
    ctx.fill();
    ctx.textAlign = "left";
    ctx.font = `64px ${family}`;
    ctx.fillText(tile.emoji, x + 36, y + 92);
    ctx.fillStyle = MUTED;
    ctx.font = `600 30px ${family}`;
    ctx.fillText(tile.label, x + 36, y + 150, w - 72);
    ctx.fillStyle = INK;
    fitText(ctx, tile.value, x + 36, y + 205, w - 72, 50, 800, family);
    if (tile.note) {
      ctx.fillStyle = "#C2410C";
      ctx.font = `700 30px ${family}`;
      ctx.fillText(tile.note, x + 36, y + 248, w - 72);
    }
    ctx.textAlign = "center";
  });

  // The fun line.
  ctx.fillStyle = "#FFFFFF";
  ctx.font = `800 50px ${family}`;
  const lines = twoLines(ctx, funLine(summary), W - 160);
  lines.forEach((line, index) => fitText(ctx, line, W / 2, 1650 + index * 66 - (lines.length - 1) * 33, W - 160, 50, 800, family, 34));

  // Footer.
  ctx.fillStyle = "rgba(255,255,255,0.95)";
  ctx.font = `800 46px ${family}`;
  ctx.fillText("Sansom", W / 2, 1815);
  ctx.fillStyle = "rgba(255,255,255,0.8)";
  ctx.font = `500 30px ${family}`;
  // The brand line stays as it is in every language.
  ctx.fillText("សន្សំ · Finance", W / 2, 1862);
}

function monthKey(date: Date): string {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}`;
}

/** A picture of one month to save or share, sized for TikTok and stories. */
export function MonthCard({
  thisMonth,
  lastMonth,
  streak,
  currencySymbol,
  onClose,
}: {
  thisMonth: MonthSummary;
  lastMonth: MonthSummary;
  streak: Streak;
  currencySymbol: string;
  onClose: () => void;
}) {
  const t = useT();
  const language = useLanguage();
  const dialogRef = useRef<HTMLDialogElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [which, setWhich] = useState<"this" | "last">("this");
  const [hideAmounts, setHideAmounts] = useState(false);
  const [drawn, setDrawn] = useState<string | null>(null);
  const [status, setStatus] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const summary = which === "this" ? thisMonth : lastMonth;
  const drawKey = [which, hideAmounts, language].join("|");

  useEffect(() => {
    const dialog = dialogRef.current;
    if (dialog && !dialog.open) dialog.showModal();
  }, []);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    let cancelled = false;
    void drawCard(canvas, summary, streak, currencySymbol, hideAmounts).then(() => {
      if (!cancelled) setDrawn(drawKey);
    });
    return () => {
      cancelled = true;
    };
  }, [summary, streak, currencySymbol, hideAmounts, drawKey]);

  async function picture(): Promise<File | null> {
    const canvas = canvasRef.current;
    if (!canvas) return null;
    const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, "image/png"));
    return blob && new File([blob], `sansom-${monthKey(summary.month)}.png`, { type: "image/png" });
  }

  function download(file: File) {
    const url = URL.createObjectURL(file);
    const link = document.createElement("a");
    link.href = url;
    link.download = file.name;
    document.body.append(link);
    link.click();
    link.remove();
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  async function share() {
    setBusy(true);
    setStatus(null);
    try {
      const file = await picture();
      if (!file) return;
      if (navigator.canShare?.({ files: [file] })) {
        await navigator.share({ files: [file], title: t("My month with Sansom") });
      } else {
        download(file);
        setStatus("Saved the picture. You can post it from your downloads.");
      }
    } catch (caughtError) {
      // Closing the share sheet is not an error.
      if (!(caughtError instanceof DOMException && caughtError.name === "AbortError")) {
        setStatus("Could not share the picture. Try Download instead.");
      }
    } finally {
      setBusy(false);
    }
  }

  async function save() {
    const file = await picture();
    if (file) {
      download(file);
      setStatus("Saved the picture. You can post it from your downloads.");
    }
  }

  const toggleClass = (selected: boolean) =>
    `rounded-lg px-3 py-1.5 text-sm font-medium transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-orange-400 ${
      selected ? "bg-surface text-orange-700 shadow-sm" : "text-slate-500 hover:text-slate-900"
    }`;

  return (
    <dialog
      ref={dialogRef}
      aria-labelledby="month-card-title"
      onCancel={(event) => {
        event.preventDefault();
        onClose();
      }}
      onPointerDown={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
      className="mx-auto mb-0 mt-auto max-h-[94dvh] w-full max-w-none overflow-y-auto rounded-t-3xl border border-slate-200 bg-surface p-0 text-slate-900 shadow-2xl backdrop:bg-black/50 sm:my-auto sm:max-w-md sm:rounded-3xl"
    >
      <div className="space-y-4 p-5 pb-[max(1.25rem,env(safe-area-inset-bottom))] sm:p-6">
        <div className="flex items-center justify-between gap-3">
          <div>
            <h2 id="month-card-title" className="text-lg font-semibold tracking-tight">{t("Share my month")}</h2>
            <p className="text-sm text-slate-500">{t("A picture for TikTok, Facebook or Telegram.")}</p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label={t("Close")}
            className="flex size-9 shrink-0 items-center justify-center rounded-full text-slate-500 transition hover:bg-slate-100 hover:text-slate-900 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-orange-400"
          >
            <svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" className="size-5"><path d="m6.5 6.5 11 11M17.5 6.5l-11 11" /></svg>
          </button>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3">
          <div role="group" aria-label={t("Month")} className="flex rounded-xl bg-slate-100 p-1">
            <button type="button" aria-pressed={which === "this"} onClick={() => setWhich("this")} className={toggleClass(which === "this")}>
              {t("This month")}
            </button>
            <button type="button" aria-pressed={which === "last"} onClick={() => setWhich("last")} className={toggleClass(which === "last")}>
              {t("Last month")}
            </button>
          </div>
          <label className="flex cursor-pointer items-center gap-2 text-sm text-slate-700">
            <input
              type="checkbox"
              checked={hideAmounts}
              onChange={(event) => setHideAmounts(event.target.checked)}
              className="size-4 accent-orange-500"
            />
            {t("Hide amounts")}
          </label>
        </div>

        <div className="flex justify-center">
          <canvas
            ref={canvasRef}
            width={W}
            height={H}
            role="img"
            aria-label={t("Your month as a picture")}
            className={`aspect-[9/16] w-full max-w-[280px] rounded-2xl shadow-lg transition-opacity ${drawn === drawKey ? "opacity-100" : "opacity-40"}`}
          />
        </div>

        {status && <p role="status" className="text-center text-sm text-slate-600">{t(status)}</p>}

        <div className="grid grid-cols-2 gap-2">
          <button
            type="button"
            onClick={() => void save()}
            disabled={drawn !== drawKey}
            className="rounded-xl border border-slate-200 px-4 py-3 text-sm font-semibold text-slate-700 transition hover:bg-slate-50 disabled:opacity-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-orange-400"
          >
            {t("Download")}
          </button>
          <button
            type="button"
            onClick={() => void share()}
            disabled={busy || drawn !== drawKey}
            className="rounded-xl bg-orange-500 px-4 py-3 text-sm font-semibold text-white shadow-sm transition hover:bg-orange-600 disabled:opacity-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-orange-400"
          >
            {t("Share")}
          </button>
        </div>
      </div>
    </dialog>
  );
}
