"use client";

import React, { useState, useEffect, useCallback, useMemo, useRef } from "react";
import {
  ClipboardList,
  ArrowLeft,
  RefreshCw,
  Plus,
  Pencil,
  Trash2,
  X,
  ChevronDown,
  ChevronUp,
  Layers,
  List,
  Sparkles,
  Send,
} from "lucide-react";
import { DotSpinner } from "@/components/ui/dot-spinner";
import { cn } from "@/lib/utils";
import Link from "next/link";

// ─── Types ───────────────────────────────────────────────────────

interface AdminTodo {
  id: string;
  title: string;
  description: string | null;
  category: string;
  status: string;
  priority: string;
  position: number;
  completedAt: string | null;
  createdAt: string;
  updatedAt: string;
}

// ─── Constants ───────────────────────────────────────────────────

const PRIORITY_ORDER: Record<string, number> = { supercritical: 0, critical: 1, high: 2, medium: 3, low: 4 };

const CATEGORIES = [
  { value: "feature", label: "Funcionalidade", color: "bg-violet-500/15 text-violet-400 border-violet-500/20", headerColor: "text-violet-400 border-violet-500/30" },
  { value: "testing", label: "Verificação", color: "bg-amber-500/15 text-amber-400 border-amber-500/20", headerColor: "text-amber-400 border-amber-500/30" },
  { value: "infra", label: "Infraestrutura", color: "bg-cyan-500/15 text-cyan-400 border-cyan-500/20", headerColor: "text-cyan-400 border-cyan-500/30" },
  { value: "marketing", label: "Marketing", color: "bg-pink-500/15 text-pink-400 border-pink-500/20", headerColor: "text-pink-400 border-pink-500/30" },
  { value: "design", label: "Design/UI", color: "bg-emerald-500/15 text-emerald-400 border-emerald-500/20", headerColor: "text-emerald-400 border-emerald-500/30" },
  { value: "optimization", label: "Otimização", color: "bg-blue-500/15 text-blue-400 border-blue-500/20", headerColor: "text-blue-400 border-blue-500/30" },
];

const STATUSES = [
  { value: "todo", label: "Pendente", color: "bg-zinc-500/15 text-zinc-400" },
  { value: "in_progress", label: "Em Andamento", color: "bg-blue-500/15 text-blue-400" },
  { value: "testing", label: "Testando", color: "bg-amber-500/15 text-amber-400" },
  { value: "done", label: "Concluído", color: "bg-emerald-500/15 text-emerald-400" },
  { value: "idea", label: "Ideia", color: "bg-purple-500/15 text-purple-400" },
];

const PRIORITIES = [
  { value: "supercritical", label: "Supercritica", color: "bg-fuchsia-500/15 text-fuchsia-400 border-fuchsia-500/20" },
  { value: "critical", label: "Critica", color: "bg-red-500/15 text-red-400 border-red-500/20" },
  { value: "high", label: "Alta", color: "bg-orange-500/15 text-orange-400 border-orange-500/20" },
  { value: "medium", label: "Média", color: "bg-blue-500/15 text-blue-400 border-blue-500/20" },
  { value: "low", label: "Baixa", color: "bg-zinc-500/15 text-zinc-400 border-zinc-500/20" },
];

const STATUS_TABS = [
  { value: null, label: "Todos" },
  { value: "todo", label: "Pendente" },
  { value: "in_progress", label: "Em Andamento" },
  { value: "testing", label: "Testando" },
  { value: "done", label: "Concluído" },
  { value: "idea", label: "Ideias" },
];

function getCategoryInfo(value: string) {
  return CATEGORIES.find((c) => c.value === value) || CATEGORIES[0];
}
function getStatusInfo(value: string) {
  return STATUSES.find((s) => s.value === value) || STATUSES[0];
}
function getPriorityInfo(value: string) {
  return PRIORITIES.find((p) => p.value === value) || PRIORITIES[2];
}

