import { apiRequest } from "./client";
import { createResourceApi } from "./resource";
import type { ApiResource, Currency, FinancialAccount } from "./types";

export type RentalMeter = "electricity" | "water";

export type RentalFee = { name: string; amount: number; currency_id: number };

export type RentalTenant = {
  id: number;
  room_id: number;
  name: string;
  phone: string | null;
  move_in_date: string;
  contract_end_date: string | null;
  move_out_date: string | null;
  deposit_amount: string;
  notes: string | null;
};

export type RentalRoom = {
  id: number;
  property_id: number;
  name: string;
  rent_amount: string;
  electricity_rate: string | null;
  water_rate: string | null;
  notes: string | null;
  current_tenant?: RentalTenant | null;
  /** Each meter's latest reading: where its next bill starts. */
  last_readings?: Record<RentalMeter, { reading: number; read_on: string } | null>;
};

export type RentalProperty = {
  id: number;
  name: string;
  address: string | null;
  currency_id: number;
  account_id: number | null;
  utility_currency_id: number | null;
  electricity_rate: string | null;
  water_rate: string | null;
  fees: RentalFee[] | null;
  due_day: number;
  /** The day of the month the owner is reminded to read the meters; null for no reminder. */
  reading_day: number | null;
  /** How tenants pay, printed on the bill sent to them, such as "ABA 000 123 456 · Sok Dara". */
  payment_note: string | null;
  /** The owner's own bank QR picture as a data URL. Left off the property that comes with a bill. */
  payment_qr?: string | null;
  notes: string | null;
  currency?: Currency;
  utility_currency?: Currency | null;
  account?: FinancialAccount | null;
  rooms?: RentalRoom[];
};

export type RentalBillLine = {
  kind: "rent" | RentalMeter | "fee";
  label: string;
  amount: number;
  currency_id: number;
  previous?: number;
  current?: number;
  usage?: number;
  unit?: string;
  rate?: number;
};

export type RentalPayment = {
  id: number;
  bill_id: number;
  amount: string;
  paid_on: string;
  account_id: number | null;
  transaction_id: number | null;
  notes: string | null;
  account?: FinancialAccount | null;
};

export type RentalBillStatus = "unpaid" | "partial" | "paid";

export type RentalBill = {
  id: number;
  room_id: number;
  tenant_id: number | null;
  period: string;
  due_date: string;
  lines: RentalBillLine[];
  total_amount: string;
  currency_id: number;
  notes: string | null;
  paid_amount: number;
  balance_due: number;
  status: RentalBillStatus;
  room?: RentalRoom & { property?: RentalProperty };
  tenant?: RentalTenant | null;
  currency?: Currency;
  payments?: RentalPayment[];
};

/** The readings a bill is worked out from. A starting number is only needed for a meter's first bill. */
export type RentalBillInput = {
  room_id: number;
  period: string;
  read_on?: string;
  electricity_reading?: number | null;
  water_reading?: number | null;
  electricity_start?: number | null;
  water_start?: number | null;
  due_date?: string;
  notes?: string | null;
};

/** Meter day: the readings of many rooms of one property, made into bills at once. */
export type RentalBillBatchInput = {
  property_id: number;
  period: string;
  read_on?: string;
  rooms: Omit<RentalBillInput, "period" | "read_on" | "due_date" | "notes">[];
};

export type RentalBillPreview = Pick<RentalBill, "lines" | "currency_id"> & { total_amount: number };

export const rentalPropertiesApi = createResourceApi<RentalProperty>("/rental-properties");
export const rentalRoomsApi = createResourceApi<RentalRoom>("/rental-rooms");
export const rentalTenantsApi = createResourceApi<RentalTenant>("/rental-tenants");

export const rentalBillsApi = {
  ...createResourceApi<RentalBill, RentalBillInput, Partial<RentalBillInput>>("/rental-bills"),
  forMonth: async (period: string) => {
    const response = await apiRequest<ApiResource<RentalBill[]>>(`/rental-bills?period=${encodeURIComponent(period)}`);
    return response.data;
  },
  /** Bills from months before this one that are not fully paid yet. */
  owedBefore: async (period: string) => {
    const response = await apiRequest<ApiResource<RentalBill[]>>(`/rental-bills?unpaid=1&before=${encodeURIComponent(period)}`);
    return response.data;
  },
  /** All or nothing: a wrong row saves no bill, and its errors are named such as rooms.2.electricity_reading. */
  createMany: async (input: RentalBillBatchInput) => {
    const response = await apiRequest<ApiResource<RentalBill[]>>("/rental-bills/batch", { method: "POST", body: input });
    return response.data;
  },
  preview: async (input: RentalBillInput) => {
    const response = await apiRequest<ApiResource<RentalBillPreview>>("/rental-bills/preview", { method: "POST", body: input });
    return response.data;
  },
};

