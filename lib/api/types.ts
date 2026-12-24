export type ApiResource<T> = {
  data: T;
};

export type ApiCollection<T> = {
  data: T[];
};

export type ApiValidationErrors = Record<string, string[]>;

export type User = {
  id: number;
  name: string;
  email: string;
  email_verified_at: string | null;
  is_admin?: boolean;
  created_at: string;
  updated_at: string;
  profile?: UserProfile | null;
  settings?: UserSetting | null;
};

export type UserProfile = {
  id: number;
  user_id: number;
  phone_number: string | null;
  date_of_birth: string | null;
  gender: string | null;
  avatar: string | null;
  created_at: string;
  updated_at: string;
};

export type AuthData = {
  user: User;
  token: string;
  token_type: "Bearer";
};

export type Currency = {
  id: number;
  code: string;
  name: string;
  symbol: string;
  decimal_places: number;
  is_active: boolean;
  created_at: string;
  updated_at: string;
};

export type ExchangeRate = {
  id: number;
  base_currency_id: number;
  target_currency_id: number;
  rate: string;
  effective_date: string;
  source: string | null;
  created_at: string;
  base_currency?: Currency;
  target_currency?: Currency;
};

export type UsdCurrencyRate = {
  code: string;
  name: string;
  symbol: string;
  decimal_places: number;
  rate: number | null;
};

export type UsdCurrencyRatesResponse = {
  data: UsdCurrencyRate[];
  meta: {
    base: "USD";
    updated_at: string | null;
    source: string;
  };
};

export type CurrencyConversion = {
  from: string;
  to: string;
  amount: number;
  result: number;
  rate: number | null;
  updated_at: string | null;
  source: string;
};

export type FinancialInstitution = {
  id: number;
  name: string;
  code: string | null;
  logo: string | null;
  is_active: boolean;
  created_at: string;
  updated_at: string;
};

export type FinancialAccount = {
  id: number;
  institution_id: number | null;
  currency_id: number;
  name: string;
  account_type: FinancialAccountTypeValue;
  account_number_masked: string | null;
  opening_balance: string;
  opening_balance_date: string;
  is_active: boolean;
  term_length: number | null;
  term_unit: "month" | "year" | null;
  /** What is in the account today, or null when an exchange rate is missing. */
  current_balance?: number | null;
  /** The day a fixed savings account can be used again. */
  matures_on: string | null;
  is_locked: boolean;
  created_at: string;
  updated_at: string;
  institution?: FinancialInstitution | null;
  currency?: Currency;
};

export type FinancialAccountTypeValue =
  | "cash"
  | "bank"
  | "checking"
  | "savings"
  | "fixed_savings"
  | "credit_card"
  | "investment"
  | "wallet"
  | "loan";

export type FinancialAccountType = {
  value: FinancialAccountTypeValue;
  label: string;
};

export type UserSetting = {
  id: number;
  user_id: number;
  language: string;
  default_currency_id: number;
  theme: string;
  timezone: string;
  created_at: string;
  updated_at: string;
  default_currency?: Currency;
};

export type Notification = {
  id: number;
  user_id: number;
  type: string;
  title: string;
  message: string;
  data: Record<string, unknown> | null;
  read_at: string | null;
  created_at: string;
};

export type NotificationPreferences = {
  id: number;
  user_id: number;
  email_enabled: boolean;
  budget_alerts: boolean;
  savings_reminders: boolean;
  monthly_summary: boolean;
  activity_alerts: boolean;
  telegram_enabled: boolean;
  telegram_linked: boolean;
  /** Such as @dara: the Telegram account the alerts go to. */
  telegram_account: string | null;
  created_at: string;
  updated_at: string;
};

export type NotificationPage = {
  data: Notification[];
  meta: { current_page: number; last_page: number; total: number; unread_count: number };
};

export type AiMessage = {
  id: number;
  conversation_id: number;
  role: "user" | "assistant" | "system";
  content: string;
  created_at: string;
};

export type AiConversation = {
  id: number;
  user_id: number;
  title: string | null;
  created_at: string;
  updated_at: string;
  messages_count?: number;
  latest_message?: AiMessage | null;
  messages?: AiMessage[];
};

export type AiInsight = {
  id: number;
  user_id: number;
  insight_type: string;
  title: string;
  content: string;
  priority: "low" | "medium" | "high";
  period_start: string | null;
  period_end: string | null;
  is_read: boolean;
  created_at: string;
};

export type TransactionCategory = {
  id: number;
  user_id: number;
  name: string;
  icon: string | null;
  color: string | null;
  type: string;
  parent_id: number | null;
  is_system: boolean;
  created_at: string;
  updated_at: string;
};

