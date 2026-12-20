"use client";

import { useEffect, useRef, useState, type FormEvent } from "react";
import { aiApi, ApiError, type AiConversation, type AiMessage } from "@/lib/api";
import { isPageCached, useCachedState } from "@/lib/page-cache";
import { Pagination, usePagination } from "./pagination";

type ChatMessage = AiMessage & { sendStatus?: "sending" | "failed" };

const suggestions = [
  "How can I reduce my spending this month?",
  "How are my savings goals progressing?",
  "What bills are coming up soon?",
];

export function AiRobotIcon({ className = "size-5" }: { className?: string }) {
  return (
    <svg aria-hidden="true" viewBox="0 0 64 64" fill="none" className={className}>
      <path d="M32 7v8" stroke="#fff7ed" strokeWidth="4" strokeLinecap="round" />
      <circle cx="32" cy="7" r="4" fill="#fed7aa" stroke="#fff7ed" strokeWidth="2" />
      <rect x="5" y="27" width="10" height="17" rx="5" fill="#fed7aa" stroke="#fff7ed" strokeWidth="2" />
      <rect x="49" y="27" width="10" height="17" rx="5" fill="#fed7aa" stroke="#fff7ed" strokeWidth="2" />
      <rect x="12" y="15" width="40" height="39" rx="14" fill="#fff7ed" stroke="#fff" strokeWidth="3" />
      <path d="M22 53v4m20-4v4" stroke="#fff7ed" strokeWidth="4" strokeLinecap="round" />
      <path d="M22 58h20" stroke="#fff" strokeWidth="3" strokeLinecap="round" />
      <rect x="18" y="22" width="28" height="24" rx="9" fill="#263449" />
      <circle cx="26" cy="32" r="3.5" fill="#fb923c" />
      <circle cx="38" cy="32" r="3.5" fill="#fb923c" />
      <circle cx="27" cy="31" r="1" fill="#fff7ed" />
      <circle cx="39" cy="31" r="1" fill="#fff7ed" />
      <path d="M26 39c1.7 2 3.7 3 6 3s4.3-1 6-3" stroke="#fff7ed" strokeWidth="2.5" strokeLinecap="round" />
      <circle cx="17" cy="49" r="1.5" fill="#fdba74" />
      <circle cx="47" cy="49" r="1.5" fill="#fdba74" />
    </svg>
  );
}

