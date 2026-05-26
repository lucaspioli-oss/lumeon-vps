"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import { Loader2, CheckCircle2, AlertCircle } from "lucide-react";

const MODULE_OPTIONS = [
  "treino",
  "financeiro",
  "habitos",
  "refeicao",
  "ferramentas",
  "agenda",
  "quarto",
  "custom",
] as const;

export function ProposeCommunityForm() {
  const t = useTranslations("community");
  const router = useRouter();
  const [name, setName] = useState("");
  const [description, setDescription] = useState("");
  const [moduleId, setModuleId] = useState<string>("habitos");
  const [iconEmoji, setIconEmoji] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setSuccess(null);

    if (name.trim().length < 3) {
      setError(t("propose.errorNameShort"));
      return;
    }
    if (description.trim().length < 20) {
      setError(t("propose.errorDescriptionShort"));
      return;
    }

    setSubmitting(true);
    try {
      const res = await fetch("/api/communities/propose", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: name.trim(),
          description: description.trim(),
          moduleId,
          iconEmoji: iconEmoji.trim() || null,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error ?? t("propose.errorSubmit"));
        return;
      }
      setSuccess(
        data.message ?? t("propose.successDefault"),
      );
      // Reset form
      setName("");
      setDescription("");
      setIconEmoji("");
      setTimeout(() => router.push("/comunidade"), 2200);
    } catch {
      setError(t("propose.errorNetwork"));
    } finally {
      setSubmitting(false);
    }
  }

  if (success) {
    return (
      <div className="rounded-2xl bg-emerald-500/10 border border-emerald-500/40 p-8 text-center">
        <CheckCircle2 className="w-16 h-16 mx-auto mb-4 text-emerald-400" />
        <h2 className="text-xl font-bold text-emerald-200 mb-2">{t("propose.successTitle")}</h2>
        <p className="text-sm text-emerald-300/80">{success}</p>
      </div>
    );
  }

  return (
    <form
      onSubmit={onSubmit}
      className="rounded-2xl bg-surface-card border border-slate-700/60 p-6 space-y-5"
    >
      {/* Nome */}
      <div>
        <label htmlFor="name" className="block text-sm font-semibold text-zinc-200 mb-1.5">
          {t("propose.nameLabel")}
        </label>
        <input
          id="name"
          type="text"
          value={name}
          onChange={(e) => setName(e.target.value)}
          placeholder={t("propose.namePlaceholder")}
          maxLength={60}
          className="w-full px-4 py-2.5 rounded-xl bg-surface-elevated border border-slate-700/60 text-zinc-100 placeholder:text-zinc-500 focus:outline-none focus:ring-2 focus:ring-primary-500/40 focus:border-primary-500/60"
        />
        <div className="text-xs text-zinc-500 mt-1">{name.length}/60</div>
      </div>

      {/* Emoji */}
      <div>
        <label htmlFor="emoji" className="block text-sm font-semibold text-zinc-200 mb-1.5">
          {t("propose.emojiLabel")} <span className="font-normal text-zinc-500">{t("propose.emojiOptional")}</span>
        </label>
        <input
          id="emoji"
          type="text"
          value={iconEmoji}
          onChange={(e) => setIconEmoji(e.target.value)}
          placeholder="🚀"
          maxLength={4}
          className="w-24 px-4 py-2.5 rounded-xl bg-surface-elevated border border-slate-700/60 text-zinc-100 text-center text-xl placeholder:text-zinc-600 focus:outline-none focus:ring-2 focus:ring-primary-500/40 focus:border-primary-500/60"
        />
      </div>

      {/* Tema */}
      <div>
        <label htmlFor="module" className="block text-sm font-semibold text-zinc-200 mb-1.5">
          {t("propose.themeLabel")}
        </label>
        <select
          id="module"
          value={moduleId}
          onChange={(e) => setModuleId(e.target.value)}
          className="w-full px-4 py-2.5 rounded-xl bg-surface-elevated border border-slate-700/60 text-zinc-100 focus:outline-none focus:ring-2 focus:ring-primary-500/40 focus:border-primary-500/60"
        >
          {MODULE_OPTIONS.map((opt) => (
            <option key={opt} value={opt}>
              {t(`propose.modules.${opt}`)}
            </option>
          ))}
        </select>
        <p className="text-xs text-zinc-500 mt-1">
          {t("propose.themeHint")}
        </p>
      </div>

      {/* Descrição */}
      <div>
        <label htmlFor="description" className="block text-sm font-semibold text-zinc-200 mb-1.5">
          {t("propose.descriptionLabel")}
        </label>
        <textarea
          id="description"
          value={description}
          onChange={(e) => setDescription(e.target.value)}
          placeholder={t("propose.descriptionPlaceholder")}
          rows={5}
          maxLength={500}
          className="w-full px-4 py-2.5 rounded-xl bg-surface-elevated border border-slate-700/60 text-zinc-100 placeholder:text-zinc-500 focus:outline-none focus:ring-2 focus:ring-primary-500/40 focus:border-primary-500/60 resize-none"
        />
        <div className="text-xs text-zinc-500 mt-1">{t("propose.descriptionCounter", { count: description.length })}</div>
      </div>

      {/* Error */}
      {error && (
        <div className="flex items-start gap-2 p-3 rounded-xl bg-rose-500/10 border border-rose-500/40">
          <AlertCircle className="w-4 h-4 text-rose-400 shrink-0 mt-0.5" />
          <p className="text-sm text-rose-300">{error}</p>
        </div>
      )}

      {/* Submit */}
      <button
        type="submit"
        disabled={submitting}
        className="w-full inline-flex items-center justify-center gap-2 px-5 py-3 rounded-xl bg-gradient-to-r from-primary-500 to-neon-pink text-white font-semibold disabled:opacity-50 transition-transform hover:scale-[1.01]"
      >
        {submitting && <Loader2 className="w-4 h-4 animate-spin" />}
        {submitting ? t("propose.submitting") : t("propose.submit")}
      </button>

      <p className="text-xs text-zinc-500 text-center">
        {t("propose.footer")}
      </p>
    </form>
  );
}
