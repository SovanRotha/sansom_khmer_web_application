import { apiRequest } from "./client";
import type { ApiResource, FeedbackType, UserFeedback } from "./types";

export const feedbackApi = {
  list: async () => {
    const response = await apiRequest<ApiResource<UserFeedback[]>>("/feedback");
    return response.data;
  },
  create: async (input: { type: FeedbackType; subject: string; message: string }) => {
    const response = await apiRequest<ApiResource<UserFeedback>>("/feedback", { method: "POST", body: input });
    return response.data;
  },
};
