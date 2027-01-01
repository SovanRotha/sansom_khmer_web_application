"use client";

import { useEffect, useState, type ReactNode } from "react";
import {
  attachmentsApi,
  authApi,
  billRemindersApi,
  budgetCategoriesApi,
  budgetsApi,
  currenciesApi,
  financialAccountsApi,
  financialAccountTypesApi,
  financialInstitutionsApi,
  getAuthToken,
  goalContributionsApi,
  goalsApi,
  importedTransactionsApi,
  recurringTransactionsApi,
  transactionCategoriesApi,
  transactionImportsApi,
  transactionTagAssignmentsApi,
  transactionTagsApi,
  transactionsApi,
  type Attachment,
  type BillReminder,
  type Budget,
  type BudgetCategory,
  type Currency,
  type FinancialAccount,
  type FinancialInstitution,
  type Goal,
  type GoalContribution,
  type ImportedTransaction,
  type RecurringTransaction,
  type Transaction,
  type TransactionCategory,
  type TransactionImport,
  type TransactionTag,
  type TransactionTagAssignment,
  type User,
} from "@/lib/api";
import { useAppStatus } from "@/lib/app-status";
import { describeAccount } from "@/lib/accounts";
import { categoryIcons } from "@/lib/category-icons";
import { AuthPanel } from "./auth-panel";
import { AuthenticatedDashboard } from "./authenticated-dashboard";
import type {
  ResourceActions,
  ResourceChoice,
  ResourceField,
  ResourceRow,
} from "./resource-table";
import { LanguageToggle } from "./language-toggle";
import { adoptSavedLanguage, translateNow } from "@/lib/language";
import type { ResourceOption } from "./resource-navigation";
import { PandaLoader } from "./panda-loader";
import type { ResourceApi } from "@/lib/api/resource";
import { useT } from "@/lib/i18n";

type ResourceDefinition = ResourceOption & {
  fields: ResourceField[];
  actions?: ResourceActions;
  ownerScoped?: boolean;
  dashboard?: boolean;
  notificationsPage?: boolean;
  aiPage?: boolean;
  aiInsightsPage?: boolean;
  usdRatesPage?: boolean;
  feedbackPage?: boolean;
  rentalsPage?: boolean;
  pageLabel: string;
  pageGroup: string;
  description?: string;
};

type PageMetadata = {
  label?: string;
  group?: string;
  description?: string;
};

function makeOptionsLoader<T extends { id: number }>(
  load: () => Promise<T[]>,
  label: (record: T) => string,
  ownerScoped = false,
  metadata?: (record: T) => Record<string, unknown>,
): (ownerId: number) => Promise<ResourceChoice[]> {
  return async (ownerId) => {
    const records = await load();
    return records
      .filter((record) => {
        if (!ownerScoped) return true;
        const scopedRecord = record as T & {
          user_id?: number;
          is_system?: boolean;
        };
        return scopedRecord.user_id === ownerId || scopedRecord.is_system === true;
      })
      .map((record) => ({
        value: record.id,
        label: label(record),
        metadata: metadata?.(record),
      }));
  };
}

function makeStaticOptions(
  choices: Array<[string, string]>,
): (ownerId: number) => Promise<ResourceChoice[]> {
  return async () =>
    choices.map(([value, label]) => ({ value, label }));
}

function currencyCodeOrName(currency: Pick<Currency, "code" | "name">): string {
  const code = currency.code.trim().toUpperCase();
  return /^[A-Z]{3}$/.test(code) ? code : currency.name.trim() || "Unknown currency";
}

const commonCurrencyCodes = ["USD", "KHR", "THB", "VND", "EUR", "GBP", "JPY", "CNY", "SGD", "MYR", "AUD", "CAD"];

/** Real currency codes only, so a country code such as KHM cannot be entered for KHR. */
async function currencyCodeOptions(): Promise<ResourceChoice[]> {
  const names = new Intl.DisplayNames("en", { type: "currency" });
  return Array.from(new Set([...commonCurrencyCodes, ...Intl.supportedValuesOf("currency")]))
    .map((code) => ({ value: code, label: `${code} — ${names.of(code) ?? code}` }));
}

