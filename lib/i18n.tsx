"use client";

import { createContext, useCallback, useContext, useSyncExternalStore, type ReactNode } from "react";
import { getLanguage, subscribeToLanguage, translate, type Language, type Translate } from "./language";

export { setLanguage, type Language, type Translate } from "./language";

/** The language a page is written in on the server: English, except on the Khmer copy of the welcome page. */
const PageLanguage = createContext<Language>("en");

/** Renders its page in this language on the server too, so search engines read it in that language. */
export function PageLanguageProvider({ language, children }: { language: Language; children: ReactNode }) {
  return <PageLanguage value={language}>{children}</PageLanguage>;
}

/** The language being shown. The server renders the page's own language; the browser then uses the visitor's. */
export function useLanguage(): Language {
  const pageLanguage = useContext(PageLanguage);
  return useSyncExternalStore(subscribeToLanguage, getLanguage, () => pageLanguage);
}

/** Returns a function that translates into the language being shown, and re-renders when it changes. */
export function useT(): Translate {
  const language = useLanguage();
  return useCallback<Translate>((text, values) => translate(language, text, values), [language]);
}
