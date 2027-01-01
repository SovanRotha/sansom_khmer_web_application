"use client";

import { useEffect, useRef } from "react";
import type { User } from "@/lib/api";
import { useT } from "@/lib/i18n";
import { AuthPanel, type AuthMode } from "../auth-panel";
import type { TelegramPending } from "../telegram-sign-in";

/** The sign-in card in a window over the page. It opens on the tab that was asked for. */
export function AuthDialog({
  mode,
  reset = null,
  resumeTelegram = null,
  onClose,
  onAuthenticated,
}: {
  /** Which tab to open on, or null when the window is closed. */
  mode: AuthMode | null;
  /** From a reset link: open on the new-password form. */
  reset?: { token: string; email: string } | null;
  /** A Telegram sign-in from before the page reloaded: open on its waiting card. */
  resumeTelegram?: TelegramPending | null;
  onClose: () => void;
  onAuthenticated: (user: User) => void;
}) {
  const t = useT();
  const dialogRef = useRef<HTMLDialogElement>(null);
  const open = mode !== null;

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    if (open && !dialog.open) dialog.showModal();
    if (!open && dialog.open) dialog.close();
  }, [open]);

  return (
    <dialog
      ref={dialogRef}
      aria-label={reset ? t("Choose a new password") : mode === "register" ? t("Create your account") : t("Sign in")}
      onCancel={(event) => {
        event.preventDefault();
        onClose();
      }}
      className="landing-dialog m-0 h-dvh max-h-none w-full max-w-none overflow-y-auto bg-transparent p-0 backdrop:bg-slate-950/50 backdrop:backdrop-blur-sm"
    >
      {/* Tapping beside the card closes the window. */}
      <div
        className="flex min-h-full items-center justify-center px-4 pb-8 pt-16"
        onPointerDown={(event) => {
          if (event.target === event.currentTarget) onClose();
        }}
      >
        <div className="landing-dialog-card relative w-full max-w-md">
          <button
            type="button"
            onClick={onClose}
            aria-label={t("Close")}
            className="absolute -top-1 left-0 z-10 flex size-10 items-center justify-center rounded-full bg-surface text-slate-600 shadow-lg transition hover:text-slate-950 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-orange-400"
          >
            <svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" className="size-5"><path d="m6.5 6.5 11 11M17.5 6.5l-11 11" /></svg>
          </button>
          {mode && (
            <AuthPanel
              key={reset ? "reset" : resumeTelegram ? `telegram-${resumeTelegram.login.key}` : mode}
              initialMode={mode}
              reset={reset}
              resumeTelegram={resumeTelegram}
              onAuthenticated={onAuthenticated}
            />
          )}
        </div>
      </div>
    </dialog>
  );
}
