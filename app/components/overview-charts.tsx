"use client";

import {
  useEffect,
  useId,
  useRef,
  useState,
  type KeyboardEvent,
  type PointerEvent,
  type ReactNode,
} from "react";
import { useT } from "@/lib/i18n";

/**
 * Chart colours live in globals.css with a light and a dark value each. The
 * order matters: neighbours (including last to first) stay distinguishable for
 * colour-blind readers, so keep the order when editing.
 */
export const categoryColors = [
  "var(--chart-1)",
  "var(--chart-2)",
  "var(--chart-3)",
  "var(--chart-4)",
  "var(--chart-5)",
  "var(--chart-6)",
  "var(--chart-7)",
];
export const otherColor = "var(--chart-other)";
export const incomeColor = "var(--chart-income)";
export const expenseColor = "var(--chart-expense)";
export const balanceColor = "var(--chart-balance)";
export const averageColor = "var(--color-slate-900)";
export const previousColor = "var(--color-slate-400)";

const surface = "var(--surface)";
const gridColor = "var(--color-slate-200)";
const axisColor = "var(--color-slate-400)";
const mutedInk = "var(--color-slate-500)";
const strongInk = "var(--color-slate-900)";

export type TrendSeries = {
  label: string;
  color: string;
  values: number[];
  area?: boolean;
  muted?: boolean;
};

export type SpendingSegment = {
  key: string;
  label: string;
  color: string;
  value: number;
};

export type SpendingBucket = {
  label: string;
  fullLabel: string;
  income: number;
  expense: number;
  /** Running average so far; null for buckets that are still in the future. */
  average: number | null;
  segments: SpendingSegment[];
};

export type DonutSlice = {
  key: string;
  label: string;
  color: string;
  value: number;
};

type Point = { x: number; y: number };
type FormatValue = (value: number) => string;

function useWidth() {
  const ref = useRef<HTMLDivElement>(null);
  const [width, setWidth] = useState(0);

  useEffect(() => {
    const element = ref.current;
    if (!element) {
      return;
    }
    const observer = new ResizeObserver(([entry]) =>
      setWidth(entry.contentRect.width),
    );
    observer.observe(element);
    return () => observer.disconnect();
  }, []);

  return [ref, width] as const;
}

function niceTicks(max: number, count: number): number[] {
  if (max <= 0) {
    return [0];
  }
  const rough = max / count;
  const magnitude = 10 ** Math.floor(Math.log10(rough));
  const step =
    ([1, 2, 2.5, 5, 10].find((factor) => factor * magnitude >= rough) ?? 10) *
    magnitude;
  return Array.from(
    { length: Math.ceil(max / step) + 1 },
    (_, index) => index * step,
  );
}

function formatTick(value: number, max: number): string {
  return max >= 10_000
    ? value.toLocaleString(undefined, {
        notation: "compact",
        maximumFractionDigits: 1,
      })
    : value.toLocaleString(undefined, { maximumFractionDigits: 2 });
}

/** Monotone cubic curve: smooth, but never overshoots the real values. */
function smoothPath(points: Point[]): string {
  if (!points.length) {
    return "";
  }
  const slopes = points
    .slice(1)
    .map(
      (point, index) =>
        (point.y - points[index].y) / (point.x - points[index].x || 1),
    );
  const tangents = points.map((_, index) => {
    const before = slopes[index - 1];
    const after = slopes[index];
    if (before === undefined || after === undefined) {
      return before ?? after ?? 0;
    }
    return before * after <= 0 ? 0 : (2 * before * after) / (before + after);
  });

  return points.slice(1).reduce((path, point, index) => {
    const from = points[index];
    const third = (point.x - from.x) / 3;
    return `${path}C${from.x + third},${from.y + tangents[index] * third} ${
      point.x - third
    },${point.y - tangents[index + 1] * third} ${point.x},${point.y}`;
  }, `M${points[0].x},${points[0].y}`);
}

function moveIndex(
  event: KeyboardEvent,
  current: number | null,
  count: number,
  columns?: number,
): number | null | undefined {
  if (event.key === "Escape") {
    return null;
  }
  const last = count - 1;
  const next: Record<string, number> = {
    ArrowLeft: Math.max(0, (current ?? count) - 1),
    ArrowRight: Math.min(last, (current ?? -1) + 1),
    Home: 0,
    End: last,
    ...(columns && {
      ArrowUp: Math.max(0, (current ?? count) - (current === null ? 1 : columns)),
      ArrowDown: Math.min(last, current === null ? 0 : current + columns),
    }),
  };
  return next[event.key];
}

