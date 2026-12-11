import { createResourceApi } from "./resource";
import type { User, UserProfile, UserSetting } from "./types";

export const usersApi = createResourceApi<User>("/users");
export const userProfilesApi = createResourceApi<UserProfile>("/user-profiles");
export const userSettingsApi = createResourceApi<UserSetting>("/user-settings");