function sortByPriority(items: AdminTodo[]): AdminTodo[] {
  return [...items].sort((a, b) => {
    const pa = PRIORITY_ORDER[a.priority] ?? 99;
    const pb = PRIORITY_ORDER[b.priority] ?? 99;
    if (pa !== pb) return pa - pb;
    return a.position - b.position;
  });
}

// ─── Todo Card Component ─────────────────────────────────────────

function TodoCard({
  todo,
  expandedId,
  setExpandedId,
  deleting,
  onUpdate,
  onDelete,
  onEdit,
}: {
  todo: AdminTodo;
  expandedId: string | null;
  setExpandedId: (id: string | null) => void;
  deleting: string | null;
  onUpdate: (id: string, data: Partial<AdminTodo>) => void;
  onDelete: (id: string) => void;
  onEdit: (todo: AdminTodo) => void;
}) {
  const cat = getCategoryInfo(todo.category);
  const pri = getPriorityInfo(todo.priority);
  const sta = getStatusInfo(todo.status);
  const isExpanded = expandedId === todo.id;

  return (
    <div
      className={cn(
        "bg-surface-card border border-zinc-800/80 rounded-xl p-4 transition-all",
        todo.status === "done" && "opacity-60"
      )}
    >
      <div className="flex items-start gap-3">
        {/* Badges */}
        <div className="flex flex-col gap-1.5 pt-0.5">
          <select
            value={todo.priority}
            onChange={(e) => onUpdate(todo.id, { priority: e.target.value })}
            className={cn("px-2 py-0.5 rounded text-[10px] font-medium border cursor-pointer focus:outline-none focus:ring-1 focus:ring-primary-500/30", pri.color)}
          >
            {PRIORITIES.map((p) => (
              <option key={p.value} value={p.value}>{p.label}</option>
            ))}
          </select>
          <span className={cn("px-2 py-0.5 rounded text-[10px] font-medium border", cat.color)}>
            {cat.label}
          </span>
        </div>

        {/* Content */}
        <div className="flex-1 min-w-0">
          <h3 className={cn(
            "text-sm font-semibold text-zinc-200",
            todo.status === "done" && "line-through text-zinc-500"
          )}>
            {todo.title}
          </h3>

          {todo.description && (
            <div>
              <p className={cn("text-xs text-zinc-500 mt-1", !isExpanded && "line-clamp-1")}>
                {todo.description}
              </p>
              {todo.description.length > 80 && (
                <button
                  onClick={() => setExpandedId(isExpanded ? null : todo.id)}
                  className="text-[10px] text-primary-400 hover:text-primary-300 mt-0.5 flex items-center gap-0.5"
                >
                  {isExpanded ? <><ChevronUp className="w-3 h-3" /> menos</> : <><ChevronDown className="w-3 h-3" /> mais</>}
                </button>
              )}
            </div>
          )}

          <p className="text-[10px] text-zinc-600 mt-1.5">
            {new Date(todo.createdAt).toLocaleDateString("pt-BR")}
            {todo.completedAt && (
              <span className="ml-2 text-emerald-500/70">
                concluído em {new Date(todo.completedAt).toLocaleDateString("pt-BR")}
              </span>
            )}
          </p>
        </div>

        {/* Actions */}
        <div className="flex items-center gap-2">
          <select
            value={todo.status}
            onChange={(e) => onUpdate(todo.id, { status: e.target.value })}
            className={cn(
              "px-2 py-1 rounded-lg text-[11px] font-medium border-0 focus:outline-none focus:ring-1 focus:ring-primary-500/30 cursor-pointer",
              sta.color
            )}
          >
            {STATUSES.map((s) => (
              <option key={s.value} value={s.value}>{s.label}</option>
            ))}
          </select>

          <button
            onClick={() => onEdit(todo)}
            className="p-1.5 rounded-lg hover:bg-zinc-800 transition-colors text-zinc-500 hover:text-zinc-300"
            title="Editar"
          >
            <Pencil className="w-3.5 h-3.5" />
          </button>

          <button
            onClick={() => onDelete(todo.id)}
            disabled={deleting === todo.id}
            className="p-1.5 rounded-lg hover:bg-red-500/10 transition-colors text-zinc-500 hover:text-red-400 disabled:opacity-50"
            title="Deletar"
          >
            <Trash2 className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>
    </div>
  );
}