/** Shared frame: measures width, tracks the active index, hosts the tooltip. */
function ChartFrame({
  label,
  height,
  count,
  indexAt,
  tooltip,
  children,
}: {
  label: string;
  height: number;
  count: number;
  indexAt: (x: number, width: number) => number;
  tooltip: (index: number) => { x: (width: number) => number; body: ReactNode };
  children: (width: number, active: number | null) => ReactNode;
}) {
  const t = useT();
  const [ref, width] = useWidth();
  const [selected, setSelected] = useState<number | null>(null);
  const active = selected !== null && selected < count ? selected : null;

  function track(event: PointerEvent<HTMLDivElement>) {
    const left = event.currentTarget.getBoundingClientRect().left;
    const index = indexAt(event.clientX - left, width);
    setSelected(Math.max(0, Math.min(count - 1, index)));
  }

  const tip = active !== null && width > 0 ? tooltip(active) : null;
  const tipX = tip ? tip.x(width) : 0;

  return (
    <div
      ref={ref}
      role="group"
      aria-label={`${label}. ${t("Use the left and right arrow keys to read values.")}`}
      tabIndex={0}
      className="relative w-full touch-pan-y rounded-lg outline-none focus-visible:ring-2 focus-visible:ring-orange-400/70"
      style={{ height }}
      onPointerDown={track}
      onPointerMove={track}
      onPointerLeave={() => setSelected(null)}
      onBlur={() => setSelected(null)}
      onKeyDown={(event) => {
        const next = moveIndex(event, active, count);
        if (next !== undefined) {
          event.preventDefault();
          setSelected(next);
        }
      }}
    >
      {width > 0 && (
        <svg width={width} height={height} aria-hidden="true" className="block">
          {children(width, active)}
        </svg>
      )}
      {tip && (
        <div
          role="status"
          className="pointer-events-none absolute top-0 z-10 w-max max-w-60 rounded-xl border border-slate-200 bg-surface/95 px-3 py-2.5 text-xs text-slate-700 shadow-xl shadow-black/10"
          style={{
            left: tipX,
            // Slides from left-aligned to right-aligned so it never leaves the card.
            transform: `translateX(-${(tipX / width) * 100}%)`,
          }}
        >
          {tip.body}
        </div>
      )}
    </div>
  );
}

function TooltipRow({
  color,
  label,
  value,
}: {
  color: string;
  label: string;
  value: string;
}) {
  return (
    <div className="mt-1.5 flex items-center gap-2">
      <i
        className="h-0.5 w-3 shrink-0 rounded-full"
        style={{ backgroundColor: color }}
      />
      <span className="min-w-0 flex-1 truncate text-slate-500">{label}</span>
      <span className="pl-2 font-semibold tabular-nums text-slate-900">
        {value}
      </span>
    </div>
  );
}

