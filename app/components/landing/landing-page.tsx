"use client";

import { useMemo, useState, useSyncExternalStore } from "react";
import type { User } from "@/lib/api";
import type { AuthMode } from "../auth-panel";
import { forgetPendingTelegram, pendingTelegramFrom, pendingTelegramText } from "../telegram-sign-in";
import { Audience } from "./audience";
import { AuthDialog } from "./auth-dialog";
import { FaqSection } from "./faq-section";
import { FinalCta } from "./final-cta";
import { GuideSection } from "./guide-section";
import { Hero } from "./hero";
import { LandingFooter } from "./landing-footer";
import { LandingNav } from "./landing-nav";
import { MoneyFeatures } from "./money-features";
import { PricingSection } from "./pricing-section";
import { RentalsSection } from "./rentals-section";
import { SafetySection } from "./safety-section";
import { TelegramDemo } from "./telegram-demo";

/**
 * The welcome page people see before they sign in: what Sansom does, a guide, pricing and questions.
 * Every "Sign in" and "Try free" button opens the sign-in card over the page.
 */
export function LandingPage({ onAuthenticated, className = "" }: { onAuthenticated: (user: User) => void; className?: string }) {
  const [authMode, setAuthMode] = useState<AuthMode | null>(null);
  const resetLink = useResetLink();
  const [resetClosed, setResetClosed] = useState(false);
  // A reset link (…/?reset=…&email=…) opens straight on the new-password form.
  const reset = authMode === null && resetLink && !resetClosed ? resetLink : null;
  // A Telegram sign-in that was waiting when the page reloaded, as phones do while someone is in Telegram.
  const pendingTelegram = usePendingTelegram();
  const [telegramClosed, setTelegramClosed] = useState(false);
  const resumeTelegram = !reset && authMode === null && pendingTelegram && !telegramClosed ? pendingTelegram : null;

  function closeAuth() {
    setAuthMode(null);
    if (resetLink) {
      setResetClosed(true);
      forgetResetLink();
    }
    // Closing the window gives up a Telegram sign-in that was waiting.
    forgetPendingTelegram();
    setTelegramClosed(true);
  }

  function authenticated(user: User) {
    if (resetLink) forgetResetLink();
    onAuthenticated(user);
  }

  return (
    <div id="top" className={`landing relative min-h-screen overflow-x-clip bg-slate-50 ${className}`}>
      {/* Soft warm glows behind the top of the page. */}
      <div aria-hidden="true" className="landing-glow pointer-events-none absolute -left-40 -top-40 size-[34rem] rounded-full bg-orange-200/50 blur-3xl" />
      <div aria-hidden="true" className="landing-glow pointer-events-none absolute -right-32 top-40 size-[30rem] rounded-full bg-amber-200/50 blur-3xl" style={{ animationDelay: "-6s" }} />

      <LandingNav onStart={setAuthMode} />
      <main className="relative">
        <Hero onStart={setAuthMode} />
        <Audience />
        <MoneyFeatures />
        <RentalsSection />
        <TelegramDemo />
        <GuideSection />
        <SafetySection />
        <PricingSection onStart={setAuthMode} />
        <FaqSection />
        <FinalCta onStart={setAuthMode} />
      </main>
      <LandingFooter />

      <AuthDialog
        mode={reset || resumeTelegram ? "login" : authMode}
        reset={reset}
        resumeTelegram={resumeTelegram}
        onClose={closeAuth}
        onAuthenticated={authenticated}
      />
    </div>
  );
}

const subscribeToNothing = () => () => {};

/** The token and email from a password reset link in the address, if there is one. The server render has none. */
function useResetLink(): { token: string; email: string } | null {
  const search = useSyncExternalStore(subscribeToNothing, () => window.location.search, () => "");

  return useMemo(() => {
    const params = new URLSearchParams(search);
    const token = params.get("reset");
    const email = params.get("email");
    return token && email ? { token, email } : null;
  }, [search]);
}

/** The Telegram sign-in kept from before a reload, read once the page is in the browser. */
function usePendingTelegram() {
  const text = useSyncExternalStore(subscribeToNothing, pendingTelegramText, () => null);
  return useMemo(() => pendingTelegramFrom(text), [text]);
}

/** Takes the reset token out of the address, so it is not left in the history or shared by accident. */
function forgetResetLink(): void {
  window.history.replaceState(null, "", window.location.pathname + window.location.hash);
}
