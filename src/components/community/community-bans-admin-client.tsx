"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { useIntlLocale } from "@/lib/hooks/use-date-locale";
import Image from "next/image";
import { Ban, Plus, Loader2, X, RotateCcw, Globe, Users } from "lucide-react";
import { cn } from "@/lib/utils";

interface UserMini {
  id: string;
  name: string | null;
  email: string;
  username: string | null;
  image?: string | null;
}

interface GlobalBan {
  id: string;
  user: UserMini;
  reason: string | null;
  bannedAt: string;
  expiresAt: string | null;
  bannedBy: { name: string | null } | null;
}

interface CommunityBan {
  id: string;
  user: UserMini;
  community: { id: string; slug: string; name: string; iconEmoji: string | null };
  reason: string | null;
  bannedAt: string;
  expiresAt: string | null;
  bannedBy: { name: string | null } | null;
}

interface Props {
  globalBans: GlobalBan[];
  communityBans: CommunityBan[];
}

export function CommunityBansAdminClient({ globalBans, communityBans }: Props) {
  const router = useRouter();
  const [tab, setTab] = useState<"global" | "community">("global");
  const [creating, setCreating] = useState(false);
  const [actioning, setActioning] = useState<string | null>(null);

  async function handleUnbanGlobal(userId: string) {
    if (!confirm("Remover ban global deste usuário?")) return;
    setActioning(userId);
    try {
      const res = await fetch(`/api/admin/users/${userId}/community-ban`, {
        method: "DELETE",
      });
      if (res.ok) router.refresh();
      else alert("Erro");
    } finally {
      setActioning(null);
    }
  }

  async function handleUnbanCommunity(communityId: string, userId: string) {
    if (!confirm("Remover ban desta comunidade?")) return;
    setActioning(`${communityId}-${userId}`);
    try {
      const res = await fetch(
        `/api/admin/communities/${communityId}/bans?userId=${userId}`,
        { method: "DELETE" },
      );
      if (res.ok) router.refresh();
      else alert("Erro");
    } finally {
      setActioning(null);
    }
  }

  return (
    <div>
      <div className="flex items-center justify-between mb-6">
        <div className="flex gap-1 border-b border-slate-700/60">
          <TabButton active={tab === "global"} onClick={() => setTab("global")}>
            <Globe className="w-4 h-4" />
            Global ({globalBans.length})
          </TabButton>
          <TabButton active={tab === "community"} onClick={() => setTab("community")}>
            <Users className="w-4 h-4" />
            Por comunidade ({communityBans.length})
          </TabButton>
        </div>
        {tab === "global" && (
          <button
            type="button"
            onClick={() => setCreating(true)}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-rose-500/15 hover:bg-rose-500/25 border border-rose-500/40 text-rose-300 font-semibold text-sm"
          >
            <Plus className="w-3.5 h-3.5" />
            Banir global
          </button>
        )}
      </div>

      {tab === "global" && (
        <div className="space-y-3">
          {globalBans.length === 0 ? (
            <EmptyState text="Nenhum ban global ativo." />
          ) : (
            globalBans.map((b) => (
              <BanRow
                key={b.id}
                user={b.user}
                reason={b.reason}
                bannedAt={b.bannedAt}
                expiresAt={b.expiresAt}
                bannedBy={b.bannedBy}
                badge="GLOBAL"
                badgeColor="bg-rose-500/20 text-rose-300 border-rose-500/40"
                onRemove={() => handleUnbanGlobal(b.user.id)}
                removing={actioning === b.user.id}
              />
            ))
          )}
        </div>
      )}

      {tab === "community" && (
        <div className="space-y-3">
          {communityBans.length === 0 ? (
            <EmptyState text="Nenhum ban por comunidade." />
          ) : (
            communityBans.map((b) => (
              <BanRow
                key={b.id}
                user={b.user}
                reason={b.reason}
                bannedAt={b.bannedAt}
                expiresAt={b.expiresAt}
                bannedBy={b.bannedBy}
                badge={`${b.community.iconEmoji ?? "🌐"} ${b.community.name}`}
                badgeColor="bg-amber-500/20 text-amber-300 border-amber-500/40"
                onRemove={() => handleUnbanCommunity(b.community.id, b.user.id)}
                removing={actioning === `${b.community.id}-${b.user.id}`}
              />
            ))
          )}
        </div>
      )}

      {creating && (
        <CreateGlobalBanModal
          onClose={() => setCreating(false)}
          onCreated={() => {
            setCreating(false);
            router.refresh();
          }}
        />
      )}
    </div>
  );
}

function TabButton({
  active,
  onClick,
  children,
}: {
  active: boolean;
  onClick: () => void;
  children: React.ReactNode;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={cn(
        "inline-flex items-center gap-2 px-4 py-2.5 text-sm font-semibold border-b-2 transition-colors",
        active
          ? "text-primary-400 border-primary-500"
          : "text-zinc-500 border-transparent hover:text-zinc-300",
      )}
    >
      {children}
    </button>
  );
}