export function TrendChart({
  label,
  labels,
  series,
  height,
  formatValue,
  sparkline = false,
}: {
  label: string;
  labels: string[];
  series: TrendSeries[];
  height: number;
  formatValue: FormatValue;
  /** Hides both axes and zooms into the value range. */
  sparkline?: boolean;
}) {
  const id = useId();
  const count = labels.length;
  const values = series.flatMap((item) => item.values);
  const rawMax = Math.max(0, ...values);
  const ticks = niceTicks(rawMax, 3);
  const top = 10;
  const bottom = height - (sparkline ? 6 : 24);
  const inset = 6;
  const left = sparkline
    ? inset
    : 12 +
      7 * Math.max(...ticks.map((tick) => formatTick(tick, rawMax).length));

  const low = sparkline ? Math.min(...values) : 0;
  const high = sparkline ? Math.max(...values) : (ticks.at(-1) ?? 0);
  const span = high - low;

  const xAt = (index: number, width: number) =>
    left + (index / Math.max(count - 1, 1)) * (width - left - inset);
  const yAt = (value: number) =>
    span > 0
      ? bottom - ((value - low) / span) * (bottom - top)
      : sparkline
        ? (top + bottom) / 2
        : bottom;

  return (
    <ChartFrame
      label={label}
      height={height}
      count={count}
      indexAt={(x, width) =>
        Math.round(((x - left) / (width - left - inset)) * (count - 1))
      }
      tooltip={(index) => ({
        x: (width) => xAt(index, width),
        body: (
          <>
            <p className="font-medium text-slate-900">{labels[index]}</p>
            {series.map((item) => (
              <TooltipRow
                key={item.label}
                color={item.color}
                label={item.label}
                value={formatValue(item.values[index])}
              />
            ))}
          </>
        ),
      })}
    >
      {(width, active) => {
        const tickCount = Math.min(count, width < 280 ? 2 : 3);
        const xTicks = Array.from({ length: tickCount }, (_, index) =>
          Math.round((index / Math.max(tickCount - 1, 1)) * (count - 1)),
        );
        return (
          <>
            <defs>
              {series.map((item, index) => (
                <linearGradient
                  key={item.label}
                  id={`${id}-area-${index}`}
                  x1="0"
                  x2="0"
                  y1="0"
                  y2="1"
                >
                  <stop offset="0%" stopColor={item.color} stopOpacity="0.42" />
                  <stop offset="100%" stopColor={item.color} stopOpacity="0.02" />
                </linearGradient>
              ))}
            </defs>
            {!sparkline &&
              ticks.map((tick) => (
                <g key={tick}>
                  <line
                    x1={left}
                    x2={width - inset}
                    y1={yAt(tick)}
                    y2={yAt(tick)}
                    stroke={tick === 0 ? axisColor : gridColor}
                  />
                  <text
                    x={left - 8}
                    y={yAt(tick) + 4}
                    textAnchor="end"
                    fontSize="11"
                    fill={mutedInk}
                  >
                    {formatTick(tick, rawMax)}
                  </text>
                </g>
              ))}
            {!sparkline &&
              xTicks.map((tick, index) => (
                <text
                  key={tick}
                  x={xAt(tick, width)}
                  y={height - 6}
                  textAnchor={
                    index === 0
                      ? "start"
                      : index === xTicks.length - 1
                        ? "end"
                        : "middle"
                  }
                  fontSize="11"
                  fill={mutedInk}
                >
                  {labels[tick]}
                </text>
              ))}
            {active !== null && (
              <line
                x1={xAt(active, width)}
                x2={xAt(active, width)}
                y1={top}
                y2={bottom}
                stroke={mutedInk}
                strokeOpacity="0.6"
              />
            )}
            {series.map((item, index) => {
              const path = smoothPath(
                item.values.map((value, position) => ({
                  x: xAt(position, width),
                  y: yAt(value),
                })),
              );
              const marker = active ?? count - 1;
              return (
                <g key={item.label}>
                  {item.area && (
                    <path
                      d={`${path}L${xAt(count - 1, width)},${bottom}L${xAt(0, width)},${bottom}Z`}
                      fill={`url(#${id}-area-${index})`}
                    />
                  )}
                  <path
                    d={path}
                    fill="none"
                    stroke={item.color}
                    strokeWidth="2"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                  />
                  {(active !== null || !item.muted) && (
                    <circle
                      cx={xAt(marker, width)}
                      cy={yAt(item.values[marker])}
                      r="4.5"
                      fill={item.color}
                      stroke={surface}
                      strokeWidth="2"
                    />
                  )}
                </g>
              );
            })}
          </>
        );
      }}
    </ChartFrame>
  );
}

/** A bar segment whose top and bottom corners can be rounded separately. */
function barPath(
  x: number,
  y: number,
  width: number,
  height: number,
  topRadius: number,
  bottomRadius: number,
): string {
  const limit = Math.min(width / 2, height / 2);
  const top = Math.min(topRadius, limit);
  const bottom = Math.min(bottomRadius, limit);
  return [
    `M${x},${y + top}q0,${-top} ${top},${-top}`,
    `h${width - 2 * top}q${top},0 ${top},${top}`,
    `v${height - top - bottom}q0,${bottom} ${-bottom},${bottom}`,
    `h${2 * bottom - width}q${-bottom},0 ${-bottom},${-bottom}Z`,
  ].join("");
}

