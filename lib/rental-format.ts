import type { Currency, RentalExpenseCategory } from "@/lib/api";

/** Currencies with no coins in use, shown as whole numbers. */
export const WHOLE_CURRENCIES = new Set(["KHR", "VND"]);

/** What an owner pays out for a property, with the icon shown beside each. */
export const COST_CATEGORIES: { category: RentalExpenseCategory; label: string; icon: string }[] = [
  { category: "electricity", label: "Electricity (EDC)", icon: "⚡" },
  { category: "water", label: "Water", icon: "💧" },
  { category: "repair", label: "Repair", icon: "🔧" },
  { category: "cleaning", label: "Cleaning", icon: "🧹" },
  { category: "internet", label: "Internet", icon: "📶" },
  { category: "tax", label: "Tax", icon: "🏛" },
  { category: "other", label: "Other", icon: "📦" },
];

/** Such as $120.00 or 87,500 KHR: riel has no coins, and ៛ is too small to read. */
export function money(amount: number, currency?: Currency | null): string {
  const code = currency?.code.trim().toUpperCase() ?? "";
  if (WHOLE_CURRENCIES.has(code)) return `${Math.round(amount).toLocaleString("en-US")} ${code}`;
  const mark = currency?.symbol.trim() || code;
  const sign = amount < 0 ? "−" : "";
  return `${sign}${mark}${Math.abs(amount).toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
}

export function signedMoney(amount: number, currency?: Currency | null): string {
  return `${amount >= 0 ? "+" : "−"}${money(Math.abs(amount), currency)}`;
}
