import { clearPageCache } from "../page-cache";
import type { ApiValidationErrors } from "./types";

const API_BASE_URL =
  process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:8000/api";
const TOKEN_KEY = "sansom_auth_token";
const STORAGE_BASE_URL = API_BASE_URL.replace(/\/api\/?$/, "");

type RequestOptions = Omit<RequestInit, "body"> & {
  body?: unknown;
  auth?: boolean;
};

export class ApiError extends Error {
  constructor(
    message: string,
    readonly status: number,
    readonly errors?: ApiValidationErrors,
  ) {
    super(message);
    this.name = "ApiError";
  }
}

export function getAuthToken(): string | null {
  if (typeof window === "undefined") {
    return null;
  }

  return window.localStorage.getItem(TOKEN_KEY);
}

export function setAuthToken(token: string | null): void {
  if (typeof window === "undefined") {
    return;
  }

  // Signing in or out: the next person must not see these records.
  clearPageCache();

  if (token) {
    window.localStorage.setItem(TOKEN_KEY, token);
  } else {
    window.localStorage.removeItem(TOKEN_KEY);
  }
}

export function getStorageUrl(path: string | null | undefined): string | null {
  if (!path) {
    return null;
  }

  if (/^https?:\/\//i.test(path)) {
    return path;
  }

  const storagePath = path
    .replace(/^\/+/, "")
    .split("/")
    .map(encodeURIComponent)
    .join("/");

  return `${STORAGE_BASE_URL}/storage/${storagePath}`;
}

export async function apiRequest<T>(
  path: string,
  { body, auth = true, headers, ...options }: RequestOptions = {},
): Promise<T> {
  const requestHeaders = new Headers(headers);
  requestHeaders.set("Accept", "application/json");
  const isFormData = typeof FormData !== "undefined" && body instanceof FormData;

  if (isFormData) {
    requestHeaders.delete("Content-Type");
  } else if (body !== undefined) {
    requestHeaders.set("Content-Type", "application/json");
  }

  const token = getAuthToken();
  if (auth && token) {
    requestHeaders.set("Authorization", `Bearer ${token}`);
  }

  let response: Response;

  try {
    response = await fetch(`${API_BASE_URL}${path}`, {
      ...options,
      headers: requestHeaders,
      body:
        body === undefined
          ? undefined
          : isFormData
            ? body
            : JSON.stringify(body),
    });
  } catch {
    throw new ApiError(
      "Unable to reach the API. Make sure the backend server is running.",
      0,
    );
  }

  if (response.status === 204) {
    return undefined as T;
  }

  const payload = (await response.json().catch(() => null)) as
    | {
        message?: string;
        errors?: ApiValidationErrors;
      }
    | null;

  if (!response.ok) {
    throw new ApiError(
      payload?.message ?? "The API request failed.",
      response.status,
      payload?.errors,
    );
  }

  return payload as T;
}
