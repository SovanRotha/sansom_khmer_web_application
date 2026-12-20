import { apiRequest } from "./client";
import { createResourceApi } from "./resource";
import type {
  ImportedTransaction,
  Transaction,
  TransactionCategory,
  TransactionImport,
  TransactionTag,
  TransactionTagAssignment,
  RecurringTransaction,
} from "./types";

export const transactionCategoriesApi =
  createResourceApi<TransactionCategory>("/transaction-categories");
export const transactionTagsApi =
  createResourceApi<TransactionTag>("/transaction-tags");
export const transactionTagAssignmentsApi =
  createResourceApi<TransactionTagAssignment>("/transaction-tag-assignments");
export const transactionsApi = createResourceApi<Transaction>("/transactions");
export const recurringTransactionsApi =
  createResourceApi<RecurringTransaction>("/recurring-transactions");
export const transactionImportsApi =
  createResourceApi<TransactionImport>("/transaction-imports");
export const importedTransactionsApi =
  createResourceApi<ImportedTransaction>("/imported-transactions");

export type BankImportTransaction = {
  amount: number;
  type: "income" | "expense";
  currency_code: string | null;
  transaction_date: string | null;
  description: string | null;
  reference: string | null;
  category_suggestion: string | null;
  category_id?: number | null;
  ai_note: string | null;
};

export type BankImportPreview = {
  id: number;
  status: string;
  transaction: BankImportTransaction;
};

export const bankTransactionImportsApi = {
  analyze: async (file: File, accountId: number, receiptText = "") => {
    const form = new FormData();
    form.set("file", file);
    form.set("account_id", String(accountId));
    if (receiptText) form.set("receipt_text", receiptText);
    return apiRequest<{
      data: {
        import: TransactionImport;
        transactions: BankImportPreview[];
      };
    }>("/transaction-imports/analyze", { method: "POST", body: form });
  },
  commit: (importId: number, transactions: Array<BankImportTransaction & { id: number }>) =>
    apiRequest<{ data: { import: TransactionImport; imported_count: number } }>(
      `/transaction-imports/${importId}/commit`,
      { method: "POST", body: { transactions } },
    ),
};