export function SpendingChart({
  label,
  buckets,
  averageLabel,
  focusedKey,
  formatValue,
  height = 324,
}: {
  label: string;
  buckets: SpendingBucket[];
  averageLabel: string;
  focusedKey: string | null;
  formatValue: FormatValue;
  height?: number;
}) {
  const count = buckets.length;
  const rawMax = Math.max(0, ...buckets.map((bucket) => bucket.expense));
  const ticks = niceTicks(rawMax, 4);
  const max = ticks.at(-1) ?? 0;
  const top = 12;
  const bottom = height - 28;
  const left =
    12 + 7 * Math.max(...ticks.map((tick) => formatTick(tick, rawMax).length));
  const yAt = (value: number) =>
    max > 0 ? bottom - (value / max) * (bottom - top) : bottom;
  const slotAt = (width: number) => (width - left) / count;
  const centerAt = (index: number, width: number) =>
    left + slotAt(width) * (index + 0.5);

  return (
    <ChartFrame
      label={label}
      height={height}
      count={count}
      indexAt={(x, width) => Math.floor((x - left) / slotAt(width))}
      tooltip={(index) => {
        const bucket = buckets[index];
        return {
          x: (width) => centerAt(index, width),
          body: (
            <>
              <p className="text-slate-500">{bucket.fullLabel}</p>
              <p className="mt-0.5 text-sm font-semibold text-slate-900">
                {formatValue(bucket.expense)}
              </p>
              {bucket.segments.map((segment) => (
                <TooltipRow
                  key={segment.key}
                  color={segment.color}
                  label={segment.label}
                  value={formatValue(segment.value)}
                />
              ))}
              {bucket.average !== null && (
                <TooltipRow
                  color={averageColor}
                  label={averageLabel}
                  value={formatValue(bucket.average)}
                />
              )}
            </>
          ),
        };
      }}
    >
      {(width, active) => {
        const slot = slotAt(width);
        const barWidth = Math.max(3, Math.min(22, slot * 0.64));
        const longestLabel = Math.max(
          ...buckets.map((bucket) => bucket.label.length),
        );
        const labelEvery = Math.ceil((longestLabel * 7 + 8) / slot);
        const averagePoints = buckets.flatMap((bucket, index) =>
          bucket.average === null
            ? []
            : [{ x: centerAt(index, width), y: yAt(bucket.average) }],
        );
        return (
          <>
            {ticks.map((tick) => (
              <g key={tick}>
                <line
                  x1={left}
                  x2={width}
                  y1={yAt(tick)}
                  y2={yAt(tick)}
                  stroke={tick === 0 ? axisColor : gridColor}
                />
                <text
                  x={left - 8}
                  y={yAt(tick) + 4}
                  textAnchor="end"
                  fontSize="11"
                  fill={mutedInk}
                >
                  {formatTick(tick, rawMax)}
                </text>
              </g>
            ))}
            {active !== null && (
              <rect
                x={centerAt(active, width) - slot / 2}
                y={top}
                width={slot}
                height={bottom - top}
                rx="6"
                fill="#ffffff"
                fillOpacity="0.05"
              />
            )}
            {buckets.map((bucket, index) => {
              const center = centerAt(index, width);
              const starts = bucket.segments.map((_, position) =>
                bucket.segments
                  .slice(0, position)
                  .reduce((total, segment) => total + segment.value, 0),
              );
              return (
                <g key={bucket.fullLabel}>
                  {bucket.expense > 0 && (
                    <g>
                      {bucket.segments.map((segment, position) => {
                        const y = yAt(starts[position] + segment.value);
                        const full = yAt(starts[position]) - y;
                        const gap = position > 0 && full > 4 ? 2 : 0;
                        return (
                          <path
                            key={segment.key}
                            d={barPath(
                              center - barWidth / 2,
                              y,
                              barWidth,
                              Math.max(full - gap, 1),
                              position === bucket.segments.length - 1 ? 6 : 0,
                              position === 0 ? 6 : 0,
                            )}
                            fill={segment.color}
                            opacity={
                              focusedKey && focusedKey !== segment.key ? 0.2 : 1
                            }
                            className="transition-opacity duration-200"
                          />
                        );
                      })}
                    </g>
                  )}
                  {index % labelEvery === 0 && (
                    <text
                      x={center}
                      y={height - 8}
                      textAnchor="middle"
                      fontSize="11"
                      fill={active === index ? strongInk : mutedInk}
                    >
                      {bucket.label}
                    </text>
                  )}
                </g>
              );
            })}
            {/* Dark halo keeps the line readable where it crosses a bar. */}
            {averagePoints.length > 1 &&
              [
                { stroke: surface, strokeWidth: 6 },
                { stroke: averageColor, strokeWidth: 2 },
              ].map((line) => (
                <path
                  key={line.stroke}
                  d={smoothPath(averagePoints)}
                  fill="none"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  {...line}
                />
              ))}
          </>
        );
      }}
    </ChartFrame>
  );
}

