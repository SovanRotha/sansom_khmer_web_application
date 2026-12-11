import { createResourceApi } from "./resource";
import type {
  Currency,
  ExchangeRate,
  FinancialAccount,
  FinancialInstitution,
} from "./types";

export const currenciesApi = createResourceApi<Currency>("/currencies");
export const exchangeRatesApi =
  createResourceApi<ExchangeRate>("/exchange-rates");
export const financialInstitutionsApi =
  createResourceApi<FinancialInstitution>("/financial-institutions");
export const financialAccountsApi =
  createResourceApi<FinancialAccount>("/financial-accounts");
