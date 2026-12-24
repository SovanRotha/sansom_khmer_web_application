"use client";

import { useCallback, useSyncExternalStore } from "react";
import { getLanguage, subscribeToLanguage, translate, type Language, type Translate } from "./language";

export { setLanguage, type Language, type Translate } from "./language";

/** The language being shown. The server always renders English; the browser switches after it loads. */
export function useLanguage(): Language {
  return useSyncExternalStore(subscribeToLanguage, getLanguage, () => "en");
}

/** Returns a function that translates into the language being shown, and re-renders when it changes. */
export function useT(): Translate {
  const language = useLanguage();
  return useCallback<Translate>((text, values) => translate(language, text, values), [language]);
}
