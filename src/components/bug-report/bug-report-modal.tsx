"use client";

import { useState, useEffect } from "react";
import { createPortal } from "react-dom";
import { X, Bug, Send, CheckCircle, Headphones } from "lucide-react";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

interface BugReportModalProps {
  isOpen: boolean;
  onClose: () => void;
}

const BUG_CATEGORIES = [
  { value: "geral", label: "Geral" },
  { value: "visual", label: "Visual/Interface" },
  { value: "funcionalidade", label: "Funcionalidade" },
  { value: "desempenho", label: "Desempenho" },
  { value: "dados", label: "Dados incorretos" },
];

const SUPPORT_CATEGORIES = [
  { value: "conta", label: "Minha conta" },
  { value: "pagamento", label: "Pagamento/Assinatura" },
  { value: "funcionalidade", label: "Como usar" },
  { value: "sugestao", label: "Sugestao" },
  { value: "outro", label: "Outro" },
];

const SEVERITIES = [
  { value: "baixo", label: "Baixo", color: "text-green-500", bg: "bg-green-500/10 border-green-500/40" },
  { value: "medio", label: "Medio", color: "text-yellow-500", bg: "bg-yellow-500/10 border-yellow-500/40" },
  { value: "alto", label: "Alto", color: "text-orange-500", bg: "bg-orange-500/10 border-orange-500/40" },
  { value: "critico", label: "Critico", color: "text-red-500", bg: "bg-red-500/10 border-red-500/40" },
];