// ─── Main Component ──────────────────────────────────────────────

export default function AdminTodosPage() {
  const [todos, setTodos] = useState<AdminTodo[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [filterStatus, setFilterStatus] = useState<string | null>(null);
  const [filterCategory, setFilterCategory] = useState<string | null>(null);
  const [groupByCategory, setGroupByCategory] = useState(false);
  const [showForm, setShowForm] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [expandedId, setExpandedId] = useState<string | null>(null);
  const [deleting, setDeleting] = useState<string | null>(null);

  // AI Chat state
  const [viewMode, setViewMode] = useState<"todos" | "ai">("todos");
  const [aiMessages, setAiMessages] = useState<{ role: "user" | "assistant"; content: string }[]>([]);
  const [aiInput, setAiInput] = useState("");
  const [aiLoading, setAiLoading] = useState(false);
  const chatEndRef = useRef<HTMLDivElement>(null);

  const handleAiSend = useCallback(async () => {
    const msg = aiInput.trim();
    if (!msg || aiLoading) return;

    const userMsg = { role: "user" as const, content: msg };
    setAiMessages((prev) => [...prev, userMsg]);
    setAiInput("");
    setAiLoading(true);

    try {
      const res = await fetch("/api/admin/todos/ai", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ message: msg, history: aiMessages }),
      });
      const data = await res.json();
      setAiMessages((prev) => [...prev, { role: "assistant", content: data.reply || "Erro ao processar." }]);
    } catch {
      setAiMessages((prev) => [...prev, { role: "assistant", content: "Erro de conexão. Tente novamente." }]);
    } finally {
      setAiLoading(false);
    }
  }, [aiInput, aiLoading, aiMessages]);

  useEffect(() => {
    chatEndRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [aiMessages]);

  // Form state
  const [formTitle, setFormTitle] = useState("");
  const [formDescription, setFormDescription] = useState("");
  const [formCategory, setFormCategory] = useState("feature");
  const [formPriority, setFormPriority] = useState("medium");
  const [formStatus, setFormStatus] = useState("todo");

  // ─── Fetch ─────────────────────────────────────────────────

  const fetchTodos = useCallback(async (isRefresh = false) => {
    if (isRefresh) setRefreshing(true);
    else setLoading(true);

    try {
      const res = await fetch("/api/admin/todos");
      if (res.ok) {
        const data = await res.json();
        setTodos(data);
      }
    } catch (err) {
      console.error("Failed to fetch todos:", err);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    fetchTodos();
  }, [fetchTodos]);

  // ─── Actions ───────────────────────────────────────────────

  const resetForm = () => {
    setFormTitle("");
    setFormDescription("");
    setFormCategory("feature");
    setFormPriority("medium");
    setFormStatus("todo");
    setEditingId(null);
    setShowForm(false);
  };

  const handleCreate = async () => {
    if (!formTitle.trim()) return;
    try {
      const res = await fetch("/api/admin/todos", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          title: formTitle,
          description: formDescription || null,
          category: formCategory,
          priority: formPriority,
          status: formStatus,
        }),
      });
      if (res.ok) {
        resetForm();
        fetchTodos(true);
      }
    } catch (err) {
      console.error("Failed to create todo:", err);
    }
  };

  const handleUpdate = async (id: string, data: Partial<AdminTodo>) => {
    // Optimistic update — apply immediately then sync
    setTodos((prev) => prev.map((t) => (t.id === id ? { ...t, ...data } : t)));

    try {
      const res = await fetch(`/api/admin/todos/${id}`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(data),
      });
      if (res.ok) {
        const updated = await res.json();
        setTodos((prev) => prev.map((t) => (t.id === id ? updated : t)));
      }
    } catch (err) {
      console.error("Failed to update todo:", err);
      fetchTodos(true); // revert on error
    }
  };

  const handleSaveEdit = async () => {
    if (!editingId || !formTitle.trim()) return;
    try {
      const res = await fetch(`/api/admin/todos/${editingId}`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          title: formTitle,
          description: formDescription || null,
          category: formCategory,
          priority: formPriority,
          status: formStatus,
        }),
      });
      if (res.ok) {
        resetForm();
        fetchTodos(true);
      }
    } catch (err) {
      console.error("Failed to update todo:", err);
    }
  };

  const handleDelete = async (id: string) => {
    setDeleting(id);
    try {
      const res = await fetch(`/api/admin/todos/${id}`, { method: "DELETE" });
      if (res.ok) {
        setTodos((prev) => prev.filter((t) => t.id !== id));
      }
    } catch (err) {
      console.error("Failed to delete todo:", err);
    } finally {
      setDeleting(null);
    }
  };

  const startEdit = (todo: AdminTodo) => {
    setEditingId(todo.id);
    setFormTitle(todo.title);
    setFormDescription(todo.description || "");
    setFormCategory(todo.category);
    setFormPriority(todo.priority);
    setFormStatus(todo.status);
    setShowForm(true);
  };

  // ─── Filtered + Sorted ────────────────────────────────────

  const filtered = useMemo(() => {
    let items = todos.filter((t) => {
      if (filterStatus && t.status !== filterStatus) return false;
      if (filterCategory && t.category !== filterCategory) return false;
      return true;
    });
    return sortByPriority(items);
  }, [todos, filterStatus, filterCategory]);

  const groupedByCategory = useMemo(() => {
    if (!groupByCategory) return null;
    const groups: { category: typeof CATEGORIES[number]; items: AdminTodo[] }[] = [];
    for (const cat of CATEGORIES) {
      const items = filtered.filter((t) => t.category === cat.value);
      if (items.length > 0) {
        groups.push({ category: cat, items });
      }
    }
    return groups;
  }, [filtered, groupByCategory]);

  const statusCounts = todos.reduce<Record<string, number>>((acc, t) => {
    acc[t.status] = (acc[t.status] || 0) + 1;
    return acc;
  }, {});

  // ─── Render ────────────────────────────────────────────────

  if (loading) {
    return (
      <div className="min-h-screen bg-surface-base p-4 lg:p-6">
        <div className="max-w-4xl mx-auto space-y-4">
          <div className="h-12 bg-zinc-800/50 rounded-xl animate-pulse" />
          <div className="h-10 bg-zinc-800/50 rounded-lg animate-pulse" />
          {[1, 2, 3, 4, 5].map((i) => (
            <div key={i} className="h-20 bg-zinc-800/50 rounded-xl animate-pulse" />
          ))}
        </div>
      </div>
    );
  }

  const renderTodoList = (items: AdminTodo[]) => (
    <div className="space-y-2">
      {items.map((todo) => (
        <TodoCard
          key={todo.id}
          todo={todo}
          expandedId={expandedId}
          setExpandedId={setExpandedId}
          deleting={deleting}
          onUpdate={handleUpdate}
          onDelete={handleDelete}
          onEdit={startEdit}
        />
      ))}
    </div>
  );

  return (
    <div className="min-h-screen bg-surface-base p-4 lg:p-6">
      <div className="max-w-4xl mx-auto space-y-5">
        {/* ─── Header ─── */}
        <div className="flex items-center gap-3">
          <Link
            href="/admin"
            className="p-2 rounded-lg hover:bg-zinc-800 transition-colors"
          >
            <ArrowLeft className="w-4 h-4 text-zinc-400" />
          </Link>
          <div className="w-10 h-10 rounded-xl bg-primary-900/30 flex items-center justify-center">
            <ClipboardList className="w-5 h-5 text-primary-400" />
          </div>
          <div className="flex-1">
            <h1 className="text-xl font-bold text-zinc-100">Projeto Lumeon — Todos</h1>
            <p className="text-xs text-zinc-500">
              {todos.length} itens · {statusCounts["done"] || 0} concluídos
            </p>
          </div>
          {viewMode === "todos" && (
            <>
              <button
                onClick={() => {
                  resetForm();
                  setShowForm(true);
                }}
                className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-primary-500/15 text-primary-400 hover:bg-primary-500/25 transition-colors text-xs font-medium"
              >
                <Plus className="w-3.5 h-3.5" />
                Adicionar
              </button>
              <button
                onClick={() => fetchTodos(true)}
                disabled={refreshing}
                className="p-2.5 rounded-lg hover:bg-zinc-800 transition-colors disabled:opacity-50"
                title="Atualizar"
              >
                <RefreshCw className={cn("w-4 h-4 text-zinc-400", refreshing && "animate-spin")} />
              </button>
            </>
          )}
          <button
            onClick={() => setViewMode(viewMode === "todos" ? "ai" : "todos")}
            className={cn(
              "flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium transition-colors",
              viewMode === "ai"
                ? "bg-amber-500/20 text-amber-400"
                : "bg-zinc-800/50 text-zinc-500 hover:text-zinc-300 hover:bg-zinc-800"
            )}
          >
            {viewMode === "ai" ? <ClipboardList className="w-3.5 h-3.5" /> : <Sparkles className="w-3.5 h-3.5" />}
            {viewMode === "ai" ? "Tarefas" : "IA"}
          </button>
        </div>

        {/* ─── AI Chat View ─── */}
        {viewMode === "ai" && (
          <div className="bg-surface-card border border-zinc-800 rounded-xl flex flex-col" style={{ height: "calc(100vh - 140px)" }}>
            {/* Chat messages */}
            <div className="flex-1 overflow-y-auto p-4 space-y-3">
              {aiMessages.length === 0 && (
                <div className="text-center py-12 space-y-3">
                  <Sparkles className="w-8 h-8 text-amber-400/50 mx-auto" />
                  <div>
                    <p className="text-sm text-zinc-400">Assistente de Projeto</p>
                    <p className="text-xs text-zinc-600 mt-1">
                      Pergunte sobre tarefas existentes, prioridades, progresso ou peça sugestões.
                    </p>
                  </div>
                  <div className="flex flex-wrap justify-center gap-2 mt-4">
                    {["Já tem tarefa sobre notificações?", "O que falta fazer?", "Quais são as prioridades críticas?"].map((q) => (
                      <button
                        key={q}
                        onClick={() => { setAiInput(q); }}
                        className="px-3 py-1.5 rounded-lg bg-zinc-800/50 text-zinc-500 text-xs hover:text-zinc-300 hover:bg-zinc-800 transition-colors"
                      >
                        {q}
                      </button>
                    ))}
                  </div>
                </div>
              )}
              {aiMessages.map((msg, i) => (
                <div
                  key={i}
                  className={cn(
                    "max-w-[85%] rounded-xl px-3.5 py-2.5 text-sm whitespace-pre-wrap",
                    msg.role === "user"
                      ? "ml-auto bg-primary-600/20 text-primary-200 rounded-br-sm"
                      : "mr-auto bg-zinc-800/60 text-zinc-200 rounded-bl-sm"
                  )}
                >
                  {msg.content}
                </div>
              ))}
              {aiLoading && (
                <div className="mr-auto flex items-center gap-2 px-3.5 py-2.5 rounded-xl bg-zinc-800/60 rounded-bl-sm">
                  <DotSpinner size="xs" className="text-zinc-400" />
                  <span className="text-xs text-zinc-500">Pensando...</span>
                </div>
              )}
              <div ref={chatEndRef} />
            </div>

            {/* Input */}
            <div className="border-t border-zinc-800 p-3 flex gap-2">
              <input
                type="text"
                value={aiInput}
                onChange={(e) => setAiInput(e.target.value)}
                onKeyDown={(e) => e.key === "Enter" && !e.shiftKey && handleAiSend()}
                placeholder="Pergunte sobre suas tarefas..."
                className="flex-1 px-3 py-2 bg-zinc-900/50 border border-zinc-700 rounded-lg text-sm text-zinc-100 placeholder:text-zinc-600 focus:outline-none focus:border-primary-500/50"
              />
              <button
                onClick={handleAiSend}
                disabled={!aiInput.trim() || aiLoading}
                className="px-3 py-2 rounded-lg bg-primary-600 text-white hover:bg-primary-500 transition-colors disabled:opacity-40 disabled:cursor-not-allowed"
              >
                <Send className="w-4 h-4" />
              </button>
            </div>
          </div>
        )}

        {/* ─── Form (Add / Edit) ─── */}
        {viewMode === "todos" && showForm && (
          <div className="bg-surface-card border border-zinc-800 rounded-xl p-4 space-y-3">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-semibold text-zinc-200">
                {editingId ? "Editar Item" : "Novo Item"}
              </h3>
              <button onClick={resetForm} className="p-1 hover:bg-zinc-800 rounded-lg transition-colors">
                <X className="w-4 h-4 text-zinc-500" />
              </button>
            </div>

            <input
              type="text"
              value={formTitle}
              onChange={(e) => setFormTitle(e.target.value)}
              placeholder="Título *"
              className="w-full px-3 py-2 bg-zinc-900/50 border border-zinc-700 rounded-lg text-sm text-zinc-100 placeholder:text-zinc-600 focus:outline-none focus:border-primary-500/50"
            />

            <textarea
              value={formDescription}
              onChange={(e) => setFormDescription(e.target.value)}
              placeholder="Descrição (opcional)"
              rows={2}
              className="w-full px-3 py-2 bg-zinc-900/50 border border-zinc-700 rounded-lg text-sm text-zinc-100 placeholder:text-zinc-600 focus:outline-none focus:border-primary-500/50 resize-none"
            />

            <div className="flex flex-wrap gap-3">
              <div className="flex-1 min-w-[140px]">
                <label className="text-[10px] uppercase tracking-wider text-zinc-500 mb-1 block">Categoria</label>
                <select
                  value={formCategory}
                  onChange={(e) => setFormCategory(e.target.value)}
                  className="w-full px-3 py-1.5 bg-zinc-900/50 border border-zinc-700 rounded-lg text-sm text-zinc-100 focus:outline-none focus:border-primary-500/50"
                >
                  {CATEGORIES.map((c) => (
                    <option key={c.value} value={c.value}>{c.label}</option>
                  ))}
                </select>
              </div>
              <div className="flex-1 min-w-[140px]">
                <label className="text-[10px] uppercase tracking-wider text-zinc-500 mb-1 block">Prioridade</label>
                <select
                  value={formPriority}
                  onChange={(e) => setFormPriority(e.target.value)}
                  className="w-full px-3 py-1.5 bg-zinc-900/50 border border-zinc-700 rounded-lg text-sm text-zinc-100 focus:outline-none focus:border-primary-500/50"
                >
                  {PRIORITIES.map((p) => (
                    <option key={p.value} value={p.value}>{p.label}</option>
                  ))}
                </select>
              </div>
              <div className="flex-1 min-w-[140px]">
                <label className="text-[10px] uppercase tracking-wider text-zinc-500 mb-1 block">Status</label>
                <select
                  value={formStatus}
                  onChange={(e) => setFormStatus(e.target.value)}
                  className="w-full px-3 py-1.5 bg-zinc-900/50 border border-zinc-700 rounded-lg text-sm text-zinc-100 focus:outline-none focus:border-primary-500/50"
                >
                  {STATUSES.map((s) => (
                    <option key={s.value} value={s.value}>{s.label}</option>
                  ))}
                </select>
              </div>
            </div>

            <div className="flex justify-end gap-2">
              <button
                onClick={resetForm}
                className="px-3 py-1.5 text-xs text-zinc-400 hover:text-zinc-200 transition-colors"
              >
                Cancelar
              </button>
              <button
                onClick={editingId ? handleSaveEdit : handleCreate}
                disabled={!formTitle.trim()}
                className="px-4 py-1.5 rounded-lg bg-primary-600 text-white text-xs font-medium hover:bg-primary-500 transition-colors disabled:opacity-40 disabled:cursor-not-allowed"
              >
                {editingId ? "Salvar" : "Criar"}
              </button>
            </div>
          </div>
        )}

        {/* ─── Filters ─── */}
        {viewMode === "todos" && <div className="flex flex-wrap items-center gap-2">
          {STATUS_TABS.map((tab) => {
            const count = tab.value ? statusCounts[tab.value] || 0 : todos.length;
            const isActive = filterStatus === tab.value;
            return (
              <button
                key={tab.value || "all"}
                onClick={() => setFilterStatus(tab.value)}
                className={cn(
                  "px-3 py-1.5 rounded-lg text-xs font-medium transition-colors",
                  isActive
                    ? "bg-primary-500/20 text-primary-400"
                    : "bg-zinc-800/50 text-zinc-500 hover:text-zinc-300 hover:bg-zinc-800"
                )}
              >
                {tab.label}
                <span className="ml-1.5 text-[10px] opacity-70">{count}</span>
              </button>
            );
          })}

          <div className="ml-auto flex items-center gap-2">
            {/* Group toggle */}
            <button
              onClick={() => {
                setGroupByCategory(!groupByCategory);
                if (!groupByCategory) setFilterCategory(null);
              }}
              className={cn(
                "flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium transition-colors",
                groupByCategory
                  ? "bg-primary-500/20 text-primary-400"
                  : "bg-zinc-800/50 text-zinc-500 hover:text-zinc-300 hover:bg-zinc-800"
              )}
              title={groupByCategory ? "Ver tudo junto" : "Agrupar por área"}
            >
              {groupByCategory ? <List className="w-3.5 h-3.5" /> : <Layers className="w-3.5 h-3.5" />}
              {groupByCategory ? "Tudo junto" : "Por área"}
            </button>

            {/* Category filter (only when not grouped) */}
            {!groupByCategory && (
              <select
                value={filterCategory || ""}
                onChange={(e) => setFilterCategory(e.target.value || null)}
                className="px-3 py-1.5 bg-zinc-800/50 border border-zinc-700/50 rounded-lg text-xs text-zinc-400 focus:outline-none focus:border-primary-500/50"
              >
                <option value="">Todas categorias</option>
                {CATEGORIES.map((c) => (
                  <option key={c.value} value={c.value}>{c.label}</option>
                ))}
              </select>
            )}
          </div>
        </div>}

        {/* ─── Todo List ─── */}
        {viewMode === "todos" && (
          filtered.length === 0 ? (
            <div className="text-center py-12 text-zinc-600 text-sm">
              Nenhum item encontrado com esses filtros.
            </div>
          ) : groupedByCategory && groupedByCategory.length > 0 ? (
            <div className="space-y-6">
              {groupedByCategory.map(({ category, items }) => (
                <div key={category.value}>
                  <div className={cn("flex items-center gap-2 mb-3 pb-2 border-b", category.headerColor)}>
                    <span className={cn("px-2.5 py-1 rounded-lg text-xs font-semibold border", category.color)}>
                      {category.label}
                    </span>
                    <span className="text-[11px] text-zinc-500">{items.length} {items.length === 1 ? "item" : "itens"}</span>
                  </div>
                  {renderTodoList(items)}
                </div>
              ))}
            </div>
          ) : (
            renderTodoList(filtered)
          )
        )}
      </div>
    </div>
  );
}
