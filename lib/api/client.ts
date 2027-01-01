import { clearPageCache } from "../page-cache";
import { getLanguage } from "../language";
import type { ApiValidationErrors } from "./types";

/** The Sansom backend on Railway, used by the live website. */
const SERVER_API_URL = "https://sansombackendv1-production-34298887.up.railway.app/api";

/**
 * Where the backend is. NEXT_PUBLIC_API_URL decides when it is set. Otherwise a page opened on this
 * computer, or from a phone on the same Wi-Fi, uses the backend running here, and the live site uses the server.
 */
function apiBaseUrl(): string {
  const configured = process.env.NEXT_PUBLIC_API_URL?.trim();
  if (configured) return configured.replace(/\/$/, "");
  if (typeof window === "undefined") return SERVER_API_URL;
  const { hostname } = window.location;
  const isLocal = hostname === "localhost" || hostname === "127.0.0.1" || hostname.endsWith(".local")
    || /^(10|192\.168|172\.(1[6-9]|2\d|3[01]))\./.test(hostname);
  return isLocal ? `http://${hostname}:8000/api` : SERVER_API_URL;
}
const TOKEN_KEY = "sansom_auth_token";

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

  return window.localStorage.getItem(TOKEN_KEY) ?? window.sessionStorage.getItem(TOKEN_KEY);
}

/**
 * Keeps the sign-in token. A remembered sign-in survives closing the browser; otherwise it is kept
 * only for this tab's session (and the server ends it after a few hours anyway).
 */
export function setAuthToken(token: string | null, remember = true): void {
  if (typeof window === "undefined") {
    return;
  }

  // Signing in or out: the next person must not see these records.
  clearPageCache();

  window.localStorage.removeItem(TOKEN_KEY);
  window.sessionStorage.removeItem(TOKEN_KEY);
  if (token) {
    (remember ? window.localStorage : window.sessionStorage).setItem(TOKEN_KEY, token);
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

  return `${apiBaseUrl().replace(/\/api\/?$/, "")}/storage/${storagePath}`;
}

export async function apiRequest<T>(
  path: string,
  { body, auth = true, headers, ...options }: RequestOptions = {},
): Promise<T> {
  const requestHeaders = new Headers(headers);
  requestHeaders.set("Accept", "application/json");
  // Lets the server answer in the language the site is shown in, where it can.
  if (typeof document !== "undefined") {
    requestHeaders.set("Accept-Language", getLanguage());
  }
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
    response = await fetch(`${apiBaseUrl()}${path}`, {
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
