import { km } from "./i18n-km";

/** The site's languages. English text is the key; other languages map it to their own words. */
export type Language = "en" | "km";

const LANGUAGE_KEY = "sansom_language";
const listeners = new Set<() => void>();

/**
 * Runs in <head> before the first paint, so the page is marked Khmer (and uses the Khmer font) from the start:
 * on the Khmer address, or when this browser chose Khmer before.
 */
export const languageScript = `try{var p=location.pathname;if(p==="/km"||p.indexOf("/km/")===0||localStorage.getItem("${LANGUAGE_KEY}")==="km")document.documentElement.lang="km"}catch(e){}`;

export function getLanguage(): Language {
  return document.documentElement.lang === "km" ? "km" : "en";
}

function applyLanguage(language: Language): void {
  document.documentElement.lang = language;
  listeners.forEach((listener) => listener());
}

export function setLanguage(language: Language): void {
  try {
    window.localStorage.setItem(LANGUAGE_KEY, language);
  } catch {
    // The language still applies for this visit if browser storage is unavailable.
  }
  applyLanguage(language);
}

/** Uses the language saved in a person's account settings, unless this browser has already been given one. */
export function adoptSavedLanguage(saved: string | null | undefined): void {
  if (saved !== "km" && saved !== "en") return;
  try {
    if (window.localStorage.getItem(LANGUAGE_KEY)) return;
  } catch {
    return;
  }
  setLanguage(saved);
}

export function subscribeToLanguage(listener: () => void): () => void {
  // Keeps other open tabs in step.
  const onStorage = (event: StorageEvent) => {
    if (event.key === LANGUAGE_KEY) {
      applyLanguage(event.newValue === "km" ? "km" : "en");
    }
  };
  listeners.add(listener);
  window.addEventListener("storage", onStorage);
  return () => {
    listeners.delete(listener);
    window.removeEventListener("storage", onStorage);
  };
}

export type TranslationValues = Record<string, string | number>;
export type Translate = (text: string, values?: TranslationValues) => string;

/**
 * Translates English text, then fills in `{name}` placeholders from `values`.
 * Text with no translation yet, and words the person typed (such as an account name), stay as they are.
 */
export function translate(language: Language, text: string, values?: TranslationValues): string {
  const words = language === "km" ? (km[text] ?? text) : text;
  if (!values) return words;
  return words.replace(/\{(\w+)\}/g, (match, name: string) => (name in values ? String(values[name]) : match));
}

const KM_MONTHS = ["មករា", "កុម្ភៈ", "មីនា", "មេសា", "ឧសភា", "មិថុនា", "កក្កដា", "សីហា", "កញ្ញា", "តុលា", "វិច្ឆិកា", "ធ្នូ"];
const KM_DAYS = ["អាទិត្យ", "ច័ន្ទ", "អង្គារ", "ពុធ", "ព្រហស្បតិ៍", "សុក្រ", "សៅរ៍"];
/** Sunday first, as Khmer calendars head their columns. */
export const KM_DAY_INITIALS = ["អា", "ច", "អ", "ព", "ព្រ", "សុ", "ស"];

const pad = (value: number) => String(value).padStart(2, "0");

/** Whether the page is being shown in Khmer. Always false on the server, which renders English. */
export function showingKhmer(): boolean {
  return typeof document !== "undefined" && getLanguage() === "km";
}

/**
 * Formats a date like `Intl.DateTimeFormat` does. Desktop Chrome has no Khmer date data and would
 * show English month names, so Khmer dates are written here: 24 ធ្នូ 2026, ថ្ងៃព្រហស្បតិ៍, 24/12/2026.
 */
export function formatDate(date: Date, options: Intl.DateTimeFormatOptions = {}): string {
  if (!showingKhmer()) return new Intl.DateTimeFormat(undefined, options).format(date);
  // Reads the parts in the time zone asked for, then writes them the Khmer way.
  const parts = Object.fromEntries(
    new Intl.DateTimeFormat("en-US", {
      timeZone: options.timeZone,
      year: "numeric",
      month: "numeric",
      day: "numeric",
      hour: "2-digit",
      minute: "2-digit",
      second: "2-digit",
      hourCycle: "h23",
    })
      .formatToParts(date)
      .map((part) => [part.type, part.value]),
  );
  const year = Number(parts.year);
  const month = Number(parts.month) - 1;
  const day = Number(parts.day);
  const weekday = new Date(Date.UTC(year, month, day)).getUTCDay();
  const { dateStyle, timeStyle } = options;
  const time = timeStyle ? `${parts.hour}:${parts.minute}${timeStyle === "short" ? "" : `:${parts.second}`}` : "";

  let text: string;
  if (dateStyle) {
    text = `${dateStyle === "full" ? `ថ្ងៃ${KM_DAYS[weekday]} ` : ""}${day} ${KM_MONTHS[month]} ${year}`;
  } else if (!options.year && !options.month && !options.day && !options.weekday && !timeStyle) {
    text = `${pad(day)}/${pad(month + 1)}/${year}`;
  } else {
    text = [
      options.weekday ? (options.weekday === "long" ? `ថ្ងៃ${KM_DAYS[weekday]}` : KM_DAYS[weekday]) : "",
      options.day ? String(day) : "",
      options.month ? (options.month === "numeric" || options.month === "2-digit" ? String(month + 1) : KM_MONTHS[month]) : "",
      options.year ? String(year) : "",
    ]
      .filter(Boolean)
      .join(" ");
  }
  return time ? (text ? `${text}, ${time}` : time) : text;
}

/**
 * Translates into the language being shown, for code outside components, such as option lists loaded on demand.
 * Components should use `useT()`, which also re-renders them when the language changes.
 */
export const translateNow: Translate = (text, values) =>
  translate(typeof document !== "undefined" ? getLanguage() : "en", text, values);
