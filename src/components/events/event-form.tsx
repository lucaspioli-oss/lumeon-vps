"use client";

import { useState, useEffect } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { X, Repeat, Trash2, ExternalLink, Copy } from "lucide-react";
import { cn } from "@/lib/utils";
import { EVENT_CATEGORIES, EVENT_COLORS } from "@/lib/constants";
import type { CalendarEvent } from "@/types";

interface EventFormProps {
  isOpen: boolean;
  onClose: () => void;
  onSuccess: () => void;
  onDuplicate?: (event: CalendarEvent) => void;
  editingEvent?: CalendarEvent | null;
  defaultDate?: string;
  defaultTime?: string;
  duplicatingFrom?: CalendarEvent | null;
}

type RecurrenceScope = "single" | "following" | "all";

const RECURRENCE_OPTIONS = [
  { value: "", label: "Nenhuma" },
  { value: "daily", label: "Diário" },
  { value: "weekly", label: "Semanal" },
  { value: "biweekly", label: "Quinzenal (15 em 15 dias)" },
  { value: "monthly", label: "Mensal" },
  { value: "yearly", label: "Anual" },
] as const;

export function EventForm({ isOpen, onClose, onSuccess, editingEvent, defaultDate, defaultTime, duplicatingFrom }: EventFormProps) {
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [startDate, setStartDate] = useState("");
  const [startTime, setStartTime] = useState("");
  const [endDate, setEndDate] = useState("");
  const [endTime, setEndTime] = useState("");
  const [allDay, setAllDay] = useState(false);
  const [color, setColor] = useState("#8B5CF6");
  const [category, setCategory] = useState("pessoal");
  const [recurrence, setRecurrence] = useState("");
  const [recurrenceEnd, setRecurrenceEnd] = useState("");
  const [weekdays, setWeekdays] = useState<number[]>([]);
  const [loading, setLoading] = useState(false);
  const [deleteError, setDeleteError] = useState("");
  const [showDeleteConfirm, setShowDeleteConfirm] = useState(false);
  const [showScopeDialog, setShowScopeDialog] = useState<"edit" | "delete" | null>(null);

  const isGoogleRecurring = !!(editingEvent?.isGoogleEvent && editingEvent?.googleRecurringEventId);
  const isLocalRecurring = !!(editingEvent && !editingEvent.isGoogleEvent && editingEvent.recurrence);
  const isAnyRecurring = isGoogleRecurring || isLocalRecurring;

  useEffect(() => {
    if (!isOpen) return;

    if (editingEvent) {
      setTitle(editingEvent.title);
      setDescription(editingEvent.description || "");
      setStartDate(editingEvent.startDate);
      setStartTime(editingEvent.startTime);
      setEndDate(editingEvent.endDate);
      setEndTime(editingEvent.endTime);
      setAllDay(editingEvent.isAllDay || false);
      setColor(editingEvent.color);
      setCategory(editingEvent.category);
      setRecurrence(editingEvent.recurrence || "");
      setRecurrenceEnd(editingEvent.recurrenceEnd || "");
      setWeekdays(editingEvent.weekdays ? editingEvent.weekdays.split(",").map(Number) : []);
    } else if (duplicatingFrom) {
      // Pre-fill from the source event — user only needs to pick the new date
      setTitle(duplicatingFrom.title);
      setDescription(duplicatingFrom.description || "");
      setStartDate(defaultDate || duplicatingFrom.startDate);
      setStartTime(duplicatingFrom.startTime);
      setEndDate(defaultDate || duplicatingFrom.endDate);
      setEndTime(duplicatingFrom.endTime);
      setAllDay(duplicatingFrom.isAllDay || false);
      setColor(duplicatingFrom.color);
      setCategory(duplicatingFrom.category);
      setRecurrence("");
      setRecurrenceEnd("");
      setWeekdays([]);
    } else {
      const today = defaultDate || new Date().toISOString().split("T")[0];
      const now = defaultTime || "";
      const endH = now ? `${String(Math.min(23, parseInt(now.split(":")[0]) + 1)).padStart(2, "0")}:${now.split(":")[1]}` : "";
      setTitle("");
      setDescription("");
      setStartDate(today);
      setStartTime(now);
      setEndDate(today);
      setEndTime(endH);
      setAllDay(false);
      setColor("#8B5CF6");
      setCategory("pessoal");
      setRecurrence("");
      setRecurrenceEnd("");
      setWeekdays([]);
    }
    setShowDeleteConfirm(false);
    setShowScopeDialog(null);
  }, [isOpen, editingEvent, duplicatingFrom, defaultDate, defaultTime]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!title || !startDate) return;
    if (!allDay && (!startTime || !endDate || !endTime)) return;

    // If it's a recurring event, show scope dialog first
    if (isAnyRecurring && !showScopeDialog) {
      setShowScopeDialog("edit");
      return;
    }
  };

  const executeEdit = async (scope: RecurrenceScope) => {
    setShowScopeDialog(null);
    setLoading(true);

    try {
      const payload: Record<string, unknown> = {
        title,
        description: description || null,
        startDate,
        startTime: allDay ? "00:00" : startTime,
        endDate: allDay ? (endDate || startDate) : endDate,
        endTime: allDay ? "23:59" : endTime,
        allDay,
        color,
        category,
        recurrence: recurrence || null,
        recurrenceEnd: recurrence && recurrenceEnd ? recurrenceEnd : null,
        weekdays: recurrence === "weekly" && weekdays.length > 0 ? weekdays.join(",") : null,
      };

      const isGoogleEdit = editingEvent?.isGoogleEvent && editingEvent?.googleEventId;
      const url = isGoogleEdit
        ? `/api/google-calendar/events/${editingEvent.googleEventId}`
        : editingEvent
          ? `/api/events/${editingEvent.id}`
          : "/api/events";
      const method = editingEvent ? "PUT" : "POST";

      if (isGoogleEdit) {
        payload.googleCalendarId = editingEvent.googleCalendarId;
        payload.scope = scope;
        payload.recurringEventId = editingEvent.googleRecurringEventId;
      }

      const res = await fetch(url, {
        method,
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });

      if (res.ok) {
        onSuccess();
        handleClose();
      }
    } catch (error) {
      console.error("Error saving event:", error);
    } finally {
      setLoading(false);
    }
  };

  const handleDelete = async () => {
    if (!editingEvent) return;

    // If it's a recurring event, show scope dialog first
    if (isAnyRecurring && !showScopeDialog) {
      setShowScopeDialog("delete");
      setShowDeleteConfirm(false);
      return;
    }
  };

  const executeDelete = async (scope: RecurrenceScope) => {
    if (!editingEvent) return;
    setShowScopeDialog(null);
    setLoading(true);
    setDeleteError("");

    try {
      const isGoogleDelete = editingEvent.isGoogleEvent && editingEvent.googleEventId;
      let url: string;

      if (isGoogleDelete) {
        const params = new URLSearchParams();
        if (editingEvent.googleCalendarId) params.set("calendarId", editingEvent.googleCalendarId);
        params.set("scope", scope);
        if (editingEvent.googleRecurringEventId) params.set("recurringEventId", editingEvent.googleRecurringEventId);
        params.set("instanceDate", editingEvent.startDate);
        url = `/api/google-calendar/events/${editingEvent.googleEventId}?${params.toString()}`;
      } else {
        const params = new URLSearchParams();
        params.set("scope", scope);
        params.set("instanceDate", editingEvent.startDate);
        url = `/api/events/${editingEvent.id}?${params.toString()}`;
      }

      const res = await fetch(url, { method: "DELETE" });
      if (res.ok) {
        onSuccess();
        handleClose();
      } else {
        const data = await res.json().catch(() => ({}));
        setDeleteError(data.error || "Erro ao excluir evento");
        setShowScopeDialog("delete");
      }
    } catch (error) {
      console.error("Error deleting event:", error);
      setDeleteError("Erro ao excluir evento");
      setShowScopeDialog("delete");
    } finally {
      setLoading(false);
    }
  };

  // For non-recurring events, execute directly
  const handleDirectDelete = async () => {
    if (!editingEvent) return;
    setDeleteError("");

    if (isAnyRecurring) {
      setShowScopeDialog("delete");
      setShowDeleteConfirm(false);
      return;
    }

    setLoading(true);
    try {
      const isGoogleDelete = editingEvent.isGoogleEvent && editingEvent.googleEventId;
      const url = isGoogleDelete
        ? `/api/google-calendar/events/${editingEvent.googleEventId}?calendarId=${encodeURIComponent(editingEvent.googleCalendarId || "")}&scope=single`
        : `/api/events/${editingEvent.id}`;
      const res = await fetch(url, { method: "DELETE" });
      if (res.ok) {
        onSuccess();
        handleClose();
      } else {
        const data = await res.json().catch(() => ({}));
        setDeleteError(data.error || "Erro ao excluir evento");
        setShowDeleteConfirm(false);
      }
    } catch (error) {
      console.error("Error deleting event:", error);
      setDeleteError("Erro ao excluir evento");
      setShowDeleteConfirm(false);
    } finally {
      setLoading(false);
    }
  };

  const handleDirectSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!title || !startDate) return;
    if (!allDay && (!startTime || !endDate || !endTime)) return;

    if (isAnyRecurring) {
      setShowScopeDialog("edit");
      return;
    }

    await executeEdit("single");
  };

  const handleClose = () => {
    setTitle("");
    setDescription("");
    setDeleteError("");
    setShowDeleteConfirm(false);
    setShowScopeDialog(null);
    onClose();
  };

  const handleDuplicate = () => {
    if (!editingEvent) return;
    // Close current form and open a new one pre-filled — parent handles this via onDuplicate
    onClose();
    setTimeout(() => onDuplicate?.(editingEvent), 50);
  };

  if (!isOpen) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center sm:p-4 bg-black/50 backdrop-blur-sm"
      onClick={handleClose}
    >
      <div
        className="bg-white dark:bg-surface-card rounded-t-2xl sm:rounded-2xl w-full max-w-md p-6 animate-in slide-in-from-bottom duration-300 max-h-[92vh] sm:max-h-[90vh] overflow-y-auto"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Scope dialog for recurring Google events */}
        {showScopeDialog && (
          <div className="mb-6">
            <h2 className="text-lg font-bold text-zinc-900 dark:text-zinc-100 mb-1">
              {showScopeDialog === "edit" ? "Editar evento recorrente" : "Excluir evento recorrente"}
            </h2>
            <p className="text-sm text-zinc-500 dark:text-zinc-400 mb-4">
              Este evento faz parte de uma série. O que deseja fazer?
            </p>
            <div className="flex flex-col gap-2">
              <button
                onClick={() => showScopeDialog === "edit" ? executeEdit("single") : executeDelete("single")}
                disabled={loading}
                className="w-full py-3 px-4 rounded-xl text-left text-sm font-medium bg-zinc-100 dark:bg-zinc-800 text-zinc-900 dark:text-zinc-100 hover:bg-zinc-200 dark:hover:bg-zinc-700 transition-colors disabled:opacity-50"
              >
                Este evento
              </button>
              <button
                onClick={() => showScopeDialog === "edit" ? executeEdit("following") : executeDelete("following")}
                disabled={loading}
                className="w-full py-3 px-4 rounded-xl text-left text-sm font-medium bg-zinc-100 dark:bg-zinc-800 text-zinc-900 dark:text-zinc-100 hover:bg-zinc-200 dark:hover:bg-zinc-700 transition-colors disabled:opacity-50"
              >
                Este e os seguintes
              </button>
              <button
                onClick={() => showScopeDialog === "edit" ? executeEdit("all") : executeDelete("all")}
                disabled={loading}
                className="w-full py-3 px-4 rounded-xl text-left text-sm font-medium bg-zinc-100 dark:bg-zinc-800 text-zinc-900 dark:text-zinc-100 hover:bg-zinc-200 dark:hover:bg-zinc-700 transition-colors disabled:opacity-50"
              >
                Todos os eventos
              </button>
              <button
                onClick={() => setShowScopeDialog(null)}
                disabled={loading}
                className="w-full py-2.5 rounded-xl text-sm text-zinc-500 hover:text-zinc-700 dark:hover:text-zinc-300 transition-colors"
              >
                Cancelar
              </button>
            </div>
            {loading && (
              <p className="text-xs text-zinc-400 text-center mt-3 animate-pulse">Processando...</p>
            )}
            {deleteError && (
              <p className="text-xs text-red-400 text-center mt-2">{deleteError}</p>
            )}
          </div>
        )}

        {/* Main form (hidden when scope dialog is showing) */}
        {!showScopeDialog && (
          <>
            <div className="flex items-center justify-between mb-6">
              <h2 className="text-xl font-bold text-zinc-900 dark:text-zinc-100">
                {editingEvent ? "Editar Evento" : duplicatingFrom ? "Duplicar Evento" : "Novo Evento"}
              </h2>
              <button
                onClick={handleClose}
                className="p-2 rounded-lg hover:bg-zinc-100 dark:hover:bg-zinc-800 transition-colors"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {editingEvent?.recurrence && (
              <div className="flex items-center gap-2 mb-4 p-3 rounded-lg bg-amber-500/10 border border-amber-500/20">
                <Repeat className="w-4 h-4 text-amber-500 flex-shrink-0" />
                <p className="text-xs text-amber-400">
                  Alterações serão aplicadas a todas as ocorrências deste evento.
                </p>
              </div>
            )}

            {isGoogleRecurring && (
              <div className="flex items-center gap-2 mb-4 p-3 rounded-lg bg-blue-500/10 border border-blue-500/20">
                <Repeat className="w-4 h-4 text-blue-400 flex-shrink-0" />
                <p className="text-xs text-blue-400">
                  Evento recorrente do Google Agenda. Ao salvar ou excluir, você poderá escolher o escopo.
                </p>
              </div>
            )}

            <form onSubmit={handleDirectSubmit} className="space-y-4">
              {/* Title */}
              <div>
                <label className="block text-sm font-medium text-zinc-700 dark:text-zinc-300 mb-2">
                  Título
                </label>
                <Input
                  type="text"
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  placeholder="Ex: Reunião com equipe, Consulta..."
                  required
                />
              </div>

              {/* Description */}
              <div>
                <label className="block text-sm font-medium text-zinc-700 dark:text-zinc-300 mb-2">
                  Descrição
                </label>
                <textarea
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  placeholder="Detalhes do evento (opcional)"
                  rows={2}
                  className="w-full px-3 py-2 text-sm rounded-xl border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-surface-elevated text-zinc-900 dark:text-zinc-100 focus:outline-none focus:ring-2 focus:ring-primary-500 resize-none"
                />
              </div>

              {/* All day toggle */}
              <div className="flex items-center justify-between">
                <label className="text-sm font-medium text-zinc-700 dark:text-zinc-300">
                  Dia inteiro
                </label>
                <button
                  type="button"
                  onClick={() => setAllDay(!allDay)}
                  className={cn(
                    "relative w-12 h-7 rounded-full transition-colors shrink-0",
                    allDay ? "bg-primary-500" : "bg-zinc-300 dark:bg-zinc-700"
                  )}
                >
                  <div className={cn(
                    "absolute top-0.5 w-6 h-6 rounded-full bg-white shadow transition-all",
                    allDay ? "left-5.5" : "left-0.5"
                  )} />
                </button>
              </div>

              {/* Start date/time */}
              <div className={cn("grid gap-3", allDay ? "grid-cols-1" : "grid-cols-1 sm:grid-cols-2")}>
                <div>
                  <label className="block text-sm font-medium text-zinc-700 dark:text-zinc-300 mb-2">
                    {allDay ? "Data" : "Início"}
                  </label>
                  <input
                    type="date"
                    value={startDate}
                    onChange={(e) => {
                      setStartDate(e.target.value);
                      if (!endDate || e.target.value > endDate) setEndDate(e.target.value);
                    }}
                    required
                    className="w-full h-10 px-3 text-sm rounded-xl border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-surface-card text-zinc-900 dark:text-zinc-100 focus:outline-none focus:ring-2 focus:ring-primary-500"
                  />
                </div>
                {!allDay && (
                  <div>
                    <label className="block text-sm font-medium text-zinc-700 dark:text-zinc-300 mb-2">
                      Hora início
                    </label>
                    <Input
                      type="time"
                      value={startTime}
                      onChange={(e) => setStartTime(e.target.value)}
                      required
                    />
                  </div>
                )}
              </div>

              {/* End date/time */}
              {!allDay && (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-sm font-medium text-zinc-700 dark:text-zinc-300 mb-2">
                      Fim
                    </label>
                    <input
                      type="date"
                      value={endDate}
                      onChange={(e) => setEndDate(e.target.value)}
                      min={startDate}
                      required
                      className="w-full h-10 px-3 text-sm rounded-xl border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-surface-card text-zinc-900 dark:text-zinc-100 focus:outline-none focus:ring-2 focus:ring-primary-500"
                    />
                  </div>
                  <div>
                    <label className="block text-sm font-medium text-zinc-700 dark:text-zinc-300 mb-2">
                      Hora fim
                    </label>
                    <Input
                      type="time"
                      value={endTime}
                      onChange={(e) => setEndTime(e.target.value)}
                      required
                    />
                  </div>
                </div>
              )}

              {/* Color */}
              <div>
                <label className="block text-sm font-medium text-zinc-700 dark:text-zinc-300 mb-2">
                  Cor
                </label>
                <div className="flex gap-2">
                  {EVENT_COLORS.map((c) => (
                    <button
                      key={c.value}
                      type="button"
                      onClick={() => setColor(c.value)}
                      className={cn(
                        "w-10 h-10 rounded-full transition-all flex-shrink-0",
                        color === c.value ? "ring-2 ring-offset-2 ring-offset-surface-card scale-110" : "hover:scale-105"
                      )}
                      style={{ backgroundColor: c.value, ringColor: c.value }}
                      title={c.label}
                    />
                  ))}
                </div>
              </div>

              {/* Category — hidden for Google events */}
              {!editingEvent?.isGoogleEvent && (
                <div>
                  <label className="block text-sm font-medium text-zinc-700 dark:text-zinc-300 mb-2">
                    Categoria
                  </label>
                  <div className="flex flex-wrap gap-2">
                    {EVENT_CATEGORIES.map((cat) => (
                      <button
                        key={cat.value}
                        type="button"
                        onClick={() => setCategory(cat.value)}
                        className={cn(
                          "px-3 py-1.5 rounded-lg text-sm font-medium transition-colors",
                          category === cat.value
                            ? "bg-primary-600 text-white"
                            : "bg-zinc-100 dark:bg-zinc-800 text-zinc-600 dark:text-zinc-400"
                        )}
                      >
                        {cat.emoji} {cat.label}
                      </button>
                    ))}
                  </div>
                </div>
              )}

              {/* Recurrence — hidden for Google events */}
              {!editingEvent?.isGoogleEvent && (
                <>
                  <div>
                    <label className="block text-sm font-medium text-zinc-700 dark:text-zinc-300 mb-2">
                      <Repeat className="w-3.5 h-3.5 inline mr-1 -mt-0.5" />
                      Repetir
                    </label>
                    <select
                      value={recurrence}
                      onChange={(e) => setRecurrence(e.target.value)}
                      className="w-full h-10 px-3 text-sm rounded-xl border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-surface-card text-zinc-900 dark:text-zinc-100 focus:outline-none focus:ring-2 focus:ring-primary-500"
                    >
                      {RECURRENCE_OPTIONS.map((opt) => (
                        <option key={opt.value} value={opt.value}>{opt.label}</option>
                      ))}
                    </select>
                  </div>

                  {recurrence === "weekly" && (
                    <div>
                      <label className="block text-sm font-medium text-zinc-700 dark:text-zinc-300 mb-2">
                        Dias da semana
                        <span className="ml-1 text-xs text-zinc-500 font-normal">(opcional — padrão: mesmo dia do evento)</span>
                      </label>
                      <div className="flex gap-1.5">
                        {[
                          { d: 0, label: "Dom" },
                          { d: 1, label: "Seg" },
                          { d: 2, label: "Ter" },
                          { d: 3, label: "Qua" },
                          { d: 4, label: "Qui" },
                          { d: 5, label: "Sex" },
                          { d: 6, label: "Sáb" },
                        ].map(({ d, label }) => (
                          <button
                            key={d}
                            type="button"
                            onClick={() => setWeekdays(prev =>
                              prev.includes(d) ? prev.filter(x => x !== d) : [...prev, d].sort()
                            )}
                            className={cn(
                              "flex-1 py-1.5 text-xs font-medium rounded-lg transition-colors",
                              weekdays.includes(d)
                                ? "bg-primary-600 text-white"
                                : "bg-zinc-100 dark:bg-zinc-800 text-zinc-500 dark:text-zinc-400 hover:bg-zinc-200 dark:hover:bg-zinc-700"
                            )}
                          >
                            {label}
                          </button>
                        ))}
                      </div>
                    </div>
                  )}

                  {recurrence && (
                    <div>
                      <label className="block text-sm font-medium text-zinc-700 dark:text-zinc-300 mb-2">
                        Repetir até
                      </label>
                      <input
                        type="date"
                        value={recurrenceEnd}
                        onChange={(e) => setRecurrenceEnd(e.target.value)}
                        min={startDate}
                        className="w-full h-10 px-3 text-sm rounded-xl border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-surface-card text-zinc-900 dark:text-zinc-100 focus:outline-none focus:ring-2 focus:ring-primary-500"
                      />
                      <p className="text-[10px] text-zinc-500 mt-1">Deixe vazio para repetir indefinidamente</p>
                    </div>
                  )}
                </>
              )}

              {/* Google Calendar link */}
              {editingEvent?.htmlLink && (
                <a
                  href={editingEvent.htmlLink}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="flex items-center justify-center gap-2 py-2.5 rounded-xl text-sm font-medium text-blue-400 bg-blue-500/10 hover:bg-blue-500/20 transition-colors"
                >
                  <ExternalLink className="w-4 h-4" />
                  Abrir no Google Agenda
                </a>
              )}

              {deleteError && !showScopeDialog && (
                <p className="text-xs text-red-400">{deleteError}</p>
              )}

              {/* Actions */}
              <div className="flex gap-2">
                {editingEvent && (
                  showDeleteConfirm ? (
                    <Button
                      type="button"
                      variant="danger"
                      onClick={handleDirectDelete}
                      disabled={loading}
                      className="flex-shrink-0"
                    >
                      Confirmar
                    </Button>
                  ) : (
                    <>
                      <button
                        type="button"
                        onClick={() => setShowDeleteConfirm(true)}
                        className="p-2.5 rounded-xl text-red-500 hover:bg-red-500/10 transition-colors flex-shrink-0"
                        title="Excluir evento"
                      >
                        <Trash2 className="w-5 h-5" />
                      </button>
                      <button
                        type="button"
                        onClick={handleDuplicate}
                        disabled={loading}
                        className="p-2.5 rounded-xl text-zinc-400 hover:text-primary-400 hover:bg-primary-500/10 transition-colors flex-shrink-0"
                        title="Duplicar evento"
                      >
                        <Copy className="w-5 h-5" />
                      </button>
                    </>
                  )
                )}
                <Button type="submit" className="w-full" disabled={loading || !title}>
                  {loading ? "Salvando..." : editingEvent ? "Salvar" : "Criar Evento"}
                </Button>
              </div>
            </form>
          </>
        )}
      </div>
    </div>
  );
}
