/**
 * Pastel colours the "sweet" theme gives to pages and cards, set as data-tint="…".
 * The light and dark themes ignore them, so they only add colour where it is wanted.
 */
export type Tint = "pink" | "lilac" | "mint" | "sky" | "peach" | "lemon";

export const pageTints: Record<string, Tint> = {
  Dashboard: "pink",
  Notifications: "peach",
  "Currencies & rates": "lemon",
  "Currency Comparison": "sky",
  Accounts: "lilac",
  "Categories & tags": "peach",
  Transactions: "sky",
  Imports: "mint",
  Budgets: "lemon",
  "Savings goals": "mint",
  Bills: "peach",
  "AI Assistant": "lilac",
  "AI Insights": "lilac",
  Feedback: "pink",
  Rentals: "mint",
};

export function pageTint(label: string): Tint {
  return pageTints[label] ?? "pink";
}

const RECORD_TINTS: Tint[] = ["pink", "lilac", "mint", "sky", "peach", "lemon"];

/** A record's own colour, chosen from its id so it stays the same when lists are sorted or filtered. */
export function recordTint(id: number): Tint {
  return RECORD_TINTS[Math.abs(id) % RECORD_TINTS.length];
}