const currencyOptions = makeOptionsLoader(
  currenciesApi.list,
  (currency) => {
    const label = currencyCodeOrName(currency);
    return label === currency.name ? label : `${label} — ${currency.name}`;
  },
);
const institutionOptions = makeOptionsLoader(
  financialInstitutionsApi.list,
  (institution) => institution.name,
);
/** Picking this adds a bank with the name typed below, when the account is saved. */
const NEW_BANK = "new";
async function bankChoices(ownerId: number): Promise<ResourceChoice[]> {
  return [...(await institutionOptions(ownerId)), { value: NEW_BANK, label: "+ Add a new bank" }];
}
/** The person's own currencies first, then every other real one. One they do not have yet is added when the account is saved. */
async function accountCurrencyChoices(): Promise<ResourceChoice[]> {
  const own = (await currenciesApi.list())
    .map((currency) => ({ value: currency.code.trim().toUpperCase(), label: `${currency.code.trim().toUpperCase()} — ${currency.name}` }))
    .filter((choice) => /^[A-Z]{3}$/.test(choice.value));
  const owned = new Set(own.map((choice) => choice.value));
  return [...own, ...(await currencyCodeOptions()).filter((choice) => !owned.has(String(choice.value)))];
}
const accountOptions = makeOptionsLoader(
  financialAccountsApi.list,
  (account) =>
    `${account.name} (${account.currency ? currencyCodeOrName(account.currency) : "currency unavailable"})`,
  false,
  (account) => ({ currency_id: account.currency_id, detail: describeAccount(account) }),
);
const categoryOptions = makeOptionsLoader(
  transactionCategoriesApi.list,
  (category) => `${category.is_system ? translateNow(category.name) : category.name} · ${translateNow(category.type === "income" ? "Income" : "Expense")}`,
  true,
  (category) => ({ name: category.name, type: category.type }),
);
const tagOptions = makeOptionsLoader(
  transactionTagsApi.list,
  (tag) => tag.name,
  true,
);
const transactionOptions = makeOptionsLoader(
  transactionsApi.list,
  (transaction) =>
    `${transaction.transaction_date} · ${transaction.description || transaction.type} · ${transaction.amount}`,
  true,
);
const recurringOptions = makeOptionsLoader(
  recurringTransactionsApi.list,
  (transaction) =>
    `${transaction.description || transaction.type} · ${transaction.frequency}`,
  true,
);
const importOptions = makeOptionsLoader(
  transactionImportsApi.list,
  (transactionImport) =>
    `${transactionImport.file_name} · ${transactionImport.status}`,
  true,
);
const budgetOptions = makeOptionsLoader(
  budgetsApi.list,
  (budget) => budget.name,
  true,
);
const goalOptions = makeOptionsLoader(goalsApi.list, (goal) => goal.name, true);
const categoryTypeOptions = makeStaticOptions([
  ["expense", "Expense"],
  ["income", "Income"],
]);
const transactionTypeOptions = makeStaticOptions([
  ["expense", "Expense"],
  ["income", "Income"],
  ["transfer", "Transfer"],
]);
const termUnitOptions = makeStaticOptions([
  ["month", "Months"],
  ["year", "Years"],
]);
const frequencyOptions = makeStaticOptions([
  ["daily", "Daily"],
  ["weekly", "Weekly"],
  ["monthly", "Monthly"],
  ["quarterly", "Quarterly"],
  ["yearly", "Yearly"],
]);
const importFileTypeOptions = makeStaticOptions([
  ["csv", "CSV"],
  ["xlsx", "Excel workbook (XLSX)"],
]);
const importStatusOptions = makeStaticOptions([
  ["pending", "Pending"],
  ["processing", "Processing"],
  ["completed", "Completed"],
  ["failed", "Failed"],
]);
const importedRowStatusOptions = makeStaticOptions([
  ["pending", "Pending"],
  ["imported", "Imported"],
  ["skipped", "Skipped"],
  ["failed", "Failed"],
]);
const budgetPeriodOptions = makeStaticOptions([
  ["weekly", "Weekly"],
  ["monthly", "Monthly"],
  ["quarterly", "Quarterly"],
  ["yearly", "Yearly"],
]);
const goalReminderOptions = makeStaticOptions([
  ["milestones", "Normal: milestones and days left"],
  ["daily", "Every day until I save"],
]);
const goalStatusOptions = makeStaticOptions([
  ["active", "Active"],
  ["completed", "Completed"],
  ["paused", "Paused"],
]);
const attachmentTypeOptions = makeStaticOptions([
  ["image/jpeg", "JPEG image"],
  ["image/png", "PNG image"],
  ["image/webp", "WebP image"],
  ["application/pdf", "PDF document"],
  ["text/csv", "CSV file"],
]);
const categoryIconOptions = makeStaticOptions(categoryIcons);