const HEAT_LEVELS = 4;

/**
 * Ranks a value among the others, 1 (least) to 4 (most). Ranking keeps
 * ordinary days apart even when one day is far larger than the rest.
 */
function heatLevel(value: number, values: number[]): number {
  const spending = values.filter((item) => item > 0);
  const rank = spending.filter((item) => item <= value).length;
  return value > 0 ? Math.ceil((rank / spending.length) * HEAT_LEVELS) : 0;
}

/** One tile per day (or month), filled more strongly the more was spent. */
export function SpendingCalendar({
  label,
  buckets,
  columns,
  focusedKey,
  formatValue,
  formatTile,
}: {
  label: string;
  buckets: SpendingBucket[];
  columns: number;
  focusedKey: string | null;
  formatValue: FormatValue;
  /** Short form that fits inside a tile. */
  formatTile: FormatValue;
}) {
  const t = useT();
  const [active, setActive] = useState<number | null>(null);
  const values = buckets.map((bucket) =>
    focusedKey
      ? (bucket.segments.find((segment) => segment.key === focusedKey)?.value ?? 0)
      : bucket.expense,
  );
  const rows = Math.ceil(buckets.length / columns);
  // Buckets still in the future have no average, so the last one with it is now.
  const current = buckets.filter((bucket) => bucket.average !== null).length - 1;

  return (
    <div className="flex flex-1 flex-col">
      <div
        role="group"
        aria-label={`${label}. ${t("Use the arrow keys to read values.")}`}
        tabIndex={0}
        className="grid flex-1 touch-pan-y gap-1 rounded-lg outline-none focus-visible:ring-2 focus-visible:ring-orange-400/70 sm:gap-1.5"
        style={{
          gridTemplateColumns: `repeat(${columns}, minmax(0, 1fr))`,
          gridAutoRows: "minmax(3.25rem, 1fr)",
        }}
        onPointerLeave={() => setActive(null)}
        onBlur={() => setActive(null)}
        onKeyDown={(event) => {
          const next = moveIndex(event, active, buckets.length, columns);
          if (next !== undefined) {
            event.preventDefault();
            setActive(next);
          }
        }}
      >
        {buckets.map((bucket, index) => {
          const value = values[index];
          const level = heatLevel(value, values);
          const column = index % columns;
          const future = index > current;
          return (
            <div
              key={bucket.fullLabel}
              aria-current={index === current ? "date" : undefined}
              onPointerEnter={() => setActive(index)}
              onPointerDown={() => setActive(index)}
              className={`relative flex min-w-0 flex-col justify-between rounded-lg border px-1.5 py-1.5 sm:px-2.5 ${
                level ? "border-transparent" : "border-slate-200"
              } ${future ? "text-slate-400" : "text-slate-600"} ${
                active === index
                  ? "outline-2 outline-slate-500"
                  : index === current
                    ? "outline-2 outline-orange-500"
                    : ""
              }`}
              style={
                level
                  ? {
                      backgroundColor: `var(--heat-${level})`,
                      color: `var(--heat-ink-${level})`,
                    }
                  : undefined
              }
            >
              <span className={`text-xs leading-4 sm:text-sm sm:leading-5 ${level ? "opacity-75" : ""}`}>
                {bucket.label}
              </span>
              <span className="truncate text-[11px] font-medium leading-4 tabular-nums sm:text-sm sm:leading-5">
                {value > 0 ? (
                  formatTile(value)
                ) : (
                  <>
                    <span aria-hidden="true">–</span>
                    <span className="sr-only">{t("No spending")}</span>
                  </>
                )}
              </span>
              {active === index && (
                <div
                  role="status"
                  className={`pointer-events-none absolute z-20 w-max max-w-60 rounded-xl border border-slate-200 bg-surface px-3 py-2.5 text-xs text-slate-700 shadow-xl shadow-black/10 ${
                    Math.floor(index / columns) < rows / 2
                      ? "top-full mt-1.5"
                      : "bottom-full mb-1.5"
                  } ${
                    column < columns / 3
                      ? "left-0"
                      : column >= (columns * 2) / 3
                        ? "right-0"
                        : "left-1/2 -translate-x-1/2"
                  }`}
                >
                  <p className="text-slate-500">{bucket.fullLabel}</p>
                  <p className="mt-0.5 text-sm font-semibold text-slate-900">
                    {formatValue(bucket.expense)}
                  </p>
                  {bucket.segments.map((segment) => (
                    <TooltipRow
                      key={segment.key}
                      color={segment.color}
                      label={segment.label}
                      value={formatValue(segment.value)}
                    />
                  ))}
                </div>
              )}
            </div>
          );
        })}
      </div>
      <p className="mt-3 flex items-center justify-end gap-1 text-xs text-slate-500">
        <span className="mr-1">{t("Less")}</span>
        {Array.from({ length: HEAT_LEVELS }, (_, index) => (
          <i
            key={index}
            className="size-3 rounded-sm"
            style={{ backgroundColor: `var(--heat-${index + 1})` }}
          />
        ))}
        <span className="ml-1">{t("More")}</span>
      </p>
    </div>
  );
}