export function BugReportModal({ isOpen, onClose }: BugReportModalProps) {
  const [type, setType] = useState<"bug" | "suporte">("bug");
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [category, setCategory] = useState("geral");
  const [severity, setSeverity] = useState("medio");
  const [loading, setLoading] = useState(false);
  const [success, setSuccess] = useState(false);
  const [mounted, setMounted] = useState(false);

  useEffect(() => { setMounted(true); }, []);

  if (!isOpen || !mounted) return null;

  const handleSubmit = async () => {
    if (!title.trim() || !description.trim()) return;
    setLoading(true);
    try {
      const res = await fetch("/api/user/bug-reports", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          title,
          description,
          category,
          severity: type === "suporte" ? "medio" : severity,
          type,
        }),
      });
      if (res.ok) {
        setSuccess(true);
        setTimeout(() => {
          setSuccess(false);
          setTitle("");
          setDescription("");
          setCategory("geral");
          setSeverity("medio");
          setType("bug");
          onClose();
        }, 2000);
      }
    } catch (e) {
      console.error(e);
    } finally {
      setLoading(false);
    }
  };

  const categories = type === "bug" ? BUG_CATEGORIES : SUPPORT_CATEGORIES;

  const modal = (
    <div className="fixed inset-0 z-[9999] flex items-center justify-center p-4">
      <div className="absolute inset-0 bg-black/60 backdrop-blur-sm" onClick={onClose} />
      <div className="relative w-full max-w-md bg-surface-card border border-zinc-700/60 rounded-2xl shadow-2xl p-6 animate-in slide-in-from-bottom-4 duration-300 max-h-[90vh] overflow-y-auto">
        <div className="flex items-center justify-between mb-4">
          <div className="flex items-center gap-2">
            <div className={cn(
              "w-8 h-8 rounded-lg border flex items-center justify-center",
              type === "bug" ? "bg-orange-500/10 border-orange-500/30" : "bg-primary-500/10 border-primary-500/30"
            )}>
              {type === "bug" ? <Bug className="w-4 h-4 text-orange-400" /> : <Headphones className="w-4 h-4 text-primary-400" />}
            </div>
            <h2 className="font-semibold text-zinc-100">{type === "bug" ? "Relatar um Bug" : "Abrir Chamado"}</h2>
          </div>
          <button onClick={onClose} className="text-zinc-500 hover:text-zinc-300 transition-colors">
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Tabs */}
        <div className="flex gap-1 p-1 bg-zinc-800/60 rounded-xl mb-5">
          <button
            onClick={() => { setType("bug"); setCategory("geral"); }}
            className={cn(
              "flex-1 flex items-center justify-center gap-1.5 py-2 rounded-lg text-xs font-medium transition-all",
              type === "bug" ? "bg-orange-500/15 text-orange-400" : "text-zinc-500 hover:text-zinc-300"
            )}
          >
            <Bug className="w-3.5 h-3.5" />
            Bug
          </button>
          <button
            onClick={() => { setType("suporte"); setCategory("conta"); }}
            className={cn(
              "flex-1 flex items-center justify-center gap-1.5 py-2 rounded-lg text-xs font-medium transition-all",
              type === "suporte" ? "bg-primary-500/15 text-primary-400" : "text-zinc-500 hover:text-zinc-300"
            )}
          >
            <Headphones className="w-3.5 h-3.5" />
            Suporte
          </button>
        </div>

        {success ? (
          <div className="flex flex-col items-center gap-3 py-8">
            <CheckCircle className="w-12 h-12 text-green-400" />
            <p className="text-zinc-200 font-medium">{type === "bug" ? "Bug relatado!" : "Chamado aberto!"}</p>
            <p className="text-sm text-zinc-400 text-center">
              {type === "bug" ? "Obrigado por nos ajudar a melhorar o Lumeon." : "Vamos responder o mais rapido possivel."}
            </p>
          </div>
        ) : (
          <div className="space-y-4">
            <div>
              <label className="text-xs font-medium text-zinc-400 mb-1.5 block">
                {type === "bug" ? "O que aconteceu?" : "Assunto"}
              </label>
              <input
                type="text"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder={type === "bug" ? "Ex: Botao de habito nao responde" : "Ex: Duvida sobre o plano trimestral"}
                maxLength={255}
                className="w-full px-3 py-2 rounded-lg bg-surface-elevated border border-zinc-700 text-zinc-100 text-sm placeholder:text-zinc-500 focus:outline-none focus:border-primary-500 transition-colors"
              />
            </div>

            <div>
              <label className="text-xs font-medium text-zinc-400 mb-1.5 block">
                {type === "bug" ? "Descreva o problema" : "Descreva sua duvida ou solicitacao"}
              </label>
              <textarea
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder={type === "bug" ? "O que voce estava fazendo quando o bug ocorreu?" : "Como podemos te ajudar?"}
                rows={3}
                className="w-full px-3 py-2 rounded-lg bg-surface-elevated border border-zinc-700 text-zinc-100 text-sm placeholder:text-zinc-500 focus:outline-none focus:border-primary-500 transition-colors resize-none"
              />
            </div>

            <div>
              <label className="text-xs font-medium text-zinc-400 mb-1.5 block">Categoria</label>
              <select
                value={category}
                onChange={(e) => setCategory(e.target.value)}
                className="w-full px-3 py-2 rounded-lg bg-surface-elevated border border-zinc-700 text-zinc-100 text-sm focus:outline-none focus:border-primary-500 transition-colors"
              >
                {categories.map((c) => (
                  <option key={c.value} value={c.value}>{c.label}</option>
                ))}
              </select>
            </div>

            {type === "bug" && (
              <div>
                <label className="text-xs font-medium text-zinc-400 mb-2 block">Gravidade</label>
                <div className="grid grid-cols-4 gap-2">
                  {SEVERITIES.map((s) => (
                    <button
                      key={s.value}
                      onClick={() => setSeverity(s.value)}
                      className={cn(
                        "py-1.5 rounded-lg border text-xs font-medium transition-all",
                        severity === s.value ? s.bg + " " + s.color : "border-zinc-700 text-zinc-500 hover:border-zinc-500"
                      )}
                    >
                      {s.label}
                    </button>
                  ))}
                </div>
              </div>
            )}

            <Button
              onClick={handleSubmit}
              disabled={!title.trim() || !description.trim() || loading}
              className="w-full gap-2"
            >
              <Send className="w-4 h-4" />
              {loading ? "Enviando..." : type === "bug" ? "Enviar Relato" : "Enviar Chamado"}
            </Button>
          </div>
        )}
      </div>
    </div>
  );

  return createPortal(modal, document.body);
}
