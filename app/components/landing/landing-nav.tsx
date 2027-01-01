"use client";

import { useEffect, useState } from "react";
import { useT } from "@/lib/i18n";
import type { AuthMode } from "../auth-panel";
import { BrandMark } from "../brand-mark";
import { LanguageToggle } from "../language-toggle";
import { ThemeToggle } from "../theme-toggle";
import { NAV_LINKS } from "./content";

const focusRing = "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-orange-400";

/** The bar along the top: logo, section links, language and theme, and the sign-in buttons. It turns solid once the page scrolls. */
export function LandingNav({ onStart }: { onStart: (mode: AuthMode) => void }) {
  const t = useT();
  const [scrolled, setScrolled] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);

  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 12);
    // A page opened half-way down (a link to #pricing) starts solid too.
    const frame = window.requestAnimationFrame(onScroll);
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => {
      window.cancelAnimationFrame(frame);
      window.removeEventListener("scroll", onScroll);
    };
  }, []);

  return (
    <header
      className={`landing-nav sticky top-0 z-40 transition-[background-color,box-shadow,border-color] duration-300 ${
        scrolled || menuOpen ? "border-b border-slate-200/80 bg-surface/85 shadow-sm shadow-slate-200/40 backdrop-blur-lg" : "border-b border-transparent"
      }`}
    >
      <nav aria-label={t("Main")} className="mx-auto flex h-16 w-full max-w-6xl items-center gap-3 px-4 sm:px-6">
        <a href="#top" className={`flex items-center gap-2.5 rounded-xl ${focusRing}`} onClick={() => setMenuOpen(false)}>
          <BrandMark className="size-9" />
          <span className="text-lg font-semibold tracking-tight text-slate-950">
            {t("Sansom")}
          </span>
        </a>

        <ul className="ml-6 hidden items-center gap-1 lg:flex">
          {NAV_LINKS.map((link) => (
            <li key={link.href}>
              <a href={link.href} className={`rounded-lg px-3 py-2 text-sm font-medium text-slate-600 transition hover:bg-orange-50 hover:text-orange-700 ${focusRing}`}>
                {t(link.label)}
              </a>
            </li>
          ))}
        </ul>

        <div className="ml-auto flex items-center gap-2">
          <div className="hidden sm:block">
            <ThemeToggle />
          </div>
          <LanguageToggle />
          <button
            type="button"
            onClick={() => onStart("login")}
            className={`h-10 rounded-xl px-3 text-sm font-semibold text-slate-700 transition hover:bg-slate-100 sm:px-3.5 ${focusRing}`}
          >
            {t("Sign in")}
          </button>
          <button
            type="button"
            onClick={() => onStart("register")}
            className={`hidden h-10 rounded-xl bg-orange-500 px-4 text-sm font-semibold text-white shadow-sm shadow-orange-500/30 transition hover:bg-orange-600 sm:block ${focusRing}`}
          >
            {t("Try free")}
          </button>
          <button
            type="button"
            onClick={() => setMenuOpen((open) => !open)}
            aria-expanded={menuOpen}
            aria-controls="landing-menu"
            aria-label={menuOpen ? t("Close menu") : t("Open menu")}
            className={`flex size-10 items-center justify-center rounded-xl border border-slate-200 bg-surface text-slate-700 shadow-sm lg:hidden ${focusRing}`}
          >
            <svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" className="size-5">
              {menuOpen ? <path d="m6.5 6.5 11 11M17.5 6.5l-11 11" /> : <path d="M4 7h16M4 12h16M4 17h16" />}
            </svg>
          </button>
        </div>
      </nav>

      {/* Phones and tablets: the links drop down over the page, so closing them does not move it. */}
      <div
        id="landing-menu"
        inert={!menuOpen}
        className={`absolute inset-x-0 top-full grid border-b border-slate-200/80 bg-surface shadow-lg shadow-slate-300/30 transition-[grid-template-rows,opacity] duration-300 ease-out motion-reduce:transition-none lg:hidden ${
          menuOpen ? "grid-rows-[1fr] opacity-100" : "pointer-events-none grid-rows-[0fr] border-transparent opacity-0"
        }`}
      >
        <div className="min-h-0 overflow-hidden">
          <ul className="mx-auto grid w-full max-w-6xl gap-1 px-4 py-3 sm:grid-cols-2 sm:px-6">
            {NAV_LINKS.map((link) => (
              <li key={link.href}>
                <a
                  href={link.href}
                  onClick={() => setMenuOpen(false)}
                  className={`block rounded-xl px-3 py-2.5 text-base font-medium text-slate-700 hover:bg-orange-50 hover:text-orange-700 ${focusRing}`}
                >
                  {t(link.label)}
                </a>
              </li>
            ))}
            <li className="flex items-center gap-2 pt-2 sm:hidden">
              <ThemeToggle />
            </li>
            <li className="pt-2 sm:hidden">
              <button
                type="button"
                onClick={() => {
                  setMenuOpen(false);
                  onStart("register");
                }}
                className={`h-11 w-full rounded-xl bg-orange-500 text-sm font-semibold text-white ${focusRing}`}
              >
                {t("Try free")}
              </button>
            </li>
          </ul>
        </div>
      </div>
    </header>
  );
}
