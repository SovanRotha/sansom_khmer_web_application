"use client";

import { useRef } from "react";
import { useCachedState } from "@/lib/page-cache";
import { useT } from "@/lib/i18n";

export const PAGE_SIZE = 10;

/**
 * Splits a loaded list into pages. The page is kept while the user visits other
 * screens, and steps back by itself when the last rows of a page are gone.
 */
export function usePagination<T>(items: T[], cacheKey: string) {
  const [chosenPage, setPage] = useCachedState(`page:${cacheKey}`, 1);
  const page = Math.min(chosenPage, Math.max(1, Math.ceil(items.length / PAGE_SIZE)));

  return {
    pageItems: items.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE),
    page,
    setPage,
    /** Goes to the page that holds the item at this position. */
    showIndex: (index: number) => setPage(Math.floor(Math.max(0, index) / PAGE_SIZE) + 1),
  };
}

/** Always seven places for long lists, so the buttons stay put while clicking through. */
function pageNumbers(page: number, pageCount: number): Array<number | "gap-start" | "gap-end"> {
  const range = (from: number, to: number) => Array.from({ length: to - from + 1 }, (_, index) => from + index);
  if (pageCount <= 7) return range(1, pageCount);
  if (page <= 4) return [...range(1, 5), "gap-end", pageCount];
  if (page >= pageCount - 3) return [1, "gap-start", ...range(pageCount - 4, pageCount)];
  return [1, "gap-start", page - 1, page, page + 1, "gap-end", pageCount];
}

/**
 * Page buttons for the bottom of a list. Shows nothing when everything fits on
 * one page, and a shorter form where there is little room.
 */
export function Pagination({
  page,
  total,
  label,
  onChange,
  className = "",
}: {
  page: number;
  total: number;
  /** What the list holds, such as "transactions". */
  label: string;
  onChange: (page: number) => void;
  className?: string;
}) {
  const t = useT();
  const navRef = useRef<HTMLElement>(null);
  const pageCount = Math.ceil(total / PAGE_SIZE);
  if (pageCount <= 1) return null;

  function goTo(nextPage: number) {
    if (nextPage < 1 || nextPage > pageCount || nextPage === page) return;
    onChange(nextPage);
    // Start reading at the top of the new page when its first rows are out of view.
    const list = navRef.current?.parentElement;
    if (list && list.getBoundingClientRect().top < 0) {
      list.scrollIntoView({ block: "start" });
    }
  }

  const arrow = (direction: -1 | 1) => {
    const unavailable = direction < 0 ? page <= 1 : page >= pageCount;
    return (
      <button
        type="button"
        // Stays focusable, so the keyboard position is not lost on the last page.
        aria-disabled={unavailable}
        aria-label={direction < 0 ? t("Previous page") : t("Next page")}
        onClick={() => goTo(page + direction)}
        className={`flex size-9 shrink-0 items-center justify-center rounded-xl border border-slate-200 bg-surface text-slate-600 shadow-sm transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-orange-400 ${
          unavailable ? "cursor-not-allowed opacity-40" : "hover:border-orange-200 hover:bg-orange-50 hover:text-orange-700"
        }`}
      >
        <svg aria-hidden="true" viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className="size-4">
          <path d={direction < 0 ? "m12 5-5 5 5 5" : "m8 5 5 5-5 5"} />
        </svg>
      </button>
    );
  };

  return (
    <nav ref={navRef} aria-label={t("Pages of {list}", { list: t(label) })} className={`@container border-t border-slate-100 px-4 py-3 ${className}`}>
      <div className="flex items-center justify-between gap-3">
        <p aria-live="polite" className="min-w-0 truncate text-sm tabular-nums text-slate-500">
          <span className="font-semibold text-slate-800">
            {(page - 1) * PAGE_SIZE + 1}–{Math.min(page * PAGE_SIZE, total)}
          </span>{" "}
          {t("of {total}", { total: total.toLocaleString() })}
          <span className="hidden @xl:inline"> {t(label)}</span>
        </p>
        <div className="flex items-center gap-1.5">
          {arrow(-1)}
          <span className="px-1 text-sm tabular-nums text-slate-500 @xl:hidden">
            <span className="font-semibold text-slate-800">{page}</span> / {pageCount}
          </span>
          <ul className="hidden items-center gap-1 @xl:flex">
            {pageNumbers(page, pageCount).map((item) => (
              <li key={item}>
                {typeof item === "number" ? (
                  <button
                    type="button"
                    aria-label={t("Page {page}", { page: item })}
                    aria-current={item === page ? "page" : undefined}
                    onClick={() => goTo(item)}
                    className={`flex h-9 min-w-9 items-center justify-center rounded-xl px-2 text-sm font-semibold tabular-nums transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-orange-400 focus-visible:ring-offset-1 ${
                      item === page
                        ? "bg-orange-500 text-white shadow-sm"
                        : "text-slate-600 hover:bg-orange-50 hover:text-orange-700"
                    }`}
                  >
                    {item}
                  </button>
                ) : (
                  <span aria-hidden="true" className="flex h-9 w-9 items-center justify-center text-slate-400">…</span>
                )}
              </li>
            ))}
          </ul>
          {arrow(1)}
        </div>
      </div>
    </nav>
  );
}
