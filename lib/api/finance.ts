import { apiRequest } from "./client";
import { createResourceApi } from "./resource";
import type {
  ApiResource,
  Currency,
  ExchangeRate,
  FinancialAccount,
  FinancialAccountType,
  FinancialInstitution,
  ApiCollection,
  UsdCurrencyRatesResponse,
  CurrencyConversion,
} from "./types";

export const currenciesApi = createResourceApi<Currency>("/currencies");
/** Rates come from FastForex through the server, so they can only be read. */
export const exchangeRatesApi = {
  list: createResourceApi<ExchangeRate>("/exchange-rates").list,
  usdRates: () => apiRequest<UsdCurrencyRatesResponse>("/exchange-rates/usd"),
  convert: async (input: { from: string; to: string; amount: number }) =>
    (await apiRequest<ApiResource<CurrencyConversion>>("/exchange-rates/convert", { method: "POST", body: input })).data,
};
const financialInstitutionsResourceApi =
  createResourceApi<FinancialInstitution>("/financial-institutions");
export const financialInstitutionsApi = {
  ...financialInstitutionsResourceApi,
  uploadLogo(id: number, file: File) {
    const body = new FormData();
    body.append("logo", file);
    return apiRequest<ApiResource<FinancialInstitution>>(
      `/financial-institutions/${id}/logo`,
      { method: "POST", body },
    ).then((response) => response.data);
  },
  removeLogo(id: number) {
    return apiRequest<ApiResource<FinancialInstitution>>(
      `/financial-institutions/${id}/logo`,
      { method: "DELETE" },
    ).then((response) => response.data);
  },
};
export const financialAccountsApi =
  createResourceApi<FinancialAccount>("/financial-accounts");
export const financialAccountTypesApi = {
  list: async () =>
    (await apiRequest<ApiCollection<FinancialAccountType>>(
      "/financial-account-types",
    )).data,
};
