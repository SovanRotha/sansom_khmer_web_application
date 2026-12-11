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
