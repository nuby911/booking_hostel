import { useEffect, useRef, useState, type FormEvent } from "react";
import { MessageSquare, RotateCcw, Send, X } from "lucide-react";
import { AIChatRoomCard } from "@/components/ai/AIChatRoomCard";
import { Button } from "@/components/ui/button";
import {
  getOrCreateAiGuestToken,
  resetAiGuestToken,
  setAiGuestToken,
  useAiSessionHistory,
  useSendAiMessage,
} from "@/hooks/useAiChat";
import { ApiError } from "@/lib/api";
import type { ChatMessageItem } from "@/types";

const QUICK_PROMPTS = [
  "Harga termurah",
  "Kamar 2 orang",
  "Aturan check-in",
];

const WELCOME_TEXT =
  "Halo! Ada yang bisa dibantu seputar kamar, harga, atau fasilitas HOSTELIA?";

export interface AIChatWidgetProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

export function AIChatWidget({ open, onOpenChange }: AIChatWidgetProps) {
  const [guestToken, setGuestToken] = useState<string>(() =>
    getOrCreateAiGuestToken(),
  );
  const [messages, setMessages] = useState<ChatMessageItem[]>([]);
  const [input, setInput] = useState("");
  const [errorText, setErrorText] = useState<string | null>(null);
  const [hasHydrated, setHasHydrated] = useState(false);

  const listEndRef = useRef<HTMLDivElement | null>(null);
  const inputRef = useRef<HTMLInputElement | null>(null);

  const historyQuery = useAiSessionHistory(guestToken, open && !hasHydrated);
  const sendMutation = useSendAiMessage();

  useEffect(() => {
    if (historyQuery.data && !hasHydrated) {
      setMessages(historyQuery.data.messages);
      setHasHydrated(true);
    }
  }, [historyQuery.data, hasHydrated]);

  useEffect(() => {
    if (!open) return;
    listEndRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [open, messages, sendMutation.isPending]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onOpenChange(false);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, onOpenChange]);

  const sendMessage = async (rawText: string) => {
    const text = rawText.trim();
    if (!text || sendMutation.isPending) return;

    setErrorText(null);
    setInput("");

    const optimisticUser: ChatMessageItem = {
      id: `local-user-${Date.now()}`,
      sender: "user",
      message: text,
      recommendedRooms: [],
      createdAt: new Date().toISOString(),
    };
    setMessages((prev) => [...prev, optimisticUser]);

    try {
      const res = await sendMutation.mutateAsync({
        message: text,
        guestToken,
      });

      if (res.sessionToken && res.sessionToken !== guestToken) {
        setAiGuestToken(res.sessionToken);
        setGuestToken(res.sessionToken);
      }

      const aiMsg: ChatMessageItem = {
        id: `local-ai-${Date.now()}`,
        sender: "assistant",
        message: res.reply,
        recommendedRooms: res.recommendedRooms ?? [],
        createdAt: new Date().toISOString(),
      };
      setMessages((prev) => [...prev, aiMsg]);
    } catch (err) {
      const msg =
        err instanceof ApiError || err instanceof Error
          ? err.message
          : "Gagal mengirim pesan";
      setErrorText(msg);
    }
  };

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    void sendMessage(input);
  };

  const handleNewChat = () => {
    const nextToken = resetAiGuestToken();
    setGuestToken(nextToken);
    setMessages([]);
    setErrorText(null);
    setHasHydrated(true);
    inputRef.current?.focus();
  };

  const handleRoomNavigate = () => {
    if (window.innerWidth < 1024) {
      onOpenChange(false);
    }
  };

  return (
    <div className="no-print">
      {/* Desktop Floating Button */}
      {!open ? (
        <button
          type="button"
          onClick={() => onOpenChange(true)}
          aria-label="Buka Asisten AI"
          style={{ boxShadow: "var(--shadow-popover)" }}
          className="btn-tactile fixed right-6 bottom-6 z-40 hidden h-12 items-center gap-2.5 rounded-full border border-[#2563EB] bg-[#2563EB] px-5 text-sm font-semibold text-[#FFFFFF] hover:bg-[#1D4ED8] focus-visible:outline-2 focus-visible:outline-[#2563EB] focus-visible:outline-offset-2 lg:inline-flex"
        >
          <MessageSquare className="h-4 w-4 shrink-0" aria-hidden="true" />
          <span>Asisten AI</span>
        </button>
      ) : null}

      {/* Desktop Panel (380x540) & Mobile Full-Screen Sheet */}
      {open ? (
        <section
          role="dialog"
          aria-label="Asisten AI"
          style={{ boxShadow: "var(--shadow-popover)" }}
          className="ai-drawer-enter fixed inset-0 z-50 flex flex-col bg-[#FFFFFF] lg:inset-auto lg:right-6 lg:bottom-6 lg:h-[540px] lg:w-[380px] lg:overflow-hidden lg:rounded-[12px] lg:border lg:border-[#E5E7EB]"
        >
          {/* Header */}
          <header className="flex h-14 shrink-0 items-center justify-between border-b border-[#E5E7EB] bg-[#FFFFFF] px-4">
            <div className="flex items-center gap-2">
              <span
                className="h-2 w-2 rounded-full bg-[#2563EB]"
                aria-hidden="true"
              />
              <h2 className="text-sm font-semibold text-[#0A0A0A]">
                Asisten AI
              </h2>
            </div>

            <div className="flex items-center gap-1">
              {messages.length > 0 ? (
                <button
                  type="button"
                  onClick={handleNewChat}
                  aria-label="Chat baru"
                  title="Chat baru"
                  className="inline-flex h-9 w-9 items-center justify-center rounded-[8px] text-[#525252] hover:bg-[#F8FAFC] hover:text-[#0A0A0A]"
                >
                  <RotateCcw className="h-4 w-4" aria-hidden="true" />
                </button>
              ) : null}
              <button
                type="button"
                onClick={() => onOpenChange(false)}
                aria-label="Tutup Asisten AI"
                className="inline-flex h-9 w-9 items-center justify-center rounded-[8px] text-[#525252] hover:bg-[#F8FAFC] hover:text-[#0A0A0A]"
              >
                <X className="h-4 w-4" aria-hidden="true" />
              </button>
            </div>
          </header>

          {/* Messages */}
          <div className="flex-1 space-y-3 overflow-y-auto px-4 py-4">
            {/* Welcome bubble */}
            <div className="flex justify-start">
              <div className="max-w-[85%] rounded-[12px] border border-[#E5E7EB] bg-[#F8FAFC] px-3.5 py-2.5 text-sm leading-relaxed text-[#0A0A0A]">
                {WELCOME_TEXT}
              </div>
            </div>

            {/* Quick Prompt Chips (always available when chat is empty) */}
            {messages.length === 0 && !sendMutation.isPending ? (
              <div className="flex flex-wrap gap-1.5 pt-1">
                {QUICK_PROMPTS.map((chip) => (
                  <button
                    key={chip}
                    type="button"
                    onClick={() => void sendMessage(chip)}
                    className="btn-tactile rounded-full border border-[#2563EB] bg-[#FFFFFF] px-3 py-1.5 text-xs font-medium text-[#2563EB] hover:bg-[#EFF6FF]"
                  >
                    {chip}
                  </button>
                ))}
              </div>
            ) : null}

            {/* Message History */}
            {messages.map((msg) => {
              const isUser = msg.sender === "user";
              return (
                <div key={msg.id} className="space-y-2">
                  <div
                    className={
                      isUser ? "flex justify-end" : "flex justify-start"
                    }
                  >
                    <div
                      className={
                        isUser
                          ? "max-w-[85%] whitespace-pre-wrap rounded-[12px] bg-[#2563EB] px-3.5 py-2.5 text-sm leading-relaxed text-[#FFFFFF]"
                          : "max-w-[88%] whitespace-pre-wrap rounded-[12px] border border-[#E5E7EB] bg-[#F8FAFC] px-3.5 py-2.5 text-sm leading-relaxed text-[#0A0A0A]"
                      }
                    >
                      {msg.message}
                    </div>
                  </div>

                  {!isUser && msg.recommendedRooms.length > 0 ? (
                    <div className="space-y-2 pr-2">
                      {msg.recommendedRooms.map((room, idx) => (
                        <AIChatRoomCard
                          key={`${msg.id}-room-${room.id}`}
                          room={room}
                          index={idx}
                          onNavigate={handleRoomNavigate}
                        />
                      ))}
                    </div>
                  ) : null}
                </div>
              );
            })}

            {/* Typing Indicator */}
            {sendMutation.isPending ? (
              <div className="flex justify-start" role="status" aria-live="polite">
                <div className="inline-flex items-center gap-2 rounded-[12px] border border-[#E5E7EB] bg-[#F8FAFC] px-3.5 py-2.5 text-xs text-[#525252]">
                  <span className="inline-flex items-center gap-1">
                    <span className="ai-typing-dot" />
                    <span className="ai-typing-dot" />
                    <span className="ai-typing-dot" />
                  </span>
                  <span>Mencari...</span>
                </div>
              </div>
            ) : null}

            {errorText ? (
              <div
                role="alert"
                className="rounded-[8px] border border-[#FECACA] bg-[#FEF2F2] px-3 py-2 text-xs text-[#B91C1C]"
              >
                {errorText}
              </div>
            ) : null}

            <div ref={listEndRef} />
          </div>

          {/* Input Footer */}
          <form
            onSubmit={handleSubmit}
            className="flex shrink-0 items-center gap-2 border-t border-[#E5E7EB] bg-[#FFFFFF] p-3"
          >
            <input
              ref={inputRef}
              type="text"
              maxLength={1000}
              value={input}
              onChange={(e) => setInput(e.target.value)}
              placeholder="Tulis pesan..."
              disabled={sendMutation.isPending}
              className="h-11 flex-1 rounded-[8px] border border-[#E5E7EB] bg-[#FFFFFF] px-3 text-sm text-[#0A0A0A] placeholder:text-[#9CA3AF] focus:border-[#2563EB] focus:outline-none focus:ring-2 focus:ring-[#2563EB]/20 lg:h-10"
            />
            <Button
              type="submit"
              size="icon"
              disabled={!input.trim() || sendMutation.isPending}
              aria-label="Kirim"
            >
              <Send className="h-4 w-4" aria-hidden="true" />
            </Button>
          </form>
        </section>
      ) : null}
    </div>
  );
}
