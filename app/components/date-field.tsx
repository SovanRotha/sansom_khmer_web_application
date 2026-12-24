"use client";

import {
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  type KeyboardEvent,
  type RefObject,
} from "react";
import { createPortal } from "react-dom";
import { useT } from "@/lib/i18n";
import { formatDate, KM_DAY_INITIALS, showingKhmer } from "@/lib/language";

type DateFieldProps = {
  name?: string;
  /** Use with `onChange`; leave out to let the form keep the value. */
  value?: string;
  defaultValue?: string;
  onChange?: (value: string) => void;
  required?: boolean;
  /** Latest day that can be chosen, as YYYY-MM-DD. */
  max?: string;
  className?: string;
  inputClassName: string;
};

const WEEKDAYS = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];
const MARGIN = 8;

function pad(value: number): string {
  return String(value).padStart(2, "0");
}

function toKey(date: Date): string {
  return `${String(date.getFullYear()).padStart(4, "0")}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}

function fromKey(key: string): Date | null {
  const match = /^(\d{4})-(\d{2})-(\d{2})/.exec(key);
  return match && Number(match[1]) >= 1000
    ? new Date(Number(match[1]), Number(match[2]) - 1, Number(match[3]))
    : null;
}

/** Moves by whole months and stays in the target month (31 January to 28 February). */
function addMonths(date: Date, months: number): Date {
  const lastDay = new Date(date.getFullYear(), date.getMonth() + months + 1, 0).getDate();
  return new Date(date.getFullYear(), date.getMonth() + months, Math.min(date.getDate(), lastDay));
}

function addDays(date: Date, days: number): Date {
  return new Date(date.getFullYear(), date.getMonth(), date.getDate() + days);
}

/**
 * A normal date input whose browser popup is replaced by the app's own
 * calendar. Typing, validation and form submission stay with the input.
 * Phones keep their built-in picker, which is made for touch.
 */
export function DateField({
  name,
  value,
  defaultValue,
  onChange,
  required,
  max,
  className = "",
  inputClassName,
}: DateFieldProps) {
  const t = useT();
  const wrapperRef = useRef<HTMLSpanElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const buttonRef = useRef<HTMLButtonElement>(null);
  const [popup, setPopup] = useState<{
    container: HTMLElement;
    value: string;
    takeFocus: boolean;
  } | null>(null);

  function open(takeFocus: boolean) {
    const input = inputRef.current;
    if (!input || !wrapperRef.current) return;
    if (window.matchMedia("(hover: none) and (pointer: coarse)").matches) {
      if (takeFocus) input.showPicker?.();
      return;
    }
    setPopup({
      // Inside a dialog the calendar belongs to it, so screen readers can reach it.
      container: wrapperRef.current.closest<HTMLElement>('[role="dialog"]') ?? document.body,
      value: input.value,
      takeFocus,
    });
  }

  function close(returnFocus: boolean) {
    setPopup(null);
    if (returnFocus) buttonRef.current?.focus();
  }

  function setInputValue(nextValue: string) {
    const input = inputRef.current;
    if (!input) return;
    // The native setter plus an event lets React and the form notice the change.
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")?.set?.call(input, nextValue);
    input.dispatchEvent(new Event("input", { bubbles: true }));
  }

  return (
    <span ref={wrapperRef} className={`date-field relative block ${className}`}>
      <input
        ref={inputRef}
        type="date"
        name={name}
        required={required}
        max={max}
        {...(value === undefined ? { defaultValue } : { value })}
        onChange={(event) => {
          const nextValue = event.target.value;
          onChange?.(nextValue);
          setPopup((current) => current && { ...current, value: nextValue });
        }}
        onClick={(event) => {
          if (!window.matchMedia("(hover: none) and (pointer: coarse)").matches) {
            event.preventDefault();
          }
          open(false);
        }}
        onKeyDown={(event) => {
          if (event.key === "Escape" && popup) {
            // Keeps a surrounding dialog open.
            event.preventDefault();
            event.stopPropagation();
            close(false);
          }
        }}
        className={`pr-11 ${inputClassName}`}
      />
      <button
        ref={buttonRef}
        type="button"
        aria-label={t("Open calendar")}
        aria-haspopup="dialog"
        aria-expanded={popup !== null}
        onClick={() => (popup ? close(true) : open(true))}
        className={`absolute inset-y-1 right-1 flex w-9 items-center justify-center rounded-md transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-orange-400 ${
          popup ? "bg-orange-50 text-orange-700" : "text-slate-400 hover:bg-slate-100 hover:text-slate-700"
        }`}
      >
        <svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" className="size-[18px]">
          <path d="M6.5 5.5h11a2 2 0 0 1 2 2v10a2 2 0 0 1-2 2h-11a2 2 0 0 1-2-2v-10a2 2 0 0 1 2-2ZM4.5 10h15M8.5 3.5v4M15.5 3.5v4" />
        </svg>
      </button>
      {popup &&
        createPortal(
          <CalendarPopup
            anchorRef={wrapperRef}
            value={popup.value}
            clearable={!required}
            max={max}
            takeFocus={popup.takeFocus}
            onChange={setInputValue}
            onClose={close}
          />,
          popup.container,
        )}
    </span>
  );
}

function CalendarPopup({
  anchorRef,
  value,
  clearable,
  max,
  takeFocus,
  onChange,
  onClose,
}: {
  anchorRef: RefObject<HTMLElement | null>;
  value: string;
  clearable: boolean;
  max?: string;
  takeFocus: boolean;
  onChange: (value: string) => void;
  onClose: (returnFocus: boolean) => void;
}) {
  const t = useT();
  const popupRef = useRef<HTMLDivElement>(null);
  const moveFocusRef = useRef(takeFocus);
  const onCloseRef = useRef(onClose);
  const [today] = useState(() => new Date());
  const [view, setView] = useState<"days" | "months" | "years">("days");
  const selectedKey = fromKey(value) ? value.slice(0, 10) : "";
  const [moved, setMoved] = useState<{ from: string; date: Date } | null>(null);
  // Follows the field until the user browses; typing a new date takes over again.
  const maxDate = max ? fromKey(max) : null;
  const fallback = maxDate && maxDate < today ? maxDate : today;
  const cursor =
    moved && moved.from === selectedKey ? moved.date : (fromKey(selectedKey) ?? fallback);
  const year = cursor.getFullYear();
  const month = cursor.getMonth();
  const firstYear = year - (year % 12);
  const isDisabled = (key: string) => Boolean(max && key > max);

  function moveTo(date: Date, moveFocus = false) {
    moveFocusRef.current = moveFocus;
    setMoved({ from: selectedKey, date });
  }

  useEffect(() => {
    onCloseRef.current = onClose;
  });

  useLayoutEffect(() => {
    function place() {
      const popup = popupRef.current;
      const anchor = anchorRef.current?.getBoundingClientRect();
      if (!popup || !anchor) return;
      const { offsetWidth: width, offsetHeight: height } = popup;
      const below = anchor.bottom + 6;
      const above = anchor.top - height - 6;
      const top = below + height + MARGIN > window.innerHeight && above >= MARGIN ? above : below;
      popup.style.top = `${Math.max(MARGIN, Math.min(top, window.innerHeight - height - MARGIN))}px`;
      popup.style.left = `${Math.max(MARGIN, Math.min(anchor.left, window.innerWidth - width - MARGIN))}px`;
    }

    place();
    window.addEventListener("resize", place);
    window.addEventListener("scroll", place, true);
    return () => {
      window.removeEventListener("resize", place);
      window.removeEventListener("scroll", place, true);
    };
  }, [anchorRef]);

  useEffect(() => {
    function closeFromOutside(event: Event) {
      const target = event.target as Node;
      if (!popupRef.current?.contains(target) && !anchorRef.current?.contains(target)) {
        onCloseRef.current(false);
      }
    }
    document.addEventListener("pointerdown", closeFromOutside, true);
    document.addEventListener("focusin", closeFromOutside);
    return () => {
      document.removeEventListener("pointerdown", closeFromOutside, true);
      document.removeEventListener("focusin", closeFromOutside);
    };
  }, [anchorRef]);

  useEffect(() => {
    if (moveFocusRef.current) {
      moveFocusRef.current = false;
      popupRef.current?.querySelector<HTMLElement>('[data-cursor="true"]')?.focus();
    }
  });

  function choose(date: Date) {
    const key = toKey(date);
    if (isDisabled(key)) return;
    onChange(key);
    onClose(true);
  }

  function step(direction: 1 | -1, moveFocus = false) {
    const months = view === "days" ? 1 : view === "months" ? 12 : 144;
    moveTo(addMonths(cursor, direction * months), moveFocus);
  }

  function handleGridKeys(event: KeyboardEvent) {
    const perStep = view === "days" ? 0 : view === "months" ? 1 : 12;
    const columns = view === "days" ? 7 : 3;
    const move = (count: number) =>
      view === "days" ? addDays(cursor, count) : addMonths(cursor, count * perStep);
    const next: Record<string, () => void> = {
      ArrowLeft: () => moveTo(move(-1), true),
      ArrowRight: () => moveTo(move(1), true),
      ArrowUp: () => moveTo(move(-columns), true),
      ArrowDown: () => moveTo(move(columns), true),
      PageUp: () => step(-1, true),
      PageDown: () => step(1, true),
    };
    if (next[event.key]) {
      event.preventDefault();
      next[event.key]();
    }
  }

  const firstOfMonth = new Date(year, month, 1);
  const days = Array.from({ length: 42 }, (_, index) =>
    addDays(firstOfMonth, index - firstOfMonth.getDay()),
  );
  const title =
    view === "days"
      ? formatDate(cursor, { month: "long", year: "numeric" })
      : view === "months"
        ? String(year)
        : `${firstYear} – ${firstYear + 11}`;
  const unit = view === "days" ? "month" : view === "months" ? "year" : "12 years";
  const tileClass = (selected: boolean, current: boolean) =>
    `rounded-xl text-sm transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-orange-400 focus-visible:ring-offset-1 disabled:cursor-not-allowed disabled:opacity-35 ${
      selected
        ? "bg-orange-500 font-semibold text-white"
        : current
          ? "font-semibold text-orange-700 ring-1 ring-inset ring-orange-300 enabled:hover:bg-orange-50"
          : "text-slate-700 enabled:hover:bg-orange-50 enabled:hover:text-orange-800"
    }`;
  const footerClass =
    "rounded-lg px-3 py-1.5 text-sm font-semibold transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-orange-400";

  return (
    <div
      ref={popupRef}
      role="dialog"
      aria-label={t("Choose a date")}
      onKeyDown={(event) => {
        if (event.key === "Escape") {
          event.preventDefault();
          event.stopPropagation();
          onClose(true);
        }
      }}
      className="calendar-popup fixed z-50 !m-0 w-76 max-w-[calc(100vw-1rem)] select-none rounded-2xl border border-slate-200 bg-surface p-3 font-normal text-slate-700 shadow-2xl shadow-black/20"
    >
      <div className="flex items-center justify-between gap-1">
        <button
          type="button"
          disabled={view === "years"}
          onClick={() => setView(view === "days" ? "months" : "years")}
          aria-label={view === "years" ? title : t(view === "days" ? "{title}, choose a month" : "{title}, choose a year", { title })}
          className="flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-sm font-semibold text-slate-900 transition enabled:hover:bg-slate-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-orange-400"
        >
          <span aria-live="polite">{title}</span>
          {view !== "years" && (
            <svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className="size-4 text-slate-400">
              <path d="m7 10 5 5 5-5" />
            </svg>
          )}
        </button>
        <div className="flex gap-1">
          {([-1, 1] as const).map((direction) => (
            <button
              key={direction}
              type="button"
              aria-label={t(`${direction < 0 ? "Previous" : "Next"} ${unit}`)}
              onClick={() => step(direction)}
              className="flex size-8 items-center justify-center rounded-lg text-slate-500 transition hover:bg-slate-100 hover:text-slate-900 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-orange-400"
            >
              <svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className="size-4">
                <path d={direction < 0 ? "m14.5 6-6 6 6 6" : "m9.5 6 6 6-6 6"} />
              </svg>
            </button>
          ))}
        </div>
      </div>

      {/* All three views share one height, so the popup never jumps. */}
      <div className="mt-2 h-[16.25rem]" onKeyDown={handleGridKeys}>
        {view === "days" ? (
          <>
            <div aria-hidden="true" className="grid h-8 grid-cols-7 items-center text-center text-xs font-medium text-slate-400">
              {WEEKDAYS.map((weekday, index) => (
                <span key={weekday}>
                  {showingKhmer() ? KM_DAY_INITIALS[index] : weekday.slice(0, 2)}
                </span>
              ))}
            </div>
            <div className="grid grid-cols-7 gap-y-0.5">
              {days.map((day) => {
                const key = toKey(day);
                const isCursor = key === toKey(cursor);
                const outside = day.getMonth() !== month && key !== selectedKey;
                return (
                  <button
                    key={key}
                    type="button"
                    data-cursor={isCursor}
                    tabIndex={isCursor ? 0 : -1}
                    disabled={isDisabled(key)}
                    aria-pressed={key === selectedKey}
                    aria-current={key === toKey(today) ? "date" : undefined}
                    aria-label={formatDate(day, { weekday: "long", year: "numeric", month: "long", day: "numeric" })}
                    onClick={() => choose(day)}
                    className={`mx-auto flex size-9 items-center justify-center tabular-nums ${tileClass(key === selectedKey, key === toKey(today))} ${outside ? "opacity-40" : ""}`}
                  >
                    {day.getDate()}
                  </button>
                );
              })}
            </div>
          </>
        ) : (
          <div className="grid h-full grid-cols-3 gap-2 pt-1">
            {Array.from({ length: 12 }, (_, index) => {
              const inMonths = view === "months";
              const date = inMonths
                ? addMonths(cursor, index - month)
                : addMonths(cursor, (firstYear + index - year) * 12);
              const start = inMonths
                ? new Date(year, index, 1)
                : new Date(firstYear + index, 0, 1);
              const prefix = toKey(start).slice(0, inMonths ? 7 : 4);
              const isCursor = inMonths ? index === month : firstYear + index === year;
              return (
                <button
                  key={prefix}
                  type="button"
                  data-cursor={isCursor}
                  tabIndex={isCursor ? 0 : -1}
                  disabled={isDisabled(toKey(start))}
                  aria-pressed={selectedKey.startsWith(prefix)}
                  onClick={() => {
                    moveTo(date, true);
                    setView(inMonths ? "days" : "months");
                  }}
                  className={tileClass(selectedKey.startsWith(prefix), toKey(today).startsWith(prefix))}
                >
                  {inMonths ? formatDate(start, { month: "short" }) : prefix}
                </button>
              );
            })}
          </div>
        )}
      </div>

      <div className="mt-2 flex items-center justify-between border-t border-slate-100 pt-2">
        {clearable ? (
          <button
            type="button"
            onClick={() => {
              onChange("");
              onClose(true);
            }}
            className={`${footerClass} text-slate-500 hover:bg-slate-100 hover:text-slate-900`}
          >
            {t("Clear")}
          </button>
        ) : (
          <span />
        )}
        <span className="flex gap-1">
          {!isDisabled(toKey(today)) && (
            <button
              type="button"
              onClick={() => {
                setView("days");
                choose(today);
              }}
              className={`${footerClass} text-orange-700 hover:bg-orange-50`}
            >
              {t("Today")}
            </button>
          )}
        </span>
      </div>
    </div>
  );
}