export type TransactionTag = {
  id: number;
  user_id: number;
  name: string;
  color: string | null;
  created_at: string;
  updated_at: string;
};

export type TransactionTagAssignment = {
  id: number;
  transaction_id: number;
  tag_id: number;
  created_at: string;
};

export type Transaction = {
  id: number;
  user_id: number;
  account_id: number;
  category_id: number | null;
  amount: string;
  currency_id: number;
  transaction_date: string;
  description: string | null;
  notes: string | null;
  type: string;
  /** Where a transfer arrives, and how much when that account uses another currency. */
  transfer_account_id: number | null;
  transfer_amount: string | null;
  /** Set when this is money saved to a goal, which is changed there. */
  goal_contribution?: GoalContribution | null;
  is_recurring: boolean;
  recurring_rule_id: number | null;
  created_at: string;
  updated_at: string;
};

export type RecurringTransaction = {
  id: number;
  user_id: number;
  account_id: number;
  category_id: number | null;
  amount: string;
  currency_id: number;
  type: string;
  frequency: string;
  interval: number;
  start_date: string;
  end_date: string | null;
  next_due_date: string;
  description: string | null;
  is_active: boolean;
  last_processed_at: string | null;
  created_at: string;
  updated_at: string;
};

export type TransactionImport = {
  id: number;
  user_id: number;
  account_id: number;
  file_name: string;
  file_type: string;
  status: string;
  imported_count: number;
  error_count: number;
  error_log: string | null;
  started_at: string | null;
  completed_at: string | null;
  created_at: string;
};

export type ImportedTransaction = {
  id: number;
  import_id: number;
  raw_data: string;
  transaction_id: number | null;
  status: string;
  error_message: string | null;
  created_at: string;
};

export type Budget = {
  id: number;
  user_id: number;
  name: string;
  period_type: string;
  start_date: string;
  end_date: string;
  total_amount: string;
  currency_id: number;
  is_active: boolean;
  created_at: string;
  updated_at: string;
};

export type BudgetCategory = {
  id: number;
  budget_id: number;
  category_id: number;
  allocated_amount: string;
  spent_amount: string;
  created_at: string;
  updated_at: string;
};

export type Goal = {
  id: number;
  user_id: number;
  name: string;
  target_amount: string;
  currency_id: number;
  current_amount: string;
  target_date: string | null;
  status: string;
  description: string | null;
  icon: string | null;
  color: string | null;
  account_id: number | null;
  /** "milestones" reminds at 25/50/75/100% and as the date gets close; "daily" on each day nothing was saved. */
  reminder_mode: "milestones" | "daily";
  /** How often its saving plan asks to save, or null without a plan. */
  plan_frequency: SavingPlanFrequency | null;
  currency?: Currency | null;
  account?: FinancialAccount | null;
  contributions?: GoalContribution[];
  created_at: string;
  updated_at: string;
};

export type SavingPlanFrequency = "recommended" | "daily" | "weekly" | "monthly";

/** One dated amount of a saving plan; saved once a contribution points to it. */
export type GoalPlanStep = {
  id: number;
  goal_id: number;
  due_date: string;
  amount: string;
  goal_contribution_id: number | null;
};

export type SavingPlan = {
  goal: Goal;
  frequency: SavingPlanFrequency | null;
  /** How often to save for the time left, or null when the goal has no date ahead. */
  recommended_frequency: Exclude<SavingPlanFrequency, "recommended"> | null;
  steps: GoalPlanStep[];
};

export type GoalContribution = {
  id: number;
  goal_id: number;
  amount: string;
  contribution_date: string;
  notes: string | null;
  transaction_id: number | null;
  from_account_id: number | null;
  created_at: string;
};

export type Attachment = {
  id: number;
  user_id: number;
  transaction_id: number | null;
  file_name: string;
  file_path: string;
  file_type: string;
  file_size: number;
  description: string | null;
  created_at: string;
};

export type BillReminder = {
  id: number;
  user_id: number;
  name: string;
  amount: string | null;
  currency_id: number;
  due_date: string;
  frequency: string | null;
  category_id: number | null;
  account_id: number | null;
  is_paid: boolean;
  paid_at: string | null;
  notes: string | null;
  created_at: string;
  updated_at: string;
};

export type FeedbackType = "bug" | "suggestion" | "other";

export type FeedbackStatus = "open" | "reviewing" | "resolved" | "closed";

export type UserFeedback = {
  id: number;
  user_id: number;
  type: FeedbackType;
  subject: string;
  message: string;
  status: FeedbackStatus;
  created_at: string;
};
