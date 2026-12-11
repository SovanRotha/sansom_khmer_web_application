import { createResourceApi } from "./resource";
import type {
  Attachment,
  BillReminder,
  Budget,
  BudgetCategory,
  Goal,
  GoalContribution,
} from "./types";

export const budgetsApi = createResourceApi<Budget>("/budgets");
export const budgetCategoriesApi =
  createResourceApi<BudgetCategory>("/budget-categories");
export const goalsApi = createResourceApi<Goal>("/goals");
export const goalContributionsApi =
  createResourceApi<GoalContribution>("/goal-contributions");
export const attachmentsApi = createResourceApi<Attachment>("/attachments");
export const billRemindersApi =
  createResourceApi<BillReminder>("/bill-reminders");
