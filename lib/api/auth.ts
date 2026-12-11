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
};

function persistAuth(response: ApiResource<AuthData>): AuthData {
  setAuthToken(response.data.token);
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
    }).then(persistAuth);
  },
  async logout() {
    await apiRequest<{ message: string }>("/logout", {
      method: "POST",
    });
    setAuthToken(null);
  },
};