export function AiWorkspace({ onOpenInsights }: { onOpenInsights: () => void }) {
  const [conversations, setConversations] = useCachedState<AiConversation[]>("ai:conversations", []);
  const { pageItems, page, setPage } = usePagination(conversations, "ai:conversations");
  const [conversationId, setConversationId] = useCachedState<number | null>("ai:conversation", null);
  const [messages, setMessages] = useCachedState<ChatMessage[]>("ai:messages", [], (kept) =>
    // One that was on its way when the page was left comes back from the server.
    kept.filter((message) => message.sendStatus !== "sending"),
  );
  const [draft, setDraft] = useCachedState("ai:draft", "");
  const [loading, setLoading] = useState(() => !isPageCached("ai:conversations"));
  /** The chat that was open before, to bring up to date once. */
  const [reopenedId] = useState(conversationId);
  /** Goes up when the user changes the chat, so an older answer cannot undo it. */
  const changesRef = useRef(0);
  const [sending, setSending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const messageEndRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    let active = true;
    const changes = changesRef.current;
    if (reopenedId !== null) {
      aiApi.conversation(reopenedId)
        .then((loaded) => {
          if (!active || changes !== changesRef.current) return;
          setMessages((current) => [
            ...(loaded.messages ?? []),
            ...current.filter((message) => message.sendStatus === "failed"),
          ]);
        })
        // The messages kept from before stay on screen.
        .catch(() => undefined);
    }
    aiApi.conversations()
      .then((savedConversations) => {
        if (!active) return;
        setConversations(savedConversations);
      })
      .catch((caught: unknown) => {
        if (active) setError(caught instanceof ApiError ? caught.message : "Unable to load your AI workspace.");
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => { active = false; };
  }, [reopenedId, setConversations, setMessages]);

  useEffect(() => {
    messageEndRef.current?.scrollIntoView({ behavior: "smooth", block: "end" });
  }, [messages, sending]);

  async function openConversation(conversation: AiConversation) {
    changesRef.current += 1;
    setError(null);
    setConversationId(conversation.id);
    try {
      const loaded = await aiApi.conversation(conversation.id);
      setMessages(loaded.messages ?? []);
    } catch (caught) {
      setError(caught instanceof ApiError ? caught.message : "Unable to open this conversation.");
    }
  }

  function newConversation() {
    changesRef.current += 1;
    setConversationId(null);
    setMessages([]);
    setDraft("");
    setError(null);
  }

  async function sendMessage(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const content = draft.trim();
    if (!content || sending) return;
    changesRef.current += 1;

    setSending(true);
    setError(null);
    setDraft("");
    const optimisticMessage: ChatMessage = {
      id: -Date.now(),
      conversation_id: conversationId ?? 0,
      role: "user",
      content,
      created_at: new Date().toISOString(),
      sendStatus: "sending",
    };
    setMessages((current) => [...current, optimisticMessage]);
    try {
      const result = await aiApi.sendMessage(content, conversationId ?? undefined);
      setConversationId(result.conversation.id);
      setPage(1);
      setMessages((current) => [
        ...current.filter((message) => message.id !== optimisticMessage.id),
        result.user_message,
        result.assistant_message,
      ]);
      setConversations((current) => [
        result.conversation,
        ...current.filter((conversation) => conversation.id !== result.conversation.id),
      ]);
    } catch (caught) {
      setMessages((current) => current.map((message) =>
        message.id === optimisticMessage.id ? { ...message, sendStatus: "failed" } : message,
      ));
      setError(caught instanceof ApiError ? caught.message : "Unable to send your message.");
    } finally {
      setSending(false);
    }
  }

  async function retryMessage(message: ChatMessage) {
    changesRef.current += 1;
    setSending(true);
    setError(null);
    setMessages((current) => current.map((item) =>
      item.id === message.id ? { ...item, sendStatus: "sending" } : item,
    ));
    try {
      const result = await aiApi.sendMessage(message.content, conversationId ?? undefined);
      setConversationId(result.conversation.id);
      setPage(1);
      setMessages((current) => [
        ...current.filter((item) => item.id !== message.id),
        result.user_message,
        result.assistant_message,
      ]);
      setConversations((current) => [
        result.conversation,
        ...current.filter((conversation) => conversation.id !== result.conversation.id),
      ]);
    } catch (caught) {
      setMessages((current) => current.map((item) =>
        item.id === message.id ? { ...item, sendStatus: "failed" } : item,
      ));
      setError(caught instanceof ApiError ? caught.message : "Unable to resend your message.");
    } finally {
      setSending(false);
    }
  }

  return (
    <section className="mx-auto max-w-[1400px] space-y-5">
      <header className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <p className="text-xs font-bold uppercase tracking-[0.16em] text-orange-700">Sansom intelligence</p>
          <h1 className="mt-1 text-2xl font-semibold tracking-tight text-slate-950">AI finance assistant</h1>
          <p className="mt-1 text-sm text-slate-500">Ask questions about your records or generate personal finance insights.</p>
          <p className="mt-1 text-xs text-slate-400">Your recent finance records are processed by your configured OpenRouter model to answer.</p>
        </div>
        <button type="button" onClick={onOpenInsights} className="rounded-xl border border-orange-200 bg-orange-50 px-4 py-2.5 text-sm font-semibold text-orange-800 transition hover:bg-orange-100">View financial insights</button>
      </header>

      {error && <p role="alert" className="rounded-xl border border-red-100 bg-red-50 p-4 text-sm text-red-700">{error}</p>}

        <div className="grid min-h-[620px] grid-cols-[minmax(0,1fr)] overflow-hidden rounded-2xl border border-slate-200 bg-surface shadow-sm lg:grid-cols-[280px_minmax(0,1fr)]">
          <aside className="border-b border-slate-200 bg-slate-50/80 p-4 lg:border-b-0 lg:border-r">
            <button type="button" onClick={newConversation} className="w-full rounded-xl bg-orange-500 px-4 py-3 text-sm font-semibold text-white shadow-sm transition hover:bg-orange-600">+ New conversation</button>
            <h2 className="mb-2 mt-6 px-1 text-xs font-bold uppercase tracking-wide text-slate-400">Recent conversations</h2>
            <div key={page} className="max-h-48 space-y-1 overflow-y-auto lg:max-h-none">
              {loading ? <p className="px-2 py-3 text-sm text-slate-400">Loading...</p> : conversations.length ? pageItems.map((conversation) => (
                <button key={conversation.id} type="button" onClick={() => void openConversation(conversation)} className={`w-full rounded-lg px-3 py-2.5 text-left transition ${conversationId === conversation.id ? "bg-surface text-slate-950 shadow-sm ring-1 ring-slate-200" : "text-slate-600 hover:bg-surface hover:text-slate-900"}`}>
                  <span className="block truncate text-sm font-medium">{conversation.title || "Finance conversation"}</span>
                  <span className="mt-1 block truncate text-xs text-slate-400">{conversation.latest_message?.content || "Start chatting"}</span>
                </button>
              )) : <p className="px-2 py-3 text-sm text-slate-400">Your conversations will appear here.</p>}
            </div>
            <Pagination page={page} total={conversations.length} label="conversations" onChange={setPage} className="mt-3 !px-1 !pb-0" />
          </aside>

          <div className="flex min-h-[580px] min-w-0 flex-col">
            <div className="flex-1 space-y-5 overflow-y-auto p-4 sm:p-6">
              {messages.length === 0 ? (
                <div className="mx-auto flex min-h-[420px] max-w-2xl flex-col justify-center">
                  <div className="mb-4 flex size-12 items-center justify-center rounded-2xl bg-orange-100 text-orange-700">
                    <AiRobotIcon className="size-8" />
                  </div>
                  <h2 className="text-xl font-semibold text-slate-950">Your finances, made clearer</h2>
                  <p className="mt-2 text-sm leading-6 text-slate-500">Ask Sansom AI about spending, goals, budgets, and upcoming bills. It uses your finance records to answer.</p>
                  <div className="mt-6 grid gap-2 sm:grid-cols-3">
                    {suggestions.map((suggestion) => <button key={suggestion} type="button" onClick={() => setDraft(suggestion)} className="rounded-xl border border-slate-200 bg-surface p-3 text-left text-xs leading-5 text-slate-600 transition hover:border-orange-200 hover:bg-orange-50/50">{suggestion}</button>)}
                  </div>
                </div>
              ) : messages.map((message) => (
                <div key={message.id} className={`flex items-end gap-2 ${message.role === "user" ? "justify-end" : "justify-start"}`}>
                  {message.role !== "user" && <span className="flex size-8 shrink-0 items-center justify-center rounded-xl bg-orange-100 text-orange-700"><AiRobotIcon /></span>}
                  <article className={`min-w-0 max-w-[90%] rounded-2xl px-4 py-3 sm:max-w-[78%] ${message.role === "user" ? "rounded-br-md bg-orange-500 text-white" : "rounded-bl-md border border-slate-200 bg-slate-50 text-slate-800"}`}>
                    <p className="mb-1 text-[10px] font-bold uppercase tracking-wide opacity-65">{message.role === "user" ? "You" : "Sansom AI"}</p>
                    <p className="whitespace-pre-wrap text-sm leading-6 [overflow-wrap:anywhere]">{message.content}</p>
                    {message.sendStatus === "sending" && <p className="mt-2 text-[10px] text-white/75" role="status">Sending...</p>}
                    {message.sendStatus === "failed" && <button type="button" onClick={() => void retryMessage(message)} disabled={sending} className="mt-2 text-[11px] font-semibold text-white/90 underline underline-offset-2 hover:text-white disabled:opacity-50">Not sent · Retry</button>}
                  </article>
                </div>
              ))}
              {sending && <div className="text-sm text-slate-400" role="status">Sansom AI is thinking…</div>}
              <div ref={messageEndRef} />
            </div>
            <form onSubmit={(event) => void sendMessage(event)} className="border-t border-slate-100 p-4 sm:p-5">
              <label htmlFor="ai-chat-input" className="sr-only">Ask Sansom AI</label>
              <div className="flex items-end gap-2 rounded-2xl border border-slate-200 bg-surface p-2 shadow-sm focus-within:border-orange-300 focus-within:ring-2 focus-within:ring-orange-100">
                <textarea id="ai-chat-input" value={draft} onChange={(event) => setDraft(event.target.value)} onKeyDown={(event) => { if (event.key === "Enter" && !event.shiftKey) { event.preventDefault(); event.currentTarget.form?.requestSubmit(); } }} maxLength={6000} rows={2} placeholder="Ask about your finances..." className="max-h-36 min-h-12 flex-1 resize-y border-0 bg-transparent px-2 py-2 text-sm text-slate-800 outline-none placeholder:text-slate-400" />
                <button type="submit" disabled={sending || !draft.trim()} className="mb-0.5 rounded-xl bg-orange-500 px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-orange-600 disabled:cursor-not-allowed disabled:opacity-50">Send</button>
              </div>
              <p className="mt-2 text-center text-[11px] text-slate-400">AI responses can be inaccurate. Verify important financial decisions.</p>
            </form>
          </div>
        </div>
    </section>
  );
}
