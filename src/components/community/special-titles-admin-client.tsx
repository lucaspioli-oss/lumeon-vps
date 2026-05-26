"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Plus, Trash2, UserPlus, Loader2, X, Crown, Sparkles } from "lucide-react";
import { cn } from "@/lib/utils";

const ANIMATIONS = ["NONE", "PULSE", "SHIMMER", "HOLOGRAPHIC", "FIRE", "ICE", "ELECTRIC"] as const;
const RARITIES = ["SPECIAL", "RARE", "EPIC", "LEGENDARY"] as const;
const RARITY_COLORS: Record<string, string> = {
  SPECIAL: "text-zinc-300",
  RARE: "text-cyan-300",
  EPIC: "text-violet-300",
  LEGENDARY: "text-amber-300",
};

interface Community {
  id: string;
  slug: string;
  name: string;
  iconEmoji: string | null;
}

interface Title {
  id: string;
  name: string;
  description: string | null;
  iconEmoji: string | null;
  color: string;
  glowColor: string;
  animationType: string;
  rarity: string;
  community: Community | null;
  usageCount: number;
  createdAt: string;
}

interface Props {
  titles: Title[];
  communities: Community[];
}

export function SpecialTitlesAdminClient({ titles, communities }: Props) {
  const router = useRouter();
  const [creating, setCreating] = useState(false);
  const [assigning, setAssigning] = useState<Title | null>(null);
  const [deleting, setDeleting] = useState<string | null>(null);

  async function handleDelete(id: string) {
    if (!confirm("Apagar este título? Será revogado de todos usuários.")) return;
    setDeleting(id);
    try {
      const res = await fetch(`/api/admin/special-titles/${id}`, {
        method: "DELETE",
      });
      if (res.ok) router.refresh();
      else alert("Erro ao apagar");
    } finally {
      setDeleting(null);
    }
  }

  return (
    <div>
      <div className="flex justify-end mb-4">
        <button
          type="button"
          onClick={() => setCreating(true)}
          className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-primary-500 hover:bg-primary-400 text-white font-semibold text-sm shadow-lg shadow-primary-500/40"
        >
          <Plus className="w-4 h-4" />
          Novo título
        </button>
      </div>

      {titles.length === 0 ? (
        <div className="rounded-2xl bg-surface-card border border-slate-700/60 p-12 text-center">
          <Crown className="w-12 h-12 mx-auto mb-3 text-zinc-700" />
          <p className="text-zinc-300 font-semibold mb-1">Nenhum título criado</p>
          <p className="text-sm text-zinc-500">
            Crie títulos exclusivos pra premiar usuários-chave.
          </p>
        </div>
      ) : (
        <ul className="grid grid-cols-1 md:grid-cols-2 gap-3">
          {titles.map((t) => (
            <li
              key={t.id}
              className="rounded-2xl bg-surface-card border border-slate-700/60 p-4 flex items-start gap-3"
            >
              <div className="text-3xl shrink-0">{t.iconEmoji ?? "👑"}</div>
              <div className="flex-1 min-w-0">
                <div className="flex items-center gap-2 mb-1 flex-wrap">
                  <span
                    className="text-base font-bold truncate"
                    style={{ color: t.color }}
                  >
                    {t.name}
                  </span>
                  <span
                    className={cn(
                      "px-1.5 py-0.5 rounded text-[9px] font-bold uppercase tracking-wider border",
                      RARITY_COLORS[t.rarity],
                    )}
                    style={{ borderColor: `${t.color}66` }}
                  >
                    {t.rarity}
                  </span>
                  {t.animationType !== "NONE" && (
                    <Sparkles className="w-3 h-3 text-amber-400" />
                  )}
                </div>
                {t.description && (
                  <p className="text-xs text-zinc-400 line-clamp-2 mb-2">
                    {t.description}
                  </p>
                )}
                <div className="flex items-center gap-3 text-xs text-zinc-500">
                  <span>
                    {t.community ? (
                      <>
                        {t.community.iconEmoji ?? "🌐"} {t.community.name}
                      </>
                    ) : (
                      "🌍 Global"
                    )}
                  </span>
                  <span>·</span>
                  <span>{t.usageCount} usuário{t.usageCount === 1 ? "" : "s"}</span>
                </div>
              </div>
              <div className="flex flex-col gap-1.5 shrink-0">
                <button
                  type="button"
                  onClick={() => setAssigning(t)}
                  className="p-1.5 rounded-lg bg-emerald-500/15 hover:bg-emerald-500/25 text-emerald-300 transition-colors"
                  title="Atribuir a usuário"
                >
                  <UserPlus className="w-4 h-4" />
                </button>
                <button
                  type="button"
                  onClick={() => handleDelete(t.id)}
                  disabled={deleting === t.id}
                  className="p-1.5 rounded-lg bg-rose-500/15 hover:bg-rose-500/25 text-rose-300 transition-colors disabled:opacity-50"
                  title="Apagar"
                >
                  {deleting === t.id ? (
                    <Loader2 className="w-4 h-4 animate-spin" />
                  ) : (
                    <Trash2 className="w-4 h-4" />
                  )}
                </button>
              </div>
            </li>
          ))}
        </ul>
      )}

      {creating && (
        <CreateTitleModal
          communities={communities}
          onClose={() => setCreating(false)}
          onCreated={() => {
            setCreating(false);
            router.refresh();
          }}
        />
      )}

      {assigning && (
        <AssignTitleModal
          title={assigning}
          onClose={() => setAssigning(null)}
        />
      )}
    </div>
  );
}

