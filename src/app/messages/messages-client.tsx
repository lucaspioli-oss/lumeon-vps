"use client";

import { useState, useEffect, useCallback, useRef } from "react";
import { useTranslations } from "next-intl";
import { useSearchParams, useRouter } from "next/navigation";
import { ArrowLeft, MessageCircle, PenSquare } from "lucide-react";
import { ConversationList } from "@/components/messages/conversation-list";
import { ChatView } from "@/components/messages/chat-view";
import { NewChatModal } from "@/components/messages/new-chat-modal";
import { getOnlineStatus, getOnlineLabel } from "@/lib/online-status";

export interface ConversationPreview {
  id: string;
  friend: {
    id: string;
    name: string | null;
    username: string | null;
    image: string | null;
    level: number;
    lastSeenAt: string | null;
  };
  lastMessage: {
    id: string;
    content: string | null;
    type: string;
    senderId: string;
    createdAt: string;
  } | null;
  unreadCount: number;
  updatedAt: string;
}

export function MessagesClient({ userId }: { userId: string }) {
  const t = useTranslations("messages");
  const searchParams = useSearchParams();
  const router = useRouter();
  const [conversations, setConversations] = useState<ConversationPreview[]>([]);
  const [activeConversation, setActiveConversation] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [showNewChat, setShowNewChat] = useState(false);
  const pollRef = useRef<NodeJS.Timeout | null>(null);

  const loadConversations = useCallback(async () => {
    try {
      const res = await fetch("/api/messages/conversations");
      if (res.ok) {
        const data = await res.json();
        setConversations(data.conversations);
      }
    } catch {
      // silently fail on poll
    }
  }, []);

  // Initial load + handle ?c= param
  useEffect(() => {
    const init = async () => {
      await loadConversations();
      setLoading(false);

      const convId = searchParams.get("c");
      if (convId) {
        setActiveConversation(convId);
      }
    };
    init();
  }, [searchParams, loadConversations]);

  // Poll conversations list every 10s
  useEffect(() => {
    pollRef.current = setInterval(loadConversations, 10000);
    return () => {
      if (pollRef.current) clearInterval(pollRef.current);
    };
  }, [loadConversations]);

  const activeFriend = conversations.find((c) => c.id === activeConversation)?.friend;

  return (
    <div className="min-h-screen bg-surface-base">
      {/* Mobile layout */}
      <div className="lg:hidden">
        {!activeConversation ? (
          <div className="flex flex-col h-[100dvh]">
            <div className="flex items-center justify-between px-4 py-4 border-b border-zinc-200 dark:border-zinc-800">
              <div className="flex items-center gap-3">
                <MessageCircle className="w-5 h-5 text-primary-400" />
                <h1 className="text-lg font-bold text-zinc-800 dark:text-zinc-100">{t("title")}</h1>
              </div>
              <button
                onClick={() => setShowNewChat(true)}
                className="p-2 rounded-lg hover:bg-zinc-100 dark:hover:bg-zinc-800 transition-colors"
                title={t("newConversation")}
              >
                <PenSquare className="w-5 h-5 text-primary-400" />
              </button>
            </div>
            <div className="flex-1 overflow-y-auto">
              <ConversationList
                conversations={conversations}
                activeId={null}
                onSelect={setActiveConversation}
                loading={loading}
              />
            </div>
          </div>
        ) : (
          <div className="flex flex-col h-[100dvh]">
            <div className="flex items-center gap-3 px-4 py-3 border-b border-zinc-200 dark:border-zinc-800 bg-white dark:bg-surface-card">
              <button
                onClick={() => setActiveConversation(null)}
                className="p-2.5 rounded-lg hover:bg-zinc-100 dark:hover:bg-zinc-800 transition-colors"
              >
                <ArrowLeft className="w-5 h-5 text-zinc-400" />
              </button>
              {activeFriend && (() => {
                const status = getOnlineStatus(activeFriend.lastSeenAt);
                const label = getOnlineLabel(activeFriend.lastSeenAt);
                return (
                  <div className="flex items-center gap-2.5 min-w-0">
                    <div className="relative flex-shrink-0">
                      <div className="w-8 h-8 rounded-full bg-zinc-200 dark:bg-zinc-700 flex items-center justify-center overflow-hidden">
                        {activeFriend.image ? (
                          <img src={activeFriend.image} alt="" className="w-full h-full object-cover" />
                        ) : (
                          <span className="text-xs font-bold text-zinc-500">
                            {(activeFriend.name || "?").charAt(0).toUpperCase()}
                          </span>
                        )}
                      </div>
                      {status === "online" && (
                        <span className="absolute -bottom-0.5 -right-0.5 w-3 h-3 rounded-full bg-green-500 border-2 border-white dark:border-surface-card" />
                      )}
                    </div>
                    <div className="min-w-0">
                      <p className="text-sm font-semibold text-zinc-800 dark:text-zinc-100 truncate">
                        {activeFriend.name || t("userFallback")}
                      </p>
                      <p className={`text-xs truncate ${status === "online" ? "text-green-500" : "text-zinc-500"}`}>
                        {label}
                      </p>
                    </div>
                  </div>
                );
              })()}
            </div>
            <div className="flex-1 overflow-hidden">
              <ChatView
                conversationId={activeConversation}
                onConversationUpdate={loadConversations}
                userId={userId}
              />
            </div>
          </div>
        )}
      </div>

      {/* Desktop layout */}
      <div className="hidden lg:flex h-screen">
        <div className="w-80 flex-shrink-0 border-r border-zinc-200 dark:border-zinc-800 flex flex-col bg-white dark:bg-surface-card">
          <div className="flex items-center justify-between px-5 py-4 border-b border-zinc-200 dark:border-zinc-800">
            <div className="flex items-center gap-3">
              <MessageCircle className="w-5 h-5 text-primary-400" />
              <h1 className="text-lg font-bold text-zinc-800 dark:text-zinc-100">{t("title")}</h1>
            </div>
            <button
              onClick={() => setShowNewChat(true)}
              className="p-2 rounded-lg hover:bg-zinc-100 dark:hover:bg-zinc-800 transition-colors"
              title={t("newConversation")}
            >
              <PenSquare className="w-5 h-5 text-primary-400" />
            </button>
          </div>
          <div className="flex-1 overflow-y-auto">
            <ConversationList
              conversations={conversations}
              activeId={activeConversation}
              onSelect={setActiveConversation}
              loading={loading}
            />
          </div>
        </div>

        <div className="flex-1 flex flex-col">
          {activeConversation ? (
            <>
              {activeFriend && (() => {
                const status = getOnlineStatus(activeFriend.lastSeenAt);
                const label = getOnlineLabel(activeFriend.lastSeenAt);
                return (
                  <div className="flex items-center gap-3 px-5 py-3 border-b border-zinc-200 dark:border-zinc-800 bg-white dark:bg-surface-card">
                    <div className="relative flex-shrink-0">
                      <div className="w-9 h-9 rounded-full bg-zinc-200 dark:bg-zinc-700 flex items-center justify-center overflow-hidden">
                        {activeFriend.image ? (
                          <img src={activeFriend.image} alt="" className="w-full h-full object-cover" />
                        ) : (
                          <span className="text-sm font-bold text-zinc-500">
                            {(activeFriend.name || "?").charAt(0).toUpperCase()}
                          </span>
                        )}
                      </div>
                      {status === "online" && (
                        <span className="absolute -bottom-0.5 -right-0.5 w-3 h-3 rounded-full bg-green-500 border-2 border-white dark:border-surface-card" />
                      )}
                    </div>
                    <div className="min-w-0">
                      <p className="text-sm font-semibold text-zinc-800 dark:text-zinc-100 truncate">
                        {activeFriend.name || t("userFallback")}
                      </p>
                      <p className={`text-xs truncate ${status === "online" ? "text-green-500" : "text-zinc-500"}`}>
                        {label}
                      </p>
                    </div>
                  </div>
                );
              })()}
              <div className="flex-1 overflow-hidden">
                <ChatView
                  conversationId={activeConversation}
                  onConversationUpdate={loadConversations}
                  userId={userId}
                />
              </div>
            </>
          ) : (
            <div className="flex-1 flex flex-col items-center justify-center text-center px-6">
              <div className="w-16 h-16 rounded-2xl bg-primary-500/10 border border-primary-500/20 flex items-center justify-center mb-4">
                <MessageCircle className="w-8 h-8 text-primary-400" />
              </div>
              <h2 className="text-lg font-bold text-zinc-800 dark:text-zinc-100 mb-1">
                {t("emptyStateTitle")}
              </h2>
              <p className="text-sm text-zinc-500">
                {t("emptyStateBody")}
              </p>
            </div>
          )}
        </div>
      </div>
      {showNewChat && (
        <NewChatModal
          onClose={() => setShowNewChat(false)}
          onSelectConversation={(convId) => {
            setActiveConversation(convId);
            setShowNewChat(false);
            loadConversations();
          }}
        />
      )}
    </div>
  );
}
