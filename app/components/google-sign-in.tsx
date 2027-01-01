"use client";

import { useEffect, useRef, useState } from "react";
import { useLanguage, useT } from "@/lib/i18n";
import { useTheme } from "./theme-toggle";

/** The web OAuth client ID from Google Cloud. Without it the Google button is not shown. */
const CLIENT_ID = process.env.NEXT_PUBLIC_GOOGLE_CLIENT_ID?.trim() ?? "";
export const googleSignInAvailable = CLIENT_ID !== "";

type GoogleButtonOptions = {
  type: "standard";
  theme: "outline" | "filled_black";
  size: "large";
  text: "signin_with" | "signup_with" | "continue_with";
  shape: "pill";
  logo_alignment: "center";
  width: number;
  locale: string;
};

type GoogleIdentity = {
  accounts: {
    id: {
      initialize(options: {
        client_id: string;
        callback: (response: { credential: string }) => void;
        ux_mode: "popup";
        auto_select: boolean;
        cancel_on_tap_outside: boolean;
      }): void;
      renderButton(parent: HTMLElement, options: GoogleButtonOptions): void;
    };
  };
};

declare global {
  interface Window {
    google?: GoogleIdentity;
  }
}

let scriptLoading: Promise<GoogleIdentity> | null = null;
let initialized = false;
// Google is set up once per page; each button passes the sign-in to whichever form showed it last.
let currentHandler: ((credential: string) => void) | null = null;

function loadGoogle(): Promise<GoogleIdentity> {
  scriptLoading ??= new Promise<GoogleIdentity>((resolve, reject) => {
    if (window.google) return resolve(window.google);
    const script = document.createElement("script");
    script.src = "https://accounts.google.com/gsi/client";
    script.async = true;
    script.onload = () => (window.google ? resolve(window.google) : reject(new Error("Google did not load.")));
    script.onerror = () => reject(new Error("Google did not load."));
    document.head.appendChild(script);
  }).catch((error: unknown) => {
    // Try again next time, for example once the connection is back.
    scriptLoading = null;
    throw error;
  });
  return scriptLoading;
}

/**
 * Google's own "Sign in with Google" button. Google opens its window, and hands back a token
 * that the backend checks with Google before signing the person in.
 */
export function GoogleSignInButton({
  mode,
  onCredential,
  disabled = false,
}: {
  mode: "login" | "register";
  onCredential: (credential: string) => void;
  disabled?: boolean;
}) {
  const t = useT();
  const language = useLanguage();
  const theme = useTheme();
  const box = useRef<HTMLDivElement>(null);
  const handler = useRef(onCredential);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    handler.current = onCredential;
  });

  useEffect(() => {
    let cancelled = false;
    loadGoogle()
      .then((google) => {
        const element = box.current;
        if (cancelled || !element) return;
        currentHandler = (credential) => handler.current(credential);
        if (!initialized) {
          google.accounts.id.initialize({
            client_id: CLIENT_ID,
            callback: ({ credential }) => currentHandler?.(credential),
            ux_mode: "popup",
            auto_select: false,
            cancel_on_tap_outside: true,
          });
          initialized = true;
        }
        element.replaceChildren();
        google.accounts.id.renderButton(element, {
          type: "standard",
          theme: theme === "dark" ? "filled_black" : "outline",
          size: "large",
          text: mode === "register" ? "signup_with" : "signin_with",
          shape: "pill",
          logo_alignment: "center",
          // Google draws buttons between 200 and 400 pixels wide.
          width: Math.max(200, Math.min(400, Math.floor(element.getBoundingClientRect().width))),
          locale: language === "km" ? "km" : "en",
        });
        setFailed(false);
      })
      .catch(() => {
        if (!cancelled) setFailed(true);
      });
    return () => {
      cancelled = true;
    };
  }, [language, theme, mode]);

  if (failed) {
    return <p className="text-center text-sm text-slate-500">{t("Google sign-in couldn’t load. Check your connection, or use your email.")}</p>;
  }

  return (
    <div
      ref={box}
      aria-busy={disabled || undefined}
      className={`flex min-h-11 w-full justify-center transition-opacity [color-scheme:light] ${disabled ? "pointer-events-none opacity-50" : ""}`}
    />
  );
}
