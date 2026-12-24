import { localDateKey } from "./dates";

export type Streak = {
  /** Days in a row with something recorded, up to today, or up to yesterday while today is still open. */
  current: number;
  best: number;
  recordedToday: boolean;
  /** The last seven days, oldest first, ending today. */
  week: { date: Date; recorded: boolean }[];
};

/** Streak lengths worth a little party. */
export const STREAK_MILESTONES = [3, 7, 14, 30, 50, 100, 200, 365];

function addDays(date: Date, days: number): Date {
  return new Date(date.getFullYear(), date.getMonth(), date.getDate() + days);
}

/**
 * A day counts when the person recorded something on it, in their own time zone.
 * It goes by when a record was saved, not by its date: importing a month of old
 * statements is one day of work, not thirty. Records a repeating rule made by itself
 * are left out, because the person did nothing for them.
 */
export function computeStreak(
  records: { created_at: string; recurring_rule_id?: number | null }[],
  now = new Date(),
): Streak {
  const days = new Set<string>();
  for (const record of records) {
    if (record.recurring_rule_id) continue;
    const saved = new Date(record.created_at);
    if (!Number.isNaN(saved.getTime())) days.add(localDateKey(saved));
  }

  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const recordedToday = days.has(localDateKey(today));
  let current = 0;
  for (let day = recordedToday ? today : addDays(today, -1); days.has(localDateKey(day)); day = addDays(day, -1)) {
    current += 1;
  }

  // The longest run of days that follow each other.
  let best = 0;
  let run = 0;
  let previous: Date | null = null;
  for (const key of [...days].sort()) {
    const [year, month, date] = key.split("-").map(Number);
    const day = new Date(year, month - 1, date);
    run = previous && localDateKey(addDays(previous, 1)) === key ? run + 1 : 1;
    best = Math.max(best, run);
    previous = day;
  }

  const week = Array.from({ length: 7 }, (_, index) => {
    const date = addDays(today, index - 6);
    return { date, recorded: days.has(localDateKey(date)) };
  });

  return { current, best: Math.max(best, current), recordedToday, week };
}