function adaptResource<T extends { id: number }>(
  api: ResourceApi<T>,
): ResourceActions {
  return {
    list: async () => (await api.list()) as unknown as ResourceRow[],
    create: async (input) =>
      (await api.create(input as Partial<T>)) as unknown as ResourceRow,
    update: (id, input) => api.update(id, input as Partial<T>),
    remove: (id) => api.remove(id),
  };
}

function defineResource<T extends { id: number }>(
  label: string,
  group: string,
  api: ResourceApi<T>,
  fields: ResourceField[],
  ownerScoped = false,
  imageActions: Pick<ResourceActions, "uploadImage" | "removeImage"> = {},
  page: PageMetadata = {},
): ResourceDefinition {
  return {
    label,
    group,
    actions: { ...adaptResource(api), ...imageActions },
    fields,
    ownerScoped,
    pageLabel: page.label ?? label,
    pageGroup: page.group ?? group,
    description: page.description,
  };
}

const resourceFields = {
  currency: [
    { name: "code", label: "Currency code", type: "select", required: true, optionsLoader: currencyCodeOptions },
    { name: "name", label: "Name", required: true, placeholder: "US Dollar" },
    { name: "symbol", label: "Symbol", required: true, placeholder: "$" },
    { name: "decimal_places", label: "Decimal places", type: "number", required: true, defaultValue: 2, placeholder: "2" },
    { name: "is_active", label: "Active", type: "boolean", defaultValue: true },
  ],
  institution: [
    { name: "name", label: "Name", required: true, placeholder: "Example Bank" },
    { name: "code", label: "Code", placeholder: "EXB" },
    { name: "logo", label: "Institution logo", type: "image" },
    { name: "is_active", label: "Active", type: "boolean", defaultValue: true },
  ],
  account: [
    { name: "institution_id", label: "Bank", type: "select", optionsLoader: bankChoices, emptyLabel: "No bank" },
    { name: "institution_name", label: "New bank name", required: true, defaultValue: null, placeholder: "e.g. ABA Bank", hideInTable: true, showWhen: { field: "institution_id", value: NEW_BANK } },
    { name: "currency_code", label: "Currency", type: "select", required: true, optionsLoader: accountCurrencyChoices, hint: "A currency you have not used yet is added for you." },
    { name: "name", label: "Account name", required: true, placeholder: "Everyday checking" },
    { name: "account_type", label: "Account type", type: "select", required: true, optionsLoader: financialAccountTypesApi.list },
    { name: "term_length", label: "Term", type: "number", required: true, defaultValue: null, placeholder: "12", showWhen: { field: "account_type", value: "fixed_savings" }, hint: "Counted from the opening balance date. Money can be added, but not taken out, until it ends." },
    { name: "term_unit", label: "Term in", type: "select", required: true, defaultValue: null, showWhen: { field: "account_type", value: "fixed_savings" }, optionsLoader: termUnitOptions },
    { name: "account_number_masked", label: "Masked account number", placeholder: "•••• 1234" },
    { name: "opening_balance", label: "Opening balance", type: "number", defaultValue: 0, placeholder: "0.00" },
    { name: "opening_balance_date", label: "Opening balance date", type: "date", required: true, placeholder: "2025-01-01", hint: "The balance starts from the opening amount. Every transaction you record then changes it." },
    { name: "is_active", label: "Active", type: "boolean", defaultValue: true },
  ],
  category: [
    { name: "name", label: "Name", required: true, placeholder: "Groceries" },
    { name: "icon", label: "Icon", type: "select", optionsLoader: categoryIconOptions },
    { name: "color", label: "Color", type: "color", defaultValue: "#22c55e" },
    { name: "type", label: "Type", type: "select", required: true, optionsLoader: categoryTypeOptions },
    { name: "parent_id", label: "Parent category", type: "number", optionsLoader: categoryOptions },
    { name: "is_system", label: "System category", type: "boolean" },
  ],
  tag: [
    { name: "name", label: "Name", required: true, placeholder: "Vacation" },
    { name: "color", label: "Color", type: "color", defaultValue: "#f97316" },
  ],
  tagAssignment: [
    { name: "transaction_id", label: "Transaction", type: "number", required: true, optionsLoader: transactionOptions },
    { name: "tag_id", label: "Tag", type: "number", required: true, optionsLoader: tagOptions },
  ],
  transaction: [
    { name: "account_id", label: "Account", type: "number", required: true, optionsLoader: accountOptions },
    { name: "transfer_account_id", label: "To account", type: "number", required: true, defaultValue: null, showWhen: { field: "type", value: "transfer" }, optionsLoader: accountOptions },
    { name: "transfer_amount", label: "Amount received", type: "number", defaultValue: null, hideInTable: true, showWhen: { field: "type", value: "transfer" }, hint: "Only needed when the two accounts use different currencies." },
    { name: "category_id", label: "Category", type: "number", optionsLoader: categoryOptions },
    { name: "amount", label: "Amount", type: "number", required: true, placeholder: "25.50" },
    { name: "currency_id", label: "Currency", type: "number", hideInForm: true, optionsLoader: currencyOptions },
    { name: "transaction_date", label: "Date and time", type: "datetime-local", required: true, hideOnCreate: true, defaultValueFactory: () => new Date().toISOString() },
    { name: "description", label: "Description", placeholder: "Lunch at Corner Cafe" },
    { name: "notes", label: "Notes", type: "textarea", hideOnCreate: true, defaultValue: null, placeholder: "Add any details about this transaction" },
    { name: "type", label: "Type", type: "select", required: true, defaultValue: "expense", optionsLoader: transactionTypeOptions },
    { name: "is_recurring", label: "Recurring", type: "boolean", hideOnCreate: true, defaultValue: false },
    { name: "recurring_rule_id", label: "Recurring rule", type: "number", hideOnCreate: true, defaultValue: null, optionsLoader: recurringOptions },
  ],
  recurring: [
    { name: "account_id", label: "Account", type: "number", required: true, optionsLoader: accountOptions },
    { name: "category_id", label: "Category", type: "number", optionsLoader: categoryOptions },
    { name: "amount", label: "Amount", type: "number", required: true, placeholder: "120.00" },
    { name: "currency_id", label: "Currency", type: "number", required: true, optionsLoader: currencyOptions },
    { name: "type", label: "Type", type: "select", required: true, optionsLoader: transactionTypeOptions },
    { name: "frequency", label: "Frequency", type: "select", required: true, optionsLoader: frequencyOptions },
    { name: "interval", label: "Interval", type: "number", required: true, defaultValue: 1, placeholder: "1" },
    { name: "start_date", label: "Start date", type: "date", required: true, placeholder: "2025-01-01" },
    { name: "end_date", label: "End date", type: "date", placeholder: "2025-12-31" },
    { name: "next_due_date", label: "Next due date", type: "date", required: true, placeholder: "2025-02-01" },
    { name: "description", label: "Description", placeholder: "Monthly rent" },
    { name: "is_active", label: "Active", type: "boolean", defaultValue: true },
  ],
  transactionImport: [
    { name: "account_id", label: "Account", type: "number", required: true, optionsLoader: accountOptions },
    { name: "file_name", label: "File name", required: true, placeholder: "bank-statement-2025-01.csv" },
    { name: "file_type", label: "File type", type: "select", required: true, optionsLoader: importFileTypeOptions },
    { name: "status", label: "Status", type: "select", required: true, optionsLoader: importStatusOptions },
    { name: "imported_count", label: "Imported count", type: "number", defaultValue: 0, placeholder: "0" },
    { name: "error_count", label: "Error count", type: "number", defaultValue: 0, placeholder: "0" },
    { name: "error_log", label: "Error log", type: "textarea", placeholder: "Describe any rows that could not be imported" },
    { name: "started_at", label: "Started at", type: "date", placeholder: "2025-01-31" },
    { name: "completed_at", label: "Completed at", type: "date", placeholder: "2025-01-31" },
  ],
  importedTransaction: [
    { name: "import_id", label: "Import", type: "number", required: true, optionsLoader: importOptions },
    { name: "raw_data", label: "Raw data", type: "textarea", required: true, placeholder: "Paste the imported row or source data" },
    { name: "transaction_id", label: "Transaction", type: "number", optionsLoader: transactionOptions },
    { name: "status", label: "Status", type: "select", required: true, optionsLoader: importedRowStatusOptions },
    { name: "error_message", label: "Error message", type: "textarea", placeholder: "Explain why this row could not be processed" },
  ],
  budget: [
    { name: "name", label: "Name", required: true, placeholder: "Monthly household budget" },
    { name: "period_type", label: "Period type", type: "select", required: true, optionsLoader: budgetPeriodOptions },
    { name: "start_date", label: "Start date", type: "date", required: true, placeholder: "2025-01-01" },
    { name: "end_date", label: "End date", type: "date", required: true, placeholder: "2025-01-31" },
    { name: "total_amount", label: "Total amount", type: "number", required: true, placeholder: "2500.00" },
    { name: "currency_id", label: "Currency", type: "number", required: true, optionsLoader: currencyOptions },
    { name: "is_active", label: "Active", type: "boolean", defaultValue: true },
  ],
  budgetCategory: [
    { name: "budget_id", label: "Budget", type: "number", required: true, optionsLoader: budgetOptions },
    { name: "category_id", label: "Category", type: "number", required: true, optionsLoader: categoryOptions },
    { name: "allocated_amount", label: "Allocated amount", type: "number", required: true, placeholder: "500.00" },
    { name: "spent_amount", label: "Spent amount", type: "number", defaultValue: 0, placeholder: "0.00" },
  ],
  goal: [
    { name: "name", label: "Name", required: true, placeholder: "Emergency fund" },
    { name: "target_amount", label: "Target amount", type: "number", required: true, placeholder: "5000.00" },
    { name: "currency_id", label: "Currency", type: "number", required: true, optionsLoader: currencyOptions },
    { name: "account_id", label: "Savings account", type: "number", required: true, optionsLoader: accountOptions, hint: "Money you save to this goal is added to this account." },
    { name: "current_amount", label: "Saved so far", type: "number", defaultValue: 0, placeholder: "0.00", hideOnEdit: true, hint: "Money already in the account. Add more later in Contributions." },
    { name: "target_date", label: "Target date", type: "date", placeholder: "2025-12-31" },
    { name: "status", label: "Status", type: "select", required: true, optionsLoader: goalStatusOptions },
    { name: "reminder_mode", label: "Remind me", type: "select", required: true, defaultValue: "milestones", optionsLoader: goalReminderOptions, hint: "Normal tells you at 25%, 50%, 75% and 100%, and 30, 14, 7, 3 and 1 days before the date. Every day reminds you each day you have not saved, with what to save." },
    { name: "description", label: "Description", type: "textarea", placeholder: "Save for unexpected expenses" },
    { name: "icon", label: "Icon", placeholder: "shield" },
    { name: "color", label: "Color", type: "color", defaultValue: "#6366f1" },
  ],
  contribution: [
    { name: "goal_id", label: "Savings goal", type: "number", required: true, optionsLoader: goalOptions },
    { name: "amount", label: "Amount", type: "number", required: true, placeholder: "100.00" },
    { name: "from_account_id", label: "Take money from", type: "number", optionsLoader: accountOptions, emptyLabel: "New money", hint: "Choose an account to move money into the goal’s savings account, or keep “New money” to add it there." },
    { name: "contribution_date", label: "Contribution date", type: "date", required: true, placeholder: "2025-01-31" },
    { name: "notes", label: "Notes", type: "textarea", placeholder: "Monthly savings deposit" },
  ],
  attachment: [
    { name: "transaction_id", label: "Transaction", type: "number", optionsLoader: transactionOptions },
    { name: "file_name", label: "File name", required: true, placeholder: "receipt-2025-01.jpg" },
    { name: "file_path", label: "File path", required: true, placeholder: "receipts/receipt-2025-01.jpg" },
    { name: "file_type", label: "File type", type: "select", required: true, optionsLoader: attachmentTypeOptions },
    { name: "file_size", label: "File size (bytes)", type: "number", required: true, placeholder: "245760" },
    { name: "description", label: "Description", type: "textarea", placeholder: "Receipt for the grocery purchase" },
  ],
  billReminder: [
    { name: "name", label: "Name", required: true, placeholder: "Electricity bill" },
    { name: "amount", label: "Amount", type: "number", placeholder: "85.00" },
    { name: "currency_id", label: "Currency", type: "number", required: true, optionsLoader: currencyOptions },
    { name: "due_date", label: "Due date", type: "date", required: true, placeholder: "2025-02-15" },
    { name: "frequency", label: "Frequency", type: "select", optionsLoader: frequencyOptions },
    { name: "category_id", label: "Category", type: "number", optionsLoader: categoryOptions },
    { name: "account_id", label: "Account", type: "number", optionsLoader: accountOptions },
    { name: "is_paid", label: "Paid", type: "boolean" },
    { name: "paid_at", label: "Paid at", type: "date", placeholder: "2025-02-15" },
    { name: "notes", label: "Notes", type: "textarea", placeholder: "Pay before the due date" },
  ],
} satisfies Record<string, ResourceField[]>;

