import { apiRequest } from "./client";
import type { ApiResource, Notification, NotificationPage, NotificationPreferences } from "./types";

export const notificationsApi = {
  list: (page = 1) => apiRequest<NotificationPage>(`/notifications?page=${page}`),
  create: async (input: Pick<Notification, "type" | "title" | "message"> & { data?: Record<string, unknown> | null }) => {
    const response = await apiRequest<ApiResource<Notification>>("/notifications", { method: "POST", body: input });
    return response.data;
  },
  markRead: async (id: number) => {
    const response = await apiRequest<ApiResource<Notification>>(`/notifications/${id}/read`, { method: "PATCH" });
    return response.data;
  },
  markAllRead: () => apiRequest<{ message: string }>("/notifications/read-all", { method: "PATCH" }),
  remove: (id: number) => apiRequest<void>(`/notifications/${id}`, { method: "DELETE" }),
  preferences: async () => {
    const response = await apiRequest<ApiResource<NotificationPreferences>>("/notification-preferences");
    return response.data;
  },
  updatePreferences: async (input: Partial<Pick<NotificationPreferences, "email_enabled" | "budget_alerts" | "savings_reminders" | "monthly_summary" | "activity_alerts">>) => {
    const response = await apiRequest<ApiResource<NotificationPreferences>>("/notification-preferences", { method: "PUT", body: input });
    return response.data;
  },
  connectTelegram: async () => {
    const response = await apiRequest<ApiResource<{ bot_link: string; expires_at: string }>>("/telegram/connect", { method: "POST" });
    return response.data;
  },
  disconnectTelegram: () => apiRequest<{ data: { telegram_enabled: boolean; telegram_linked: boolean } }>("/telegram/connect", { method: "DELETE" }),
};
