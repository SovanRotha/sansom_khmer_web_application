import { apiRequest, setAuthToken } from "./client";
import type { ApiResource, AuthData, User } from "./types";

type RegisterInput = {
  name: string;
  email: string;
  password: string;
  password_confirmation: string;
};

type LoginInput = {
  email: string;
  password: string;
  /** Stay signed in after the browser closes. */
  remember: boolean;
};

type ResetPasswordInput = {
  token: string;
  email: string;
  password: string;
  password_confirmation: string;
};

export type TelegramLoginStart = {
  key: string;
  secret: string;
  /** Shown on the website and in the bot, so the person can check they match. */
  code: string;
  url: string;
  expires_in: number;
};

export type TelegramLoginCheck =
  | { status: "pending" | "denied" | "expired" }
  | { status: "needs_account"; name: string }
  | ({ status: "signed_in" } & AuthData);

function persistAuth(response: ApiResource<AuthData>, remember = true): AuthData {
  setAuthToken(response.data.token, remember);
  return response.data;
}

export const authApi = {
  me() {
    return apiRequest<ApiResource<User>>("/me").then((response) => response.data);
  },
  register(input: RegisterInput) {
    return apiRequest<ApiResource<AuthData>>("/register", {
      method: "POST",
      body: input,
      auth: false,
    }).then(persistAuth);
  },
  login(input: LoginInput) {
    return apiRequest<ApiResource<AuthData>>("/login", {
      method: "POST",
      body: input,
      auth: false,
    }).then((response) => persistAuth(response, input.remember));
  },
  /** Signs in with the token from Google's button. A first visit creates the account. */
  google(input: { credential: string; remember: boolean }) {
    return apiRequest<ApiResource<AuthData>>("/auth/google", {
      method: "POST",
      body: input,
      auth: false,
    }).then((response) => persistAuth(response, input.remember));
  },
  /** "Sign in with Telegram": a code for this browser and the link that opens the bot. */
  telegramStart() {
    return apiRequest<ApiResource<TelegramLoginStart>>("/auth/telegram/start", {
      method: "POST",
      auth: false,
    }).then((response) => response.data);
  },
  /** Asks whether the person has answered in Telegram yet; signs in once they tapped Yes. */
  telegramCheck(input: { key: string; secret: string; remember: boolean }) {
    return apiRequest<ApiResource<TelegramLoginCheck>>("/auth/telegram/check", {
      method: "POST",
      body: input,
      auth: false,
    }).then((response) => {
      if (response.data.status === "signed_in") setAuthToken(response.data.token, input.remember);
      return response.data;
    });
  },
  /** A Telegram with no account yet: creates one, or links the account that uses this email. */
  telegramFinish(input: { key: string; secret: string; name: string; email: string; password?: string; remember: boolean }) {
    return apiRequest<ApiResource<{ status: "needs_password" } | ({ status: "signed_in" } & AuthData)>>("/auth/telegram/finish", {
      method: "POST",
      body: input,
      auth: false,
    }).then((response) => {
      if (response.data.status === "signed_in") setAuthToken(response.data.token, input.remember);
      return response.data;
    });
  },
  /** Sends a reset link by email (and Telegram, if linked). The answer is the same for every address. */
  forgotPassword(email: string) {
    return apiRequest<{ message: string }>("/forgot-password", {
      method: "POST",
      body: { email },
      auth: false,
    });
  },
  /** Sets a new password from a reset link, then signs in. */
  resetPassword(input: ResetPasswordInput) {
    return apiRequest<ApiResource<AuthData>>("/reset-password", {
      method: "POST",
      body: input,
      auth: false,
    }).then((response) => persistAuth(response));
  },
  async logout() {
    await apiRequest<{ message: string }>("/logout", {
      method: "POST",
    });
    setAuthToken(null);
  },
};
