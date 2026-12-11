import { apiRequest } from "./client";
import type { ApiCollection, ApiResource } from "./types";

export type ResourceApi<T, CreateInput = Partial<T>, UpdateInput = Partial<T>> = {
  list: () => Promise<T[]>;
  get: (id: number) => Promise<T>;
  create: (input: CreateInput) => Promise<T>;
  update: (id: number, input: UpdateInput) => Promise<T>;
  remove: (id: number) => Promise<void>;
};

export function createResourceApi<
  T,
  CreateInput = Partial<T>,
  UpdateInput = Partial<T>,
>(path: string): ResourceApi<T, CreateInput, UpdateInput> {
  return {
    list: async () => {
      const response = await apiRequest<ApiCollection<T>>(path);
      return response.data;
    },
    get: async (id) => {
      const response = await apiRequest<ApiResource<T>>(`${path}/${id}`);
      return response.data;
    },
    create: async (input) => {
      const response = await apiRequest<ApiResource<T>>(path, {
        method: "POST",
        body: input,
      });
      return response.data;
    },
    update: async (id, input) => {
      const response = await apiRequest<ApiResource<T>>(`${path}/${id}`, {
        method: "PUT",
        body: input,
      });
      return response.data;
    },
    remove: (id) =>
      apiRequest<void>(`${path}/${id}`, {
        method: "DELETE",
      }),
  };
}
