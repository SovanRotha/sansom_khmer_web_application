import { apiRequest } from "./client";
import { createResourceApi } from "./resource";
import type { ApiResource, User, UserProfile, UserSetting } from "./types";

type UserInput = {
  name?: string;
  email?: string;
  password?: string;
};

export const usersApi = createResourceApi<User, UserInput, UserInput>("/users");
const userProfilesResourceApi =
  createResourceApi<UserProfile>("/user-profiles");
export const userProfilesApi = {
  ...userProfilesResourceApi,
  uploadAvatar(id: number, file: File) {
    const body = new FormData();
    body.append("avatar", file);
    return apiRequest<ApiResource<UserProfile>>(
      `/user-profiles/${id}/avatar`,
      { method: "POST", body },
    ).then((response) => response.data);
  },
  removeAvatar(id: number) {
    return apiRequest<void>(`/user-profiles/${id}/avatar`, {
      method: "DELETE",
    });
  },
};
export const userSettingsApi = createResourceApi<UserSetting>("/user-settings");
