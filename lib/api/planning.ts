import { apiRequest } from "./client";
import { createResourceApi } from "./resource";
import type {
  Attachment,
  BillReminder,
  Budget,
  BudgetCategory,
  Goal,
  GoalContribution,
  GoalPlanStep,
  SavingPlan,
  SavingPlanFrequency,
} from "./types";

export const budgetsApi = createResourceApi<Budget>("/budgets");
export const budgetCategoriesApi =
  createResourceApi<BudgetCategory>("/budget-categories");
export const goalsApi = createResourceApi<Goal>("/goals");
export const goalContributionsApi =
  createResourceApi<GoalContribution>("/goal-contributions");

/** A goal's saving plan: dated amounts that add up to what is left to save. */
export const savingPlansApi = {
  get: async (goalId: number) =>
    (await apiRequest<{ data: SavingPlan }>(`/goals/${goalId}/plan`)).data,
  make: async (
    goalId: number,
    input: { frequency: SavingPlanFrequency; target_amount?: number; target_date?: string },
  ) =>
    (await apiRequest<{ data: SavingPlan }>(`/goals/${goalId}/plan`, { method: "POST", body: input })).data,
  remove: (goalId: number) => apiRequest<void>(`/goals/${goalId}/plan`, { method: "DELETE" }),
  /** Saves one step as a contribution, today, as new money or moved from another account. */
  saveStep: (step: GoalPlanStep, contributionDate: string, fromAccountId: number | null) =>
    goalContributionsApi.create({
      goal_id: step.goal_id,
      amount: step.amount,
      contribution_date: contributionDate,
      from_account_id: fromAccountId,
      notes: "Saving plan",
      plan_step_id: step.id,
    } as Partial<GoalContribution>),
};
export const attachmentsApi = createResourceApi<Attachment>("/attachments");
export const billRemindersApi =
  createResourceApi<BillReminder>("/bill-reminders");
