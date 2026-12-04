import { useMutation, useQuery } from "@tanstack/react-query";
import { api } from "@/lib/api";
import type { AiChatResponse, AiSessionHistoryResponse } from "@/types";

const AI_TOKEN_KEY = "hostelia_ai_guest_token";

function createFallbackUuid(): string {
  if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") {
    return crypto.randomUUID();
  }
  return `guest-${Date.now()}-${Math.random().toString(16).slice(2, 12)}`;
}

export function getOrCreateAiGuestToken(): string {
  try {
    const existing = window.localStorage.getItem(AI_TOKEN_KEY);
    if (existing && existing.length >= 8) {
      return existing;
    }
    const created = createFallbackUuid();
    window.localStorage.setItem(AI_TOKEN_KEY, created);
    return created;
  } catch {
    return createFallbackUuid();
  }
}

export function setAiGuestToken(token: string): void {
  try {
    window.localStorage.setItem(AI_TOKEN_KEY, token);
  } catch {
    // ignore storage restrictions
  }
}

export function resetAiGuestToken(): string {
  const next = createFallbackUuid();
  setAiGuestToken(next);
  return next;
}

export function useAiSessionHistory(guestToken: string, enabled: boolean) {
  return useQuery({
    queryKey: ["ai-session", guestToken],
    enabled: enabled && Boolean(guestToken),
    staleTime: 60 * 1000,
    retry: false,
    queryFn: async () =>
      (
        await api.get<AiSessionHistoryResponse>(
          `/ai/sessions/${encodeURIComponent(guestToken)}`,
        )
      ).data,
  });
}

export function useSendAiMessage() {
  return useMutation({
    mutationFn: async (payload: { message: string; guestToken?: string }) =>
      (await api.post<AiChatResponse>("/ai/chat", payload)).data,
  });
}
