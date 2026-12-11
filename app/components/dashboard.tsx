"use client";

import { useEffect, useState } from "react";
import {
  attachmentsApi,
  authApi,
  billRemindersApi,
  budgetCategoriesApi,
  budgetsApi,
  currenciesApi,
  exchangeRatesApi,
  financialAccountsApi,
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
  userProfilesApi,
  usersApi,
  userSettingsApi,
  type User,
} from "@/lib/api";
import { AuthPanel } from "./auth-panel";
import { AuthenticatedDashboard } from "./authenticated-dashboard";

type ResourceDefinition = {
  label: string;
  group: string;
  load: () => Promise<Record<string, unknown>[]>;
};

const resources: ResourceDefinition[] = [
  { label: "Users", group: "Identity", load: usersApi.list },
  { label: "Profiles", group: "Identity", load: userProfilesApi.list },
  { label: "Settings", group: "Identity", load: userSettingsApi.list },
  { label: "Currencies", group: "Finance", load: currenciesApi.list },
  { label: "Exchange rates", group: "Finance", load: exchangeRatesApi.list },
  { label: "Institutions", group: "Finance", load: financialInstitutionsApi.list },
  { label: "Accounts", group: "Finance", load: financialAccountsApi.list },
  { label: "Categories", group: "Transactions", load: transactionCategoriesApi.list },
  { label: "Tags", group: "Transactions", load: transactionTagsApi.list },
  { label: "Tag assignments", group: "Transactions", load: transactionTagAssignmentsApi.list },
  { label: "Transactions", group: "Transactions", load: transactionsApi.list },
  { label: "Recurring", group: "Transactions", load: recurringTransactionsApi.list },
  { label: "Imports", group: "Transactions", load: transactionImportsApi.list },
  { label: "Imported rows", group: "Transactions", load: importedTransactionsApi.list },
  { label: "Budgets", group: "Planning", load: budgetsApi.list },
  { label: "Budget categories", group: "Planning", load: budgetCategoriesApi.list },
  { label: "Goals", group: "Planning", load: goalsApi.list },
  { label: "Contributions", group: "Planning", load: goalContributionsApi.list },
  { label: "Attachments", group: "Planning", load: attachmentsApi.list },
  { label: "Bill reminders", group: "Planning", load: billRemindersApi.list },
];

export function Dashboard() {
  const [user, setUser] = useState<User | null>(null);
  const [checkingSession, setCheckingSession] = useState(
    () => Boolean(getAuthToken()),
  );

  useEffect(() => {
    if (!getAuthToken()) {
      return;
    }

    authApi
      .me()
      .then(setUser)
      .catch(() => setUser(null))
      .finally(() => setCheckingSession(false));
  }, []);

  if (checkingSession) {
    return (
      <main className="flex min-h-screen items-center justify-center bg-slate-50">
        <p className="text-sm text-slate-500">Checking session...</p>
      </main>
    );
  }

  if (!user) {
    return (
      <main className="flex min-h-screen items-center bg-slate-50 px-4 py-12">
        <AuthPanel onAuthenticated={setUser} />
      </main>
    );
  }

  return (
    <AuthenticatedDashboard
      user={user}
      resources={resources}
      onLogout={() => setUser(null)}
    />
  );
}
