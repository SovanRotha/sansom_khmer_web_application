import { apiRequest } from "./client";
import type { AiConversation, AiInsight, AiMessage, ApiCollection, ApiResource } from "./types";

export type AiConversationList = ApiCollection<AiConversation>;
export type AiInsightsResponse = {
  data: AiInsight[];
  meta: { unread_count: number };
};

export const aiApi = {
  conversations: async () => (await apiRequest<AiConversationList>("/ai/conversations")).data,
  conversation: async (id: number) => (await apiRequest<ApiResource<AiConversation>>(`/ai/conversations/${id}`)).data,
  sendMessage: async (content: string, conversationId?: number) => {
    const response = await apiRequest<ApiResource<{
      conversation: AiConversation;
      user_message: AiMessage;
      assistant_message: AiMessage;
    }>>("/ai/chat", {
      method: "POST",
      body: { content, conversation_id: conversationId },
    });
    return response.data;
  },
  deleteConversation: (id: number) => apiRequest<void>(`/ai/conversations/${id}`, { method: "DELETE" }),
  insights: async () => apiRequest<AiInsightsResponse>("/ai/insights"),
  generateInsights: async () => (await apiRequest<ApiCollection<AiInsight>>("/ai/insights/generate", { method: "POST" })).data,
  markInsightRead: async (id: number) => (await apiRequest<ApiResource<AiInsight>>(`/ai/insights/${id}/read`, { method: "PATCH" })).data,
  deleteInsight: (id: number) => apiRequest<void>(`/ai/insights/${id}`, { method: "DELETE" }),
};