const resources: ResourceDefinition[] = [
  {
    label: "Dashboard",
    group: "Overview",
    fields: [],
    dashboard: true,
    pageLabel: "Dashboard",
    pageGroup: "Overview",
  },
  {
    label: "Notifications",
    group: "Overview",
    fields: [],
    notificationsPage: true,
    pageLabel: "Notifications",
    pageGroup: "Overview",
  },
  {
    label: "AI Assistant",
    group: "Tools",
    fields: [],
    aiPage: true,
    pageLabel: "AI Assistant",
    pageGroup: "Tools",
  },
  {
    label: "AI Insights",
    group: "Tools",
    fields: [],
    aiInsightsPage: true,
    pageLabel: "AI Insights",
    pageGroup: "Tools",
  },
  {
    label: "Currency Comparison",
    group: "Setup",
    fields: [],
    usdRatesPage: true,
    pageLabel: "Currency Comparison",
    pageGroup: "Setup",
    description: "Live rates against the US dollar.",
  },
  defineResource<Currency>(
    "Currencies",
    "Finance",
    currenciesApi,
    resourceFields.currency,
    false,
    {},
    {
      label: "Currencies & rates",
      group: "Setup",
      description: "The currencies you use.",
    },
  ),
  defineResource<FinancialAccount>(
    "Accounts",
    "Finance",
    financialAccountsApi,
    resourceFields.account,
    false,
    {},
    {
      label: "Accounts",
      group: "Setup",
      description: "Your money, account by account.",
    },
  ),
  defineResource<FinancialInstitution>(
    "Institutions",
    "Finance",
    financialInstitutionsApi,
    resourceFields.institution,
    false,
    {
      uploadImage: financialInstitutionsApi.uploadLogo,
      removeImage: financialInstitutionsApi.removeLogo,
    },
    {
      label: "Accounts",
      group: "Setup",
      description: "Your banks and providers.",
    },
  ),
  defineResource<TransactionCategory>(
    "Categories",
    "Transactions",
    transactionCategoriesApi,
    resourceFields.category,
    true,
    {},
    {
      label: "Categories & tags",
      group: "Organize",
      description: "Group your spending.",
    },
  ),
  defineResource<TransactionTag>(
    "Tags",
    "Transactions",
    transactionTagsApi,
    resourceFields.tag,
    true,
    {},
    {
      label: "Categories & tags",
      group: "Organize",
      description: "Labels for transactions.",
    },
  ),
  defineResource<TransactionTagAssignment>(
    "Tag assignments",
    "Transactions",
    transactionTagAssignmentsApi,
    resourceFields.tagAssignment,
    false,
    {},
    {
      label: "Categories & tags",
      group: "Organize",
      description: "Tags on each transaction.",
    },
  ),
  defineResource<Transaction>(
    "Transactions",
    "Transactions",
    transactionsApi,
    resourceFields.transaction,
    true,
    {},
    {
      label: "Transactions",
      group: "Activity",
      description: "Money in, out and between accounts.",
    },
  ),
  defineResource<RecurringTransaction>(
    "Recurring transactions",
    "Transactions",
    recurringTransactionsApi,
    resourceFields.recurring,
    true,
    {},
    {
      label: "Transactions",
      group: "Activity",
      description: "Payments that repeat.",
    },
  ),
  defineResource<TransactionImport>(
    "Imports",
    "Transactions",
    transactionImportsApi,
    resourceFields.transactionImport,
    true,
    {},
    {
      label: "Imports",
      group: "Activity",
      description: "Your uploaded statements.",
    },
  ),
  defineResource<ImportedTransaction>(
    "Imported rows",
    "Transactions",
    importedTransactionsApi,
    resourceFields.importedTransaction,
    false,
    {},
    {
      label: "Imports",
      group: "Activity",
      description: "Rows from each upload.",
    },
  ),
  defineResource<Budget>(
    "Budgets",
    "Planning",
    budgetsApi,
    resourceFields.budget,
    true,
    {},
    {
      label: "Budgets",
      group: "Planning",
      description: "Your spending limits.",
    },
  ),
  defineResource<BudgetCategory>(
    "Budget categories",
    "Planning",
    budgetCategoriesApi,
    resourceFields.budgetCategory,
    false,
    {},
    {
      label: "Budgets",
      group: "Planning",
      description: "Limits by category.",
    },
  ),
  defineResource<Goal>(
    "Goals",
    "Planning",
    goalsApi,
    resourceFields.goal,
    true,
    {},
    {
      label: "Savings goals",
      group: "Planning",
      description: "What you are saving for.",
    },
  ),
  defineResource<GoalContribution>(
    "Contributions",
    "Planning",
    goalContributionsApi,
    resourceFields.contribution,
    false,
    {},
    {
      label: "Savings goals",
      group: "Planning",
      description: "Money added to goals.",
    },
  ),
  defineResource<Attachment>(
    "Attachments",
    "Transactions",
    attachmentsApi,
    resourceFields.attachment,
    true,
    {},
    {
      label: "Transactions",
      group: "Activity",
      description: "Receipts and files.",
    },
  ),
  defineResource<BillReminder>(
    "Bill reminders",
    "Planning",
    billRemindersApi,
    resourceFields.billReminder,
    true,
    {},
    {
      label: "Bills",
      group: "Planning",
      description: "What is due, and when.",
    },
  ),  {
    label: "Rentals",
    group: "Business",
    fields: [],
    rentalsPage: true,
    pageLabel: "Rentals",
    pageGroup: "Business",
    description: "Rooms you rent out, their bills and who has paid.",
  },
  {
    label: "Feedback",
    group: "Support",
    fields: [],
    feedbackPage: true,
    pageLabel: "Feedback",
    pageGroup: "Support",
  },
];

