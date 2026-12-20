import { useEffect, useState, type Dispatch, type SetStateAction } from "react";

/** What each page last showed. Lives in memory only, and only for the signed-in user. */
const pageCache = new Map<string, unknown>();

export function clearPageCache(): void {
  pageCache.clear();
}

/** Lets a list start at its first page again the next time it is shown. */
export function forgetListPage(cacheKey: string): void {
  pageCache.delete(`page:${cacheKey}`);
}

export function isPageCached(key: string): boolean {
  return pageCache.has(key);
}

/**
 * Works like useState, but the value is still there when the user comes back to
 * the page. `restore` can adjust a kept value before it is shown again.
 */
export function useCachedState<T>(
  key: string,
  initialValue: T,
  restore?: (value: T) => T,
): [T, Dispatch<SetStateAction<T>>] {
  const [value, setValue] = useState<T>(() => {
    if (!pageCache.has(key)) return initialValue;
    const kept = pageCache.get(key) as T;
    return restore ? restore(kept) : kept;
  });
  const [firstValue] = useState(value);

  useEffect(() => {
    // Until something has loaded, there is nothing worth keeping.
    if (value !== firstValue || pageCache.has(key)) pageCache.set(key, value);
  }, [key, value, firstValue]);

  return [value, setValue];
}
