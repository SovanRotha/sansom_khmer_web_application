import type { FinancialAccount, Transaction } from "./api";
import { formatRecordDate, parseRecordDate } from "./dates";
import { translateNow, type Translate } from "./language";

/** Written as 93,000 KHR: no needless decimals, and the code because ៛ is too small to read. */
const WHOLE_CURRENCIES = ["KHR", "VND"];

export type MoneyParts = { sign: string; before: string; whole: string; fraction: string; after: string };

/** An amount in pieces, so that a large balance can style its currency and cents. */
export function accountMoneyParts(amount: number, account: FinancialAccount): MoneyParts {
  const code = account.currency?.code.trim().toUpperCase() ?? "";
  const mark = account.currency?.symbol.trim() || code;
  const isWhole = WHOLE_CURRENCIES.includes(code);
  const decimals = isWhole && Number.isInteger(amount) ? 0 : (account.currency?.decimal_places ?? 2);
  const [whole, cents] = Math.abs(amount)
    .toLocaleString("en-US", { minimumFractionDigits: decimals, maximumFractionDigits: Math.max(decimals, 2) })
    .split(".");
  return {
    sign: amount < 0 ? "−" : "",
    before: isWhole ? "" : mark.length > 1 && /^[A-Z]+$/.test(mark) ? `${mark} ` : mark,
    whole,
    fraction: cents ? `.${cents}` : "",
    after: isWhole ? ` ${code}` : "",
  };
}

/** Such as $1,250.00 or 93,000 KHR. */
export function formatAccountMoney(amount: number, account: FinancialAccount): string {
  const { sign, before, whole, fraction, after } = accountMoneyParts(amount, account);
  return `${sign}${before}${whole}${fraction}${after}`;
}

/** What to know before choosing an account: what is in it, or that it is locked. */
export function describeAccount(account: FinancialAccount, t: Translate = translateNow): string {
  if (account.is_locked && account.matures_on) {
    return t("locked until {date}", { date: formatRecordDate(account.matures_on) });
  }
  if (account.current_balance === undefined) return t("balance not loaded");
  return account.current_balance === null
    ? t("balance needs an exchange rate")
    : t("{amount} available", { amount: formatAccountMoney(account.current_balance, account) });
}

export type AccountMovement = { transaction: Transaction; amount: number; date: Date };

/** What went in (+) and out (−) of an account, newest first. */
export function accountMovements(account: FinancialAccount, transactions: Transaction[]): AccountMovement[] {
  return transactions
    .flatMap((transaction) => {
      const type = transaction.type.toLowerCase();
      const amount = Number(transaction.amount);
      const date = parseRecordDate(transaction.transaction_date);
      if (transaction.account_id === account.id) {
        if (type.includes("income")) return [{ transaction, amount, date }];
        return type.includes("expense") || type.includes("transfer") ? [{ transaction, amount: -amount, date }] : [];
      }
      return type.includes("transfer") && transaction.transfer_account_id === account.id
        ? [{ transaction, amount: Number(transaction.transfer_amount ?? amount), date }]
        : [];
    })
    .sort((left, right) => right.date.getTime() - left.date.getTime() || right.transaction.id - left.transaction.id);
}