function BanRow({
  user,
  reason,
  bannedAt,
  expiresAt,
  bannedBy,
  badge,
  badgeColor,
  onRemove,
  removing,
}: {
  user: UserMini;
  reason: string | null;
  bannedAt: string;
  expiresAt: string | null;
  bannedBy: { name: string | null } | null;
  badge: string;
  badgeColor: string;
  onRemove: () => void;
  removing: boolean;
}) {
  const intlLocale = useIntlLocale();
  return (
    <div className="rounded-2xl bg-surface-card border border-slate-700/60 p-4 flex items-start gap-3">
      <div className="w-10 h-10 shrink-0 rounded-full overflow-hidden bg-surface-elevated flex items-center justify-center border border-slate-700/60">
        {user.image ? (
          <Image
            src={user.image}
            alt=""
            width={40}
            height={40}
            className="object-cover w-full h-full"
            unoptimized
          />
        ) : (
          <span className="text-sm font-bold text-zinc-400">
            {(user.name ?? user.username ?? user.email)[0]?.toUpperCase()}
          </span>
        )}
      </div>
      <div className="flex-1 min-w-0">
        <div className="flex items-center gap-2 flex-wrap mb-1">
          <span className="font-semibold text-zinc-200 truncate">
            {user.name ?? user.username ?? "Anônimo"}
          </span>
          <span className={cn("px-1.5 py-0.5 rounded text-[10px] font-bold border", badgeColor)}>
            {badge}
          </span>
        </div>
        <p className="text-xs text-zinc-500 truncate">{user.email}</p>
        {reason && (
          <p className="text-xs text-rose-400/80 italic mt-1">Motivo: {reason}</p>
        )}
        <p className="text-[11px] text-zinc-600 mt-1.5">
          Banido em {new Date(bannedAt).toLocaleString(intlLocale)} por{" "}
          {bannedBy?.name ?? "admin"}
          {expiresAt && (
            <> · Expira em {new Date(expiresAt).toLocaleDateString(intlLocale)}</>
          )}
        </p>
      </div>
      <button
        type="button"
        onClick={onRemove}
        disabled={removing}
        title="Remover ban"
        className="p-2 rounded-lg bg-emerald-500/15 hover:bg-emerald-500/25 text-emerald-300 disabled:opacity-50"
      >
        {removing ? (
          <Loader2 className="w-4 h-4 animate-spin" />
        ) : (
          <RotateCcw className="w-4 h-4" />
        )}
      </button>
    </div>
  );
}

function EmptyState({ text }: { text: string }) {
  return (
    <div className="rounded-2xl bg-surface-card border border-slate-700/60 p-8 text-center">
      <Ban className="w-10 h-10 mx-auto mb-2 text-zinc-700" />
      <p className="text-sm text-zinc-500">{text}</p>
    </div>
  );
}

function CreateGlobalBanModal({
  onClose,
  onCreated,
}: {
  onClose: () => void;
  onCreated: () => void;
}) {
  const [identifier, setIdentifier] = useState("");
  const [reason, setReason] = useState("");
  const [submitting, setSubmitting] = useState(false);

  async function submit() {
    if (!identifier.trim() || submitting) return;
    setSubmitting(true);
    try {
      const lookup = await fetch(
        `/api/admin/users/lookup?q=${encodeURIComponent(identifier.trim())}`,
      );
      if (!lookup.ok) {
        alert("Usuário não encontrado");
        return;
      }
      const { userId } = await lookup.json();
      const res = await fetch(`/api/admin/users/${userId}/community-ban`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ reason: reason.trim() || null }),
      });
      if (!res.ok) {
        const e = await res.json();
        alert(e.error ?? "Erro");
        return;
      }
      onCreated();
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-sm p-4"
      onClick={onClose}
    >
      <div
        className="w-full max-w-md rounded-2xl bg-surface-card border border-rose-500/40 p-6"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-3 mb-4">
          <h3 className="text-lg font-bold text-zinc-100">Banir global</h3>
          <button
            type="button"
            onClick={onClose}
            disabled={submitting}
            aria-label="Fechar"
            className="text-zinc-500 hover:text-zinc-300"
          >
            <X className="w-5 h-5" />
          </button>
        </div>
        <div className="space-y-3">
          <div>
            <label className="block text-xs font-semibold text-zinc-300 mb-1">
              Username ou email
            </label>
            <input
              type="text"
              value={identifier}
              onChange={(e) => setIdentifier(e.target.value)}
              autoFocus
              className="w-full px-3 py-2 rounded-lg bg-surface-elevated border border-slate-700/60 text-sm text-zinc-100"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-zinc-300 mb-1">
              Motivo (opcional)
            </label>
            <textarea
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              maxLength={500}
              rows={3}
              className="w-full px-3 py-2 rounded-lg bg-surface-elevated border border-slate-700/60 text-sm text-zinc-100 resize-none"
            />
          </div>
          <div className="flex gap-2">
            <button
              type="button"
              onClick={onClose}
              disabled={submitting}
              className="flex-1 px-4 py-2.5 rounded-xl bg-surface-elevated border border-slate-700/60 text-sm font-semibold text-zinc-300"
            >
              Cancelar
            </button>
            <button
              type="button"
              onClick={submit}
              disabled={submitting || !identifier.trim()}
              className="flex-1 inline-flex items-center justify-center gap-1.5 px-4 py-2.5 rounded-xl bg-rose-500 hover:bg-rose-400 text-white text-sm font-semibold disabled:opacity-50"
            >
              {submitting && <Loader2 className="w-4 h-4 animate-spin" />}
              Banir
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