function arcPath(
  start: number,
  end: number,
  inner: number,
  outer: number,
  startInset: (radius: number) => number,
): string {
  const at = (radius: number, angle: number) =>
    `${120 + radius * Math.sin(angle)},${120 - radius * Math.cos(angle)}`;
  const outerInset = startInset(outer);
  const innerInset = startInset(inner);
  const large = end - start - 2 * outerInset > Math.PI ? 1 : 0;
  return [
    `M${at(outer, start + outerInset)}`,
    `A${outer},${outer} 0 ${large} 1 ${at(outer, end - outerInset)}`,
    `L${at(inner, end - innerInset)}`,
    `A${inner},${inner} 0 ${large} 0 ${at(inner, start + innerInset)}Z`,
  ].join("");
}

/** The centre doubles as the readout, so nothing ever covers the ring. */
export function CategoryDonut({
  slices,
  focusedKey,
  onSelect,
  children,
}: {
  slices: DonutSlice[];
  focusedKey: string | null;
  onSelect: (key: string) => void;
  children: (activeKey: string | null) => ReactNode;
}) {
  const [hoveredKey, setHoveredKey] = useState<string | null>(null);
  const total = slices.reduce((sum, slice) => sum + slice.value, 0);
  const activeKey =
    slices.find((slice) => slice.key === hoveredKey)?.key ?? focusedKey;
  const inner = 76;
  const outer = 112;
  const corner = 3;

  return (
    <div className="relative mx-auto aspect-square w-full max-w-72">
      {/* Pointer shortcut only: the legend buttons offer the same choices to keyboards. */}
      <svg viewBox="0 0 240 240" aria-hidden="true" className="size-full">
        {(slices.length < 2 || total <= 0) && (
          <circle
            cx="120"
            cy="120"
            r={(inner + outer) / 2}
            fill="none"
            stroke={slices[0]?.color ?? gridColor}
            strokeWidth={outer - inner}
          />
        )}
        {slices.length > 1 &&
          total > 0 &&
          slices.map((slice, index) => {
            const before = slices
              .slice(0, index)
              .reduce((sum, item) => sum + item.value, 0);
            const start = (before / total) * Math.PI * 2;
            const end = ((before + slice.value) / total) * Math.PI * 2;
            const rounded = (end - start) * inner > 2 * (corner + 1) + 2;
            const inset = rounded
              ? corner + 1
              : Math.min(1, ((end - start) * inner) / 4);
            const edge = rounded ? corner : 0;
            return (
              <path
                key={slice.key}
                d={arcPath(
                  start,
                  end,
                  inner + edge,
                  outer - edge,
                  (radius) => inset / radius,
                )}
                fill={slice.color}
                stroke={slice.color}
                strokeWidth={edge * 2}
                strokeLinejoin="round"
                opacity={activeKey && activeKey !== slice.key ? 0.28 : 1}
                className="cursor-pointer transition-opacity duration-200"
                onPointerEnter={() => setHoveredKey(slice.key)}
                onPointerLeave={() => setHoveredKey(null)}
                onClick={() => onSelect(slice.key)}
              />
            );
          })}
      </svg>
      <div className="pointer-events-none absolute inset-[21%] flex flex-col items-center justify-center text-center">
        {children(activeKey)}
      </div>
    </div>
  );
}
