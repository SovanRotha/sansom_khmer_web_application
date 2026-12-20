/** Today in the user's own time zone, as YYYY-MM-DD. */
export function localDateKey(date = new Date()): string {
  const month = String(date.getMonth() + 1).padStart(2, "0");
  return `${date.getFullYear()}-${month}-${String(date.getDate()).padStart(2, "0")}`;
}

/**
 * The calendar day a record belongs to. The API sends plain dates as midnight
 * UTC, which must not shift; a real time is turned into the user's local day.
 */
export function parseRecordDate(value: string): Date {
  const key = hasTime(value) ? localDateKey(new Date(value)) : value.slice(0, 10);
  const [year, month, day] = key.split("-").map(Number);
  return new Date(year, month - 1, day);
}

/** A record saved without a time is midnight UTC, or a plain date. */
function hasTime(value: string): boolean {
  return value.length > 10 && !/T00:00:00(\.0+)?Z$/.test(value);
}

/** A saved date as it is edited: local time, or only the day when no time is known. */
export function toLocalInput(value: string): string {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "";
  if (!hasTime(value)) return value.slice(0, 10);
  const time = `${String(date.getHours()).padStart(2, "0")}:${String(date.getMinutes()).padStart(2, "0")}`;
  return `${localDateKey(date)}T${time}`;
}

/** The reverse of `toLocalInput`, ready to send to the API. */
export function fromLocalInput(value: string): string {
  if (value.length <= 10) return value;
  const date = new Date(value);
  // 07:00 in Phnom Penh is midnight UTC, which would be read as "no time".
  if (!hasTime(date.toISOString())) date.setSeconds(1);
  return date.toISOString();
}

/** Such as 09/12/2026, 17:16, or 09/12/2026 when no time is known. */
export function formatRecordDate(value: string): string {
  const date = parseRecordDate(value);
  if (Number.isNaN(date.getTime())) return value;
  const day = new Intl.DateTimeFormat("en-GB", { day: "2-digit", month: "2-digit", year: "numeric" }).format(date);
  return hasTime(value) ? `${day}, ${toLocalInput(value).slice(11)}` : day;
}