function CreateTitleModal({
  communities,
  onClose,
  onCreated,
}: {
  communities: Community[];
  onClose: () => void;
  onCreated: () => void;
}) {
  const [name, setName] = useState("");
  const [description, setDescription] = useState("");
  const [iconEmoji, setIconEmoji] = useState("");
  const [communityId, setCommunityId] = useState<string>("global");
  const [color, setColor] = useState("#FFD700");
  const [animationType, setAnimationType] = useState<string>("NONE");
  const [rarity, setRarity] = useState<string>("SPECIAL");
  const [submitting, setSubmitting] = useState(false);

  async function submit() {
    if (!name.trim()) return;
    setSubmitting(true);
    try {
      const res = await fetch("/api/admin/special-titles", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: name.trim(),
          description: description.trim() || null,
          iconEmoji: iconEmoji.trim() || null,
          communityId,
          color,
          glowColor: color,
          animationType,
          rarity,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        alert(data.error ?? "Erro");
        return;
      }
      onCreated();
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <Modal onClose={onClose} title="Novo título especial">
      <div className="space-y-4">
        <div className="grid grid-cols-[1fr_80px] gap-2">
          <Field label="Nome">
            <input
              type="text"
              value={name}
              onChange={(e) => setName(e.target.value)}
              maxLength={60}
              placeholder="Fundador, Embaixador, Veterano S1..."
              className={inputClass}
            />
          </Field>
          <Field label="Emoji">
            <input
              type="text"
              value={iconEmoji}
              onChange={(e) => setIconEmoji(e.target.value)}
              maxLength={4}
              placeholder="👑"
              className={`${inputClass} text-center text-xl`}
            />
          </Field>
        </div>
        <Field label="Descrição (opcional)">
          <textarea
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            maxLength={500}
            rows={2}
            className={`${inputClass} resize-none`}
          />
        </Field>
        <Field label="Comunidade">
          <select
            value={communityId}
            onChange={(e) => setCommunityId(e.target.value)}
            className={inputClass}
          >
            <option value="global">🌍 Global (qualquer comunidade)</option>
            {communities.map((c) => (
              <option key={c.id} value={c.id}>
                {c.iconEmoji ?? "🌐"} {c.name}
              </option>
            ))}
          </select>
        </Field>
        <div className="grid grid-cols-2 gap-2">
          <Field label="Raridade">
            <select
              value={rarity}
              onChange={(e) => setRarity(e.target.value)}
              className={inputClass}
            >
              {RARITIES.map((r) => (
                <option key={r} value={r}>{r}</option>
              ))}
            </select>
          </Field>
          <Field label="Animação">
            <select
              value={animationType}
              onChange={(e) => setAnimationType(e.target.value)}
              className={inputClass}
            >
              {ANIMATIONS.map((a) => (
                <option key={a} value={a}>{a}</option>
              ))}
            </select>
          </Field>
        </div>
        <Field label="Cor (hex)">
          <div className="flex items-center gap-2">
            <input
              type="color"
              value={color}
              onChange={(e) => setColor(e.target.value)}
              className="w-12 h-10 rounded-lg border border-slate-700/60 bg-transparent cursor-pointer"
            />
            <input
              type="text"
              value={color}
              onChange={(e) => setColor(e.target.value)}
              className={inputClass}
            />
            <div
              className="w-10 h-10 rounded-full shrink-0"
              style={{
                background: color,
                boxShadow: `0 0 16px ${color}`,
              }}
            />
          </div>
        </Field>

        {/* Preview */}
        <div className="p-4 rounded-xl bg-surface-elevated border border-slate-700/60">
          <p className="text-xs text-zinc-500 mb-2 uppercase tracking-wider">Preview</p>
          <span
            className="inline-flex items-center gap-1 px-3 py-1 rounded-full text-sm font-semibold border"
            style={{
              color,
              borderColor: `${color}80`,
              backgroundColor: `${color}1a`,
              boxShadow: `0 0 8px ${color}40`,
            }}
          >
            {iconEmoji || <Crown className="w-3.5 h-3.5" />} {name || "Nome do título"}
          </span>
        </div>

        <div className="flex gap-2">
          <button
            type="button"
            onClick={onClose}
            disabled={submitting}
            className="flex-1 px-4 py-2.5 rounded-xl bg-surface-elevated border border-slate-700/60 text-sm font-semibold text-zinc-300 disabled:opacity-50"
          >
            Cancelar
          </button>
          <button
            type="button"
            onClick={submit}
            disabled={submitting || !name.trim()}
            className="flex-1 inline-flex items-center justify-center gap-1.5 px-4 py-2.5 rounded-xl bg-primary-500 text-white text-sm font-semibold shadow-lg shadow-primary-500/40 disabled:opacity-50"
          >
            {submitting && <Loader2 className="w-4 h-4 animate-spin" />}
            Criar
          </button>
        </div>
      </div>
    </Modal>
  );
}

function AssignTitleModal({
  title,
  onClose,
}: {
  title: Title;
  onClose: () => void;
}) {
  const router = useRouter();
  const [identifier, setIdentifier] = useState(""); // username ou email
  const [submitting, setSubmitting] = useState(false);

  async function submit() {
    if (!identifier.trim() || submitting) return;
    setSubmitting(true);
    try {
      // Resolve identifier → userId via lookup endpoint
      const lookup = await fetch(
        `/api/admin/users/lookup?q=${encodeURIComponent(identifier.trim())}`,
      );
      if (!lookup.ok) {
        alert("Usuário não encontrado");
        return;
      }
      const data = await lookup.json();
      if (!data.userId) {
        alert("Usuário não encontrado");
        return;
      }
      const res = await fetch(`/api/admin/users/${data.userId}/special-titles`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ titleId: title.id }),
      });
      const result = await res.json();
      if (!res.ok) {
        alert(result.error ?? "Erro ao atribuir");
        return;
      }
      alert(`Título "${title.name}" atribuído!`);
      onClose();
      router.refresh();
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <Modal onClose={onClose} title={`Atribuir "${title.name}"`}>
      <div className="space-y-4">
        <p className="text-sm text-zinc-400">
          Digite o username ou email do usuário que receberá esse título.
        </p>
        <input
          type="text"
          value={identifier}
          onChange={(e) => setIdentifier(e.target.value)}
          placeholder="username ou email"
          className={inputClass}
          autoFocus
        />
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
            className="flex-1 inline-flex items-center justify-center gap-1.5 px-4 py-2.5 rounded-xl bg-emerald-500 text-white text-sm font-semibold disabled:opacity-50"
          >
            {submitting && <Loader2 className="w-4 h-4 animate-spin" />}
            Atribuir
          </button>
        </div>
      </div>
    </Modal>
  );
}

function Modal({
  onClose,
  title,
  children,
}: {
  onClose: () => void;
  title: string;
  children: React.ReactNode;
}) {
  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-sm p-4"
      onClick={onClose}
    >
      <div
        className="w-full max-w-lg rounded-2xl bg-surface-card border border-slate-700/60 p-6 max-h-[90vh] overflow-y-auto"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-3 mb-5">
          <h3 className="text-lg font-bold text-zinc-100">{title}</h3>
          <button
            type="button"
            onClick={onClose}
            className="text-zinc-500 hover:text-zinc-300"
            aria-label="Fechar"
          >
            <X className="w-5 h-5" />
          </button>
        </div>
        {children}
      </div>
    </div>
  );
}

function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <label className="block">
      <span className="block text-xs font-semibold text-zinc-300 mb-1.5">
        {label}
      </span>
      {children}
    </label>
  );
}

const inputClass =
  "w-full px-3 py-2 rounded-lg bg-surface-elevated border border-slate-700/60 text-sm text-zinc-100 placeholder:text-zinc-500 focus:outline-none focus:ring-2 focus:ring-primary-500/40 focus:border-primary-500/60";