const resourcesWithoutAi = resources.filter(({ aiPage, aiInsightsPage }) => !aiPage && !aiInsightsPage);

/** The welcome page: what Sansom is beside the sign-in card. On phones the card comes first. */
function PublicView({ intro, about, children, className = "" }: { intro?: ReactNode; about?: ReactNode; children: ReactNode; className?: string }) {
  return (
    <main className={`relative min-h-screen overflow-hidden bg-slate-50 px-4 py-10 sm:py-14 ${className}`}>
      <LanguageToggle className="absolute right-4 top-4 z-10" />
      {/* Soft warm glows behind the page. */}
      <div aria-hidden="true" className="pointer-events-none absolute -left-40 -top-40 size-[30rem] rounded-full bg-orange-200/50 blur-3xl" />
      <div aria-hidden="true" className="pointer-events-none absolute -bottom-48 -right-32 size-[34rem] rounded-full bg-amber-200/50 blur-3xl" />
      <div className="relative mx-auto grid w-full max-w-6xl grid-cols-1 items-center gap-10 lg:grid-cols-[minmax(0,1fr)_28rem] lg:gap-16">
        {intro}
        <div className="order-first min-w-0 lg:order-none">{children}</div>
      </div>
      {about}
    </main>
  );
}

export function Dashboard({ intro, about }: { intro?: ReactNode; about?: ReactNode }) {
  const t = useT();
  const [user, setUser] = useState<User | null>(null);
  // Starts true on the server and in the browser so both render the same HTML.
  const [checkingSession, setCheckingSession] = useState(true);
  const appStatus = useAppStatus();
  const { maintenance_enabled: maintenance } = appStatus;

  // Runs again when maintenance ends, because the session could not be read during it.
  useEffect(() => {
    const session = getAuthToken() ? authApi.me() : Promise.resolve(null);

    session
      .then(setUser)
      .catch(() => setUser(null))
      .finally(() => setCheckingSession(false));
  }, [maintenance]);

  // A new browser takes the language from the person's settings once they sign in.
  useEffect(() => adoptSavedLanguage(user?.settings?.language), [user]);

  if (checkingSession) {
    // A browser that has signed in before waits for its dashboard; everyone else, search engines too, sees the welcome page.
    return (
      <>
        <div className="session-wait min-h-screen flex-col items-center justify-center gap-3 bg-slate-50">
          <PandaLoader size="lg" messages={[t("Loading your money…"), t("Counting every riel…"), t("Almost ready…")]} />
        </div>
        <PublicView intro={intro} about={about} className="session-check">
          <div aria-hidden="true" className="mx-auto h-[30rem] w-full max-w-md rounded-3xl border border-slate-200 bg-surface shadow-xl shadow-slate-200/50" />
        </PublicView>
      </>
    );
  }

  if (maintenance && !user?.is_admin) {
    return (
      <main className="flex min-h-screen items-center justify-center bg-slate-50 px-4 py-12">
        <section className="w-full max-w-md rounded-3xl border border-slate-200 bg-surface p-8 text-center shadow-xl shadow-black/5">
          <h1 className="text-2xl font-semibold tracking-tight text-slate-950">{t("We’ll be right back")}</h1>
          <p className="mt-2 whitespace-pre-line text-slate-600">{appStatus.maintenance_message}</p>
        </section>
      </main>
    );
  }

  if (!user) {
    return (
      <PublicView intro={intro} about={about}>
        <AuthPanel onAuthenticated={setUser} />
      </PublicView>
    );
  }

  return (
    <AuthenticatedDashboard
      user={user}
      resources={appStatus.ai_enabled ? resources : resourcesWithoutAi}
      onLogout={() => setUser(null)}
      onUserUpdated={setUser}
    />
  );
}