export const rentalPaymentsApi = {
  create: async (input: { bill_id: number; amount: number; paid_on: string; account_id: number; notes?: string | null }) => {
    const response = await apiRequest<ApiResource<RentalPayment>>("/rental-payments", { method: "POST", body: input });
    return response.data;
  },
  remove: (id: number) => apiRequest<void>(`/rental-payments/${id}`, { method: "DELETE" }),
};

export type RentalExpenseCategory = "electricity" | "water" | "repair" | "cleaning" | "internet" | "tax" | "other";

/** Money the owner paid out for a property. Paid from an account, it is also an expense transaction there. */
export type RentalExpense = {
  id: number;
  property_id: number;
  category: RentalExpenseCategory;
  amount: string;
  currency_id: number;
  /** The month it is for, as its first day. */
  period: string;
  spent_on: string;
  account_id: number | null;
  transaction_id: number | null;
  notes: string | null;
  currency?: Currency;
  account?: FinancialAccount | null;
};

export type RentalExpenseInput = {
  property_id: number;
  category: RentalExpenseCategory;
  amount: number;
  currency_id: number;
  spent_on: string;
  period?: string;
  account_id?: number | null;
  notes?: string | null;
};

type UtilitySummary = { charged: number; cost: number | null; margin: number | null };

/** A property's month, every amount in its own currency. */
export type RentalSummary = {
  property_id: number;
  currency_id: number;
  billed: number;
  received: number;
  costs: number;
  profit: number;
  costs_by_category: Partial<Record<RentalExpenseCategory, number>>;
  utilities: Record<RentalMeter, UtilitySummary>;
  /** Some amount could not be converted, for lack of a saved exchange rate. */
  missing_rate: boolean;
};

export const rentalExpensesApi = {
  forMonth: async (period: string) => {
    const response = await apiRequest<ApiResource<RentalExpense[]>>(`/rental-expenses?period=${encodeURIComponent(period)}`);
    return response.data;
  },
  create: async (input: RentalExpenseInput) => {
    const response = await apiRequest<ApiResource<RentalExpense>>("/rental-expenses", { method: "POST", body: input });
    return response.data;
  },
  remove: (id: number) => apiRequest<void>(`/rental-expenses/${id}`, { method: "DELETE" }),
};

export const rentalSummaryApi = {
  forMonth: async (period: string) => {
    const response = await apiRequest<ApiResource<RentalSummary[]>>(`/rental-summary?period=${encodeURIComponent(period)}`);
    return response.data;
  },
};

/** Rent billed, collected and still owed, costs and profit, for a month or a whole year. */
export type RentalReportAmounts = {
  billed: number;
  collected: number;
  owed: number;
  costs: number;
  /** Rent billed less costs, as on the Rentals page. */
  profit: number;
};

export type RentalReport = {
  year: number;
  /** Years that can be chosen, the latest first. */
  years: number[];
  /** Every amount is in this currency: the property's own, or the main one for all properties. */
  currency_id: number | null;
  totals: RentalReportAmounts;
  months: (RentalReportAmounts & { period: string })[];
  costs_by_category: Partial<Record<RentalExpenseCategory, number>>;
  utilities: Record<RentalMeter, UtilitySummary>;
  properties: (RentalReportAmounts & { property_id: number; name: string })[];
  rooms: {
    room_id: number;
    property_id: number;
    room: string;
    tenant: string | null;
    billed: number;
    collected: number;
    owed: number;
    bills: number;
    paid_on_time: number;
    late: number;
  }[];
  missing_rate: boolean;
};

export const rentalReportApi = {
  forYear: async (year: number, propertyId: number | null) => {
    const query = new URLSearchParams({ year: String(year) });
    if (propertyId !== null) query.set("property_id", String(propertyId));
    const response = await apiRequest<ApiResource<RentalReport>>(`/rental-report?${query}`);
    return response.data;
  },
};
