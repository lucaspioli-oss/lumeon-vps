"use client";

import { useState, useCallback, useEffect, useRef } from "react";
import { usePathname, useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import { useWakeWord } from "@/hooks/use-wake-word";
import { useTTS } from "@/hooks/use-tts";
import { cn } from "@/lib/utils";
import { Mic, MicOff, X, HelpCircle, MessageCircle, Phone } from "lucide-react";

type FabState =
  | "idle"
  | "recording"
  | "processing"
  | "speaking"
  | "listening"
  | "executing";

interface VoiceAction {
  type: string;
  [key: string]: unknown;
}

// ────────────────────────────────────────────────────────
// Audio listener — uses MediaRecorder to capture audio,
// with SpeechRecognition as VAD (voice activity detection)
// to know when the user stopped talking. Audio is sent to
// Whisper server-side for accurate Portuguese transcription.
// ────────────────────────────────────────────────────────

interface SpeechListener {
  cancel: () => void;
}

function listenForSpeech(
  onResult: (text: string) => void,
  onEmpty: () => void,
  opts?: { timeoutMs?: number },
): SpeechListener {
  const { timeoutMs = 12000 } = opts || {};

  let resolved = false;
  let timeout: ReturnType<typeof setTimeout> | null = null;
  let silenceTimeout: ReturnType<typeof setTimeout> | null = null;
  let mediaRecorder: MediaRecorder | null = null;
  let audioChunks: Blob[] = [];
  let hasVoice = false;

  // SpeechRecognition for voice activity detection only
  const SpeechRecognitionClass =
    typeof window !== "undefined"
      ? window.SpeechRecognition || window.webkitSpeechRecognition
      : null;

  let recognition: SpeechRecognition | null = null;

  const finish = async (hasAudio: boolean) => {
    if (resolved) return;
    resolved = true;
    if (timeout) clearTimeout(timeout);
    if (silenceTimeout) clearTimeout(silenceTimeout);
    try { recognition?.abort(); } catch {}

    if (!hasAudio || audioChunks.length === 0) {
      try { mediaRecorder?.stop(); } catch {}
      console.log("[AudioListener] No speech detected");
      onEmpty();
      return;
    }

    // Stop recording and get the audio blob
    try { mediaRecorder?.stop(); } catch {}

    // Small delay to ensure last chunk is captured
    await new Promise((r) => setTimeout(r, 100));

    const audioBlob = new Blob(audioChunks, { type: audioChunks[0]?.type || "audio/webm" });
    console.log("[AudioListener] Got audio:", Math.round(audioBlob.size / 1024), "KB");

    if (audioBlob.size < 1000) {
      console.log("[AudioListener] Audio too small, ignoring");
      onEmpty();
      return;
    }

    // Store blob globally and signal the caller to use it
    try {
      (window as any).__lumeon_voice_blob = audioBlob;
      onResult("__AUDIO_BLOB__");
    } catch (err) {
      console.error("[AudioListener] Error:", err);
      onEmpty();
    }
  };

  const resetSilenceTimer = () => {
    if (silenceTimeout) clearTimeout(silenceTimeout);
    silenceTimeout = setTimeout(() => {
      if (!resolved && hasVoice) {
        console.log("[AudioListener] Silence detected, finishing");
        finish(true);
      }
    }, 3000);
  };

  // Start MediaRecorder
  navigator.mediaDevices.getUserMedia({
    audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true },
  }).then((stream) => {
    if (resolved) {
      stream.getTracks().forEach((t) => t.stop());
      return;
    }

    const mimeType = MediaRecorder.isTypeSupported("audio/webm;codecs=opus")
      ? "audio/webm;codecs=opus"
      : MediaRecorder.isTypeSupported("audio/mp4")
      ? "audio/mp4"
      : "";
    mediaRecorder = new MediaRecorder(stream, mimeType ? { mimeType } : undefined);
    mediaRecorder.ondataavailable = (e) => {
      if (e.data.size > 0) audioChunks.push(e.data);
    };
    mediaRecorder.onstop = () => {
      stream.getTracks().forEach((t) => t.stop());
    };
    mediaRecorder.start(250); // collect chunks every 250ms
    console.log("[AudioListener] MediaRecorder started");

    // Start SpeechRecognition as VAD (voice activity detection)
    if (SpeechRecognitionClass) {
      recognition = new SpeechRecognitionClass();
      recognition.continuous = true;
      recognition.interimResults = true;
      recognition.lang = "pt-BR";
      recognition.maxAlternatives = 1;

      recognition.onresult = () => {
        hasVoice = true;
        resetSilenceTimer();
        // Extend main timeout when user is speaking
        if (timeout) clearTimeout(timeout);
        timeout = setTimeout(() => finish(hasVoice), timeoutMs);
      };
      recognition.onerror = (event: SpeechRecognitionErrorEvent) => {
        if (event.error !== "aborted" && !resolved) {
          // SR failed but we still have MediaRecorder — wait for timeout
          console.log("[AudioListener] SR error:", event.error);
        }
      };
      recognition.onend = () => {
        if (!resolved) {
          if (hasVoice) {
            finish(true);
          } else {
            // No voice detected and SR ended — stop waiting, call onEmpty immediately
            finish(false);
          }
        }
      };
      try { recognition.start(); } catch {}
    }
  }).catch((err) => {
    console.error("[AudioListener] Mic access denied:", err);
    // Fallback: try SpeechRecognition-only mode
    if (SpeechRecognitionClass) {
      listenForSpeechFallback(onResult, onEmpty, { timeoutMs });
    } else {
      onEmpty();
    }
  });

  timeout = setTimeout(() => {
    console.log("[AudioListener] Timeout reached");
    finish(hasVoice);
  }, timeoutMs);

  return {
    cancel: () => {
      if (resolved) return;
      resolved = true;
      if (timeout) clearTimeout(timeout);
      if (silenceTimeout) clearTimeout(silenceTimeout);
      try { recognition?.abort(); } catch {}
      try { mediaRecorder?.stop(); } catch {}
      onEmpty();
    },
  };
}

// Fallback: SpeechRecognition-only (when mic access denied for MediaRecorder)
function listenForSpeechFallback(
  onResult: (text: string) => void,
  onEmpty: () => void,
  opts?: { timeoutMs?: number },
): SpeechListener {
  const { timeoutMs = 12000 } = opts || {};
  const SpeechRecognitionClass = window.SpeechRecognition || window.webkitSpeechRecognition;
  if (!SpeechRecognitionClass) { onEmpty(); return { cancel: () => {} }; }

  const recognition = new SpeechRecognitionClass();
  recognition.continuous = true;
  recognition.interimResults = true;
  recognition.lang = "pt-BR";
  recognition.maxAlternatives = 1;

  let resolved = false;
  let timeout: ReturnType<typeof setTimeout> | null = null;
  let silenceTimeout: ReturnType<typeof setTimeout> | null = null;
  let lastText = "";
  let accFinal = "";

  const finish = (text: string | null) => {
    if (resolved) return;
    resolved = true;
    if (timeout) clearTimeout(timeout);
    if (silenceTimeout) clearTimeout(silenceTimeout);
    try { recognition.abort(); } catch {}
    if (text && text.trim().length >= 2) onResult(text.trim());
    else onEmpty();
  };

  const resetSilence = () => {
    if (silenceTimeout) clearTimeout(silenceTimeout);
    silenceTimeout = setTimeout(() => {
      if (!resolved && lastText.length >= 2) finish(lastText);
    }, 2500);
  };

  recognition.onresult = (event: SpeechRecognitionEvent) => {
    for (let i = 0; i < event.results.length; i++) {
      if (event.results[i].isFinal) {
        accFinal += (accFinal ? " " : "") + event.results[i][0].transcript;
        lastText = accFinal;
        resetSilence();
        if (timeout) clearTimeout(timeout);
        timeout = setTimeout(() => finish(accFinal || lastText || null), timeoutMs);
        return;
      }
      const interim = event.results[i][0].transcript;
      if (interim) { lastText = accFinal ? accFinal + " " + interim : interim; resetSilence(); }
    }
  };
  recognition.onerror = (e: SpeechRecognitionErrorEvent) => { if (e.error !== "aborted") finish(null); };
  recognition.onend = () => {
    if (!resolved && (accFinal.length >= 2 || lastText.length >= 2)) finish(accFinal || lastText);
    else finish(null);
  };

  timeout = setTimeout(() => finish(lastText || null), timeoutMs);
  try { recognition.start(); } catch { finish(null); }
  return { cancel: () => finish(null) };
}

// ────────────────────────────────────────────────────────

export function VoiceFab() {
  const pathname = usePathname();
  const router = useRouter();
  const t = useTranslations("voice");
  const tCommon = useTranslations("common");
  const [fabState, setFabState] = useState<FabState>("idle");
  const listenerRef = useRef<SpeechListener | null>(null);

  const publicRoutes = ["/welcome", "/login", "/cadastro"];
  const isPublic = publicRoutes.includes(pathname);

  const [isSupported, setIsSupported] = useState(false);
  const [permErrorModal, setPermErrorModal] = useState<"mic" | "sr" | null>(null);
  const [showSupportModal, setShowSupportModal] = useState(false);
  useEffect(() => {
    setIsSupported(
      "SpeechRecognition" in window || "webkitSpeechRecognition" in window
    );
  }, []);

  const routerRef = useRef(router);
  routerRef.current = router;

  const endConversation = useCallback(() => {
    console.log("[VoiceFab] endConversation");
    setFabState("idle");
  }, []);

  // ── TTS hook ──
  const handleTTSFinishedRef = useRef<() => void>(() => {});

  const { speak, speakBlob, speakStream, stop: stopTTS, warmup, cleanupMic } = useTTS({
    onStart: () => { console.log("[TTS] onStart — playing"); },
    onEnd: () => {
      console.log("[TTS] onEnd — finished speaking");
      handleTTSFinishedRef.current();
    },
    // TODO [PREMIUM]: Barge-in via OpenAI Realtime API (WebRTC)
    // onInterrupt disabled — getUserMedia picks up TTS echo from speaker
  });

  const speakRef = useRef(speak);
  speakRef.current = speak;
  const speakStreamRef = useRef(speakStream);
  speakStreamRef.current = speakStream;

  // --- Execute a single action via API ---
  const executeActionApi = useCallback(async (action: VoiceAction): Promise<{ success: boolean; errorMessage?: string }> => {
    if (!action || action.type === "unknown" || action.type === "chat") return { success: false };

    // Navigate — client-side routing
    if (action.type === "navigate") {
      const pageMap: Record<string, string> = {
        today: "/", month: "/month", finance: "/finance", meals: "/meals",
        room: "/room", tools: "/tools", profile: "/profile", settings: "/settings",
        agenda: "/agenda", ranking: "/ranking", social: "/social", messages: "/messages",
      };
      const path = pageMap[action.page as string];
      if (path) {
        routerRef.current.push(path);
        return { success: true };
      }
      return { success: false, errorMessage: `Página "${action.page}" não encontrada.` };
    }

    // Helper: extract error from API response
    const extractError = async (res: Response): Promise<string | undefined> => {
      if (res.ok) return undefined;
      try {
        const body = await res.json();
        if (body.error === "CHECK_IN_REQUIRED") return "Você precisa fazer check-in primeiro antes de registrar isso.";
        return body.message || body.error || undefined;
      } catch { return undefined; }
    };

    try {
      let success = false;
      let errorMessage: string | undefined;

      if (action.type === "habit") {
        const res = await fetch("/api/habits", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            name: action.name,
            icon: action.icon || "🎯",
            monthlyMeta: action.monthlyGoal || 30,
            dailyFrequency: action.dailyFrequency || 1,
            category: action.category || "general",
            time: action.time || null,
          }),
        });
        success = res.ok;
        if (!success) errorMessage = await extractError(res);
      } else if (action.type === "task") {
        // Resolve weekday to date deterministically in code
        let taskDate = action.date as string | undefined;
        if (!taskDate && action.weekday) {
          const weekdayMap: Record<string, number> = {
            domingo: 0, segunda: 1, terca: 2, quarta: 3,
            quinta: 4, sexta: 5, sabado: 6,
          };
          const target = weekdayMap[(action.weekday as string).toLowerCase()];
          if (target !== undefined) {
            const now = new Date();
            let diff = target - now.getDay();
            if (diff < 0) diff += 7;
            const resolved = new Date(now);
            resolved.setDate(resolved.getDate() + diff);
            taskDate = resolved.toISOString().slice(0, 10);
          }
        }
        const res = await fetch("/api/tasks", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            title: action.title,
            priority: action.priority || "medium",
            date: taskDate || undefined,
            time: action.time || undefined,
            type: "normal",
          }),
        });
        success = res.ok;
        if (!success) errorMessage = await extractError(res);
      } else if (action.type === "meal") {
        // Normalize description — LLM may use 'description', 'foods', or 'items' as field name
        const mealDescription = (action.description || action.foods || action.items) as string | undefined;
        const estimateRes = await fetch("/api/meals/estimate-text", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ description: mealDescription || "" }),
        });
        const estimate = await estimateRes.json();
        const mealBody: Record<string, unknown> = {
          type: action.mealType || "lunch",
          quality: estimate.result?.suggestedQuality || action.quality || "ok",
          note: mealDescription || null,
        };
        if (estimate.ok && estimate.result) {
          mealBody.caloriesKcal = estimate.result.totals?.caloriesKcal;
          mealBody.proteinG = estimate.result.totals?.macros?.proteinG;
          mealBody.carbsG = estimate.result.totals?.macros?.carbsG;
          mealBody.fatG = estimate.result.totals?.macros?.fatG;
          mealBody.estimateSource = "text";
          mealBody.estimateJson = estimate.result;
          if (Array.isArray(estimate.result.items)) {
            mealBody.items = estimate.result.items.map((item: Record<string, unknown>) => ({
              name: item.name,
              portion: item.estimatedPortion,
              caloriesKcal: item.caloriesKcal,
              proteinG: (item.macros as Record<string, number>)?.proteinG,
              carbsG: (item.macros as Record<string, number>)?.carbsG,
              fatG: (item.macros as Record<string, number>)?.fatG,
            }));
          }
        }
        const res = await fetch("/api/meals", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(mealBody),
        });
        success = res.ok || res.status === 409;
        if (!success) errorMessage = await extractError(res);
      } else if (action.type === "expense" || action.type === "income") {
        const catRes = await fetch("/api/categories");
        const categories = await catRes.json();
        const hint = ((action.categoryHint as string) || "").toLowerCase();
        const matched = categories.find(
          (c: { name: string }) => c.name.toLowerCase().includes(hint) || hint.includes(c.name.toLowerCase())
        );
        const categoryId = matched?.id || categories[0]?.id;
        if (!categoryId) return { success: false, errorMessage: "Nenhuma categoria encontrada." };
        const res = await fetch("/api/transactions", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ type: action.type, amount: action.amount, note: action.note || "", categoryId }),
        });
        success = res.ok;
        if (!success) errorMessage = await extractError(res);
      } else if (action.type === "reminder") {
        const res = await fetch("/api/reminders", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ title: action.title, note: action.note || null, amount: action.amount || null, dueDate: action.dueDate || null }),
        });
        success = res.ok;
        if (!success) errorMessage = await extractError(res);
      } else if (action.type === "event") {
        // Resolve weekday to date deterministically in code
        let startDate = action.startDate as string | undefined;
        if (!startDate && action.weekday) {
          const weekdayMap: Record<string, number> = {
            domingo: 0, segunda: 1, terca: 2, quarta: 3,
            quinta: 4, sexta: 5, sabado: 6,
          };
          const target = weekdayMap[(action.weekday as string).toLowerCase()];
          if (target !== undefined) {
            const now = new Date();
            let diff = target - now.getDay();
            if (diff < 0) diff += 7;
            const resolved = new Date(now);
            resolved.setDate(resolved.getDate() + diff);
            startDate = resolved.toISOString().slice(0, 10);
          }
        }
        if (!startDate) startDate = new Date().toISOString().split("T")[0];
        const isAllDay = action.allDay === true || (!action.startTime && !action.endTime);
        const startTime = isAllDay ? null : ((action.startTime as string) || "09:00");
        const endTime = isAllDay ? null : ((action.endTime as string) || (() => {
          const [h, m] = (startTime || "09:00").split(":").map(Number);
          return `${String(Math.min(h + 1, 23)).padStart(2, "0")}:${String(m).padStart(2, "0")}`;
        })());
        const eventBody: Record<string, unknown> = {
          title: action.title,
          description: action.description || null,
          startDate,
          endDate: startDate,
          color: "#8B5CF6",
          category: action.category || "pessoal",
          allDay: isAllDay,
        };
        if (!isAllDay) {
          eventBody.startTime = startTime;
          eventBody.endTime = endTime;
        }
        if (action.recurrence) {
          eventBody.recurrence = action.recurrence;
        }
        if (action.recurrenceEnd) {
          eventBody.recurrenceEnd = action.recurrenceEnd;
        }
        const res = await fetch("/api/events", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(eventBody),
        });
        success = res.ok;
        if (!success) errorMessage = await extractError(res);
      } else if (action.type === "water") {
        const res = await fetch("/api/water", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ milliliters: action.milliliters || 250 }),
        });
        success = res.ok;
        if (!success) errorMessage = await extractError(res);
      } else if (action.type === "check_in") {
        const res = await fetch("/api/day/check-in", { method: "POST" });
        success = res.ok;
        if (!success) errorMessage = await extractError(res);
      } else if (action.type === "check_out") {
        const res = await fetch("/api/day/check-out", { method: "POST" });
        success = res.ok;
        if (!success) errorMessage = await extractError(res);
      } else if (action.type === "toggle_habit") {
        const habitsRes = await fetch("/api/habits");
        const habits = await habitsRes.json();
        const target = ((action.habitName as string) || "").toLowerCase();
        const matched = habits.find(
          (h: { name: string }) => h.name.toLowerCase().includes(target) || target.includes(h.name.toLowerCase())
        );
        if (!matched) return { success: false, errorMessage: `Não encontrei o hábito "${action.habitName}".` };
        const toggleBody: Record<string, unknown> = { habitId: matched.id, action: "increment" };
        if (action.date) toggleBody.date = action.date;
        const res = await fetch("/api/completions/toggle", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(toggleBody),
        });
        success = res.ok;
        if (!success) errorMessage = await extractError(res);
      } else if (action.type === "complete_task") {
        const tasksRes = await fetch("/api/tasks");
        const tasks = await tasksRes.json();
        const target = ((action.taskTitle as string) || "").toLowerCase();
        const matched = (tasks as { id: string; title: string; completed: boolean }[]).find(
          (t) => !t.completed && (t.title.toLowerCase().includes(target) || target.includes(t.title.toLowerCase()))
        );
        if (!matched) return { success: false, errorMessage: `Não encontrei a tarefa "${action.taskTitle}" pendente.` };
        const res = await fetch(`/api/tasks/${matched.id}`, {
          method: "PUT",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ completed: true }),
        });
        success = res.ok;
        if (!success) errorMessage = await extractError(res);
      } else if (action.type === "edit_reminder") {
        const res0 = await fetch("/api/reminders");
        const allReminders = await res0.json() as { id: string; title: string; dueDate: string | null }[];
        const target = ((action.reminderTitle as string) || "").toLowerCase();
        const filterDate = action.dueDate as string | undefined;
        const pool = filterDate ? allReminders.filter((r) => r.dueDate === filterDate) : allReminders;
        const matchIn = pool.length > 0 ? pool : allReminders;
        const matched = matchIn.find(
          (r) => r.title.toLowerCase().includes(target) || target.includes(r.title.toLowerCase())
        );
        if (!matched) return { success: false, errorMessage: `Não encontrei o lembrete "${action.reminderTitle}".` };
        const body: Record<string, unknown> = {};
        if (action.title) body.title = action.title;
        if (action.dueDate) body.dueDate = action.dueDate;
        if (action.amount !== undefined && action.amount !== null) body.amount = action.amount;
        if (action.note !== undefined) body.note = action.note;
        const res = await fetch(`/api/reminders/${matched.id}`, {
          method: "PUT",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(body),
        });
        success = res.ok;
        if (!success) errorMessage = await extractError(res);
      } else if (action.type === "delete_reminder") {
        const res0 = await fetch("/api/reminders");
        const allReminders = await res0.json() as { id: string; title: string; dueDate: string | null }[];
        const target = ((action.reminderTitle as string) || "").toLowerCase();
        const filterDate = action.dueDate as string | undefined;
        const pool = filterDate ? allReminders.filter((r) => r.dueDate === filterDate) : allReminders;
        const matchIn = pool.length > 0 ? pool : allReminders;
        const matched = matchIn.find(
          (r) => r.title.toLowerCase().includes(target) || target.includes(r.title.toLowerCase())
        );
        if (!matched) return { success: false, errorMessage: `Não encontrei o lembrete "${action.reminderTitle}".` };
        const res = await fetch(`/api/reminders/${matched.id}`, { method: "DELETE" });
        success = res.ok;
        if (!success) errorMessage = await extractError(res);
      } else if (action.type === "resolve_reminder") {
        const res0 = await fetch("/api/reminders");
        const allReminders = await res0.json() as { id: string; title: string; resolved: boolean; dueDate: string | null }[];
        const target = ((action.reminderTitle as string) || "").toLowerCase();
        const filterDate = action.dueDate as string | undefined;
        const unresolvedReminders = allReminders.filter((r) => !r.resolved);
        const pool = filterDate ? unresolvedReminders.filter((r) => r.dueDate === filterDate) : unresolvedReminders;
        const matchIn = pool.length > 0 ? pool : unresolvedReminders;
        const matched = matchIn.find(
          (r) => r.title.toLowerCase().includes(target) || target.includes(r.title.toLowerCase())
        );
        if (!matched) return { success: false, errorMessage: `Não encontrei um lembrete pendente "${action.reminderTitle}".` };
        const res = await fetch(`/api/reminders/${matched.id}`, {
          method: "PUT",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ resolved: true }),
        });
        success = res.ok;
        if (!success) errorMessage = await extractError(res);
      } else if (action.type === "edit_task") {
        const res0 = await fetch("/api/tasks");
        const allTasks = await res0.json() as { id: string; title: string; date: string | null }[];
        const target = ((action.taskTitle as string) || "").toLowerCase();
        const filterDate = action.taskDate as string | undefined;
        const pool = filterDate ? allTasks.filter((t) => t.date === filterDate) : allTasks;
        const matchIn = pool.length > 0 ? pool : allTasks;
        const matched = matchIn.find(
          (t) => t.title.toLowerCase().includes(target) || target.includes(t.title.toLowerCase())
        );
        if (!matched) return { success: false, errorMessage: `Não encontrei a tarefa "${action.taskTitle}".` };
        const body: Record<string, unknown> = {};
        if (action.title) body.title = action.title;
        if (action.date) body.date = action.date;
        if (action.priority) body.priority = action.priority;
        if (action.time !== undefined) body.time = action.time;
        const res = await fetch(`/api/tasks/${matched.id}`, {
          method: "PUT",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(body),
        });
        success = res.ok;
        if (!success) errorMessage = await extractError(res);
      } else if (action.type === "delete_task") {
        const res0 = await fetch("/api/tasks");
        const allTasks = await res0.json() as { id: string; title: string; date: string | null }[];
        const target = ((action.taskTitle as string) || "").toLowerCase();
        const filterDate = action.taskDate as string | undefined;
        const pool = filterDate ? allTasks.filter((t) => t.date === filterDate) : allTasks;
        const matchIn = pool.length > 0 ? pool : allTasks;
        const matched = matchIn.find(
          (t) => t.title.toLowerCase().includes(target) || target.includes(t.title.toLowerCase())
        );
        if (!matched) return { success: false, errorMessage: `Não encontrei a tarefa "${action.taskTitle}".` };
        const res = await fetch(`/api/tasks/${matched.id}`, { method: "DELETE" });
        success = res.ok;
        if (!success) errorMessage = await extractError(res);
      } else if (action.type === "undo_task") {
        const res0 = await fetch("/api/tasks");
        const allTasks = await res0.json() as { id: string; title: string; completed: boolean; date: string | null }[];
        const target = ((action.taskTitle as string) || "").toLowerCase();
        const filterDate = action.taskDate as string | undefined;
        const completedTasks = allTasks.filter((t) => t.completed);
        const pool = filterDate ? completedTasks.filter((t) => t.date === filterDate) : completedTasks;
        const matchIn = pool.length > 0 ? pool : completedTasks;
        const matched = matchIn.find(
          (t) => t.title.toLowerCase().includes(target) || target.includes(t.title.toLowerCase())
        );
        if (!matched) return { success: false, errorMessage: `Não encontrei uma tarefa concluída "${action.taskTitle}".` };
        const res = await fetch(`/api/tasks/${matched.id}`, {
          method: "PUT",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ completed: false }),
        });
        success = res.ok;
        if (!success) errorMessage = await extractError(res);
      } else if (action.type === "edit_event") {
        const now = new Date();
        const evtStart = new Date(now.getFullYear(), now.getMonth() - 1, 1).toISOString().split("T")[0];
        const evtEnd = new Date(now.getFullYear() + 1, now.getMonth(), 0).toISOString().split("T")[0];
        const res0 = await fetch(`/api/events?startDate=${evtStart}&endDate=${evtEnd}`);
        const allEvents = await res0.json() as { id: string; title: string; startDate: string; startTime: string; endTime: string; allDay: boolean; color: string; category: string; description: string | null; recurrence: string | null; recurrenceEnd: string | null }[];
        const target = ((action.eventTitle as string) || "").toLowerCase();
        const filterDate = action.eventDate as string | undefined;
        const pool = filterDate ? allEvents.filter((e) => e.startDate === filterDate) : allEvents;
        const matchIn = pool.length > 0 ? pool : allEvents;
        const matched = matchIn.find(
          (e) => e.title.toLowerCase().includes(target) || target.includes(e.title.toLowerCase())
        );
        if (!matched) return { success: false, errorMessage: `Não encontrei o evento "${action.eventTitle}".` };
        // Only include fields that are explicitly being changed — don't overwrite startDate
        // unless the user specifically asked to change the date
        const body: Record<string, unknown> = {
          title: (action.title as string) || matched.title,
          startDate: matched.startDate, // Preserve original date by default
          startTime: (action.startTime as string) || matched.startTime,
          endDate: matched.startDate, // Keep in sync with startDate
          endTime: (action.endTime as string) || matched.endTime,
          allDay: action.startTime ? false : matched.allDay,
          color: matched.color,
          category: (action.category as string) || matched.category,
          description: action.description !== undefined ? action.description : matched.description,
        };
        // Only change startDate/endDate if explicitly provided in action
        if (action.startDate) {
          body.startDate = action.startDate;
          body.endDate = action.startDate;
        }
        // Preserve or update recurrence — only update if explicitly provided in action
        if ("recurrence" in action) {
          body.recurrence = action.recurrence || null;
        } else {
          body.recurrence = matched.recurrence;
        }
        // Only set recurrenceEnd if explicitly provided in action
        if (action.recurrenceEnd) {
          body.recurrenceEnd = action.recurrenceEnd;
        } else if (matched.recurrenceEnd) {
          body.recurrenceEnd = matched.recurrenceEnd;
        }
        const res = await fetch(`/api/events/${matched.id}`, {
          method: "PUT",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(body),
        });
        success = res.ok;
        if (!success) errorMessage = await extractError(res);
      } else if (action.type === "delete_event") {
        const now = new Date();
        const evtStart = new Date(now.getFullYear(), now.getMonth() - 1, 1).toISOString().split("T")[0];
        const evtEnd = new Date(now.getFullYear() + 1, now.getMonth(), 0).toISOString().split("T")[0];
        const res0 = await fetch(`/api/events?startDate=${evtStart}&endDate=${evtEnd}`);
        const allEvents = await res0.json() as { id: string; title: string; startDate: string }[];
        const target = ((action.eventTitle as string) || "").toLowerCase();
        const filterDate = action.eventDate as string | undefined;
        const pool = filterDate ? allEvents.filter((e) => e.startDate === filterDate) : allEvents;
        const matchIn = pool.length > 0 ? pool : allEvents;
        const matched = matchIn.find(
          (e) => e.title.toLowerCase().includes(target) || target.includes(e.title.toLowerCase())
        );
        if (!matched) return { success: false, errorMessage: `Não encontrei o evento "${action.eventTitle}".` };
        const res = await fetch(`/api/events/${matched.id}`, { method: "DELETE" });
        success = res.ok;
        if (!success) errorMessage = await extractError(res);
      } else if (action.type === "edit_habit") {
        const res0 = await fetch("/api/habits");
        const habits = await res0.json();
        const target = ((action.habitName as string) || "").toLowerCase();
        const matched = (habits as { id: string; name: string }[]).find(
          (h) => h.name.toLowerCase().includes(target) || target.includes(h.name.toLowerCase())
        );
        if (!matched) return { success: false, errorMessage: `Não encontrei o hábito "${action.habitName}".` };
        const body: Record<string, unknown> = {};
        if (action.name) body.name = action.name;
        if (action.icon) body.icon = action.icon;
        if (action.dailyFrequency) body.dailyFrequency = action.dailyFrequency;
        if (action.monthlyGoal) body.monthlyGoal = action.monthlyGoal;
        if (action.time !== undefined) body.time = action.time;
        if (action.category) body.category = action.category;
        const res = await fetch(`/api/habits/${matched.id}`, {
          method: "PUT",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(body),
        });
        success = res.ok;
        if (!success) errorMessage = await extractError(res);
      } else if (action.type === "delete_habit") {
        const res0 = await fetch("/api/habits");
        const habits = await res0.json();
        const target = ((action.habitName as string) || "").toLowerCase();
        const matched = (habits as { id: string; name: string }[]).find(
          (h) => h.name.toLowerCase().includes(target) || target.includes(h.name.toLowerCase())
        );
        if (!matched) return { success: false, errorMessage: `Não encontrei o hábito "${action.habitName}".` };
        const res = await fetch(`/api/habits/${matched.id}`, { method: "DELETE" });
        success = res.ok;
        if (!success) errorMessage = await extractError(res);
      } else if (action.type === "undo_habit") {
        const res0 = await fetch("/api/habits");
        const habits = await res0.json();
        const target = ((action.habitName as string) || "").toLowerCase();
        const matched = (habits as { id: string; name: string }[]).find(
          (h) => h.name.toLowerCase().includes(target) || target.includes(h.name.toLowerCase())
        );
        if (!matched) return { success: false, errorMessage: `Não encontrei o hábito "${action.habitName}".` };
        const undoBody: Record<string, unknown> = { habitId: matched.id, action: "undo" };
        if (action.date) undoBody.date = action.date;
        const res = await fetch("/api/completions/toggle", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(undoBody),
        });
        success = res.ok;
        if (!success) errorMessage = await extractError(res);
      } else if (action.type === "delete_transaction") {
        const res0 = await fetch("/api/transactions");
        const transactions = await res0.json();
        const target = ((action.transactionNote as string) || "").toLowerCase();
        const amount = action.transactionAmount ? Number(action.transactionAmount) : null;
        let matched = target
          ? (transactions as { id: string; note: string | null; amount: number }[]).find(
              (t) => t.note && (t.note.toLowerCase().includes(target) || target.includes(t.note.toLowerCase()))
            )
          : undefined;
        if (!matched && amount) {
          matched = (transactions as { id: string; note: string | null; amount: number }[]).find(
            (t) => t.amount === amount
          );
        }
        if (!matched) return { success: false, errorMessage: "Não encontrei essa transação." };
        const res = await fetch(`/api/transactions/${matched.id}`, { method: "DELETE" });
        success = res.ok;
        if (!success) errorMessage = await extractError(res);
      } else if (action.type === "edit_transaction") {
        const res0 = await fetch("/api/transactions");
        const transactions = await res0.json();
        const target = ((action.transactionNote as string) || "").toLowerCase();
        const amount = action.transactionAmount ? Number(action.transactionAmount) : null;
        let matched = target
          ? (transactions as { id: string; note: string | null; amount: number; type: string; date: string; categoryId: string }[]).find(
              (t) => t.note && (t.note.toLowerCase().includes(target) || target.includes(t.note.toLowerCase()))
            )
          : undefined;
        if (!matched && amount) {
          matched = (transactions as { id: string; note: string | null; amount: number; type: string; date: string; categoryId: string }[]).find(
            (t) => t.amount === amount
          );
        }
        if (!matched) return { success: false, errorMessage: "Não encontrei essa transação." };
        const body: Record<string, unknown> = {};
        if (action.newAmount) body.amount = Number(action.newAmount);
        if (action.newNote) body.note = action.newNote;
        const res = await fetch(`/api/transactions/${matched.id}`, {
          method: "PUT",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(body),
        });
        success = res.ok;
        if (!success) errorMessage = await extractError(res);
      } else if (action.type === "delete_meal") {
        const res0 = await fetch("/api/meals");
        const meals = await res0.json();
        const mealType = action.mealType as string;
        const matched = (meals as { id: string; type: string }[]).find(
          (m) => m.type === mealType
        );
        if (!matched) return { success: false, errorMessage: "Não encontrei essa refeição registrada hoje." };
        const res = await fetch(`/api/meals/${matched.id}`, { method: "DELETE" });
        success = res.ok;
        if (!success) errorMessage = await extractError(res);
      } else if (action.type === "undo_water") {
        const ml = Number(action.milliliters) || 250;
        const res = await fetch(`/api/water?milliliters=${ml}`, { method: "DELETE" });
        success = res.ok;
        if (!success) errorMessage = await extractError(res);
      } else if (action.type === "undo_checkin") {
        const res = await fetch("/api/day/undo-checkin", { method: "POST" });
        success = res.ok;
        if (!success) errorMessage = await extractError(res);
      } else if (action.type === "undo_checkout") {
        const res = await fetch("/api/day/undo-checkout", { method: "POST" });
        success = res.ok;
        if (!success) errorMessage = await extractError(res);
      } else if (action.type === "select_character") {
        // Fetch owned characters to find by name
        const shopRes = await fetch("/api/shop");
        const shop = await shopRes.json();
        const target = ((action.characterName as string) || "").toLowerCase();
        const owned = (shop.characters as { id: string; name: string; owned: boolean }[]).filter((c) => c.owned);
        const matched = owned.find(
          (c) => c.name.toLowerCase().includes(target) || target.includes(c.name.toLowerCase())
        );
        if (!matched) return { success: false, errorMessage: `Não encontrei o personagem "${action.characterName}" nos seus personagens.` };
        const res = await fetch("/api/room/select", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ characterId: matched.id }),
        });
        success = res.ok;
        if (!success) errorMessage = await extractError(res);
      } else if (action.type === "select_room") {
        // Fetch owned rooms to find by name
        const invRes = await fetch("/api/room/inventory");
        const inv = await invRes.json();
        const target = ((action.roomName as string) || "").toLowerCase();
        const matched = (inv.inventory as { id: string; name: string }[]).find(
          (r) => r.name.toLowerCase().includes(target) || target.includes(r.name.toLowerCase())
        );
        if (!matched) return { success: false, errorMessage: `Não encontrei o quarto "${action.roomName}" no seu inventário.` };
        const res = await fetch("/api/room/select", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ templateId: matched.id }),
        });
        success = res.ok;
        if (!success) errorMessage = await extractError(res);
      } else if (action.type === "edit_meal") {
        const res0 = await fetch("/api/meals");
        const meals = await res0.json();
        const mealType = action.mealType as string;
        const matched = (meals as { id: string; type: string }[]).find(
          (m) => m.type === mealType
        );
        if (!matched) return { success: false, errorMessage: "Não encontrei essa refeição registrada hoje." };
        const body: Record<string, unknown> = {};
        if (action.description) body.note = action.description;
        if (action.quality) body.quality = action.quality;
        const res = await fetch(`/api/meals/${matched.id}`, {
          method: "PUT",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(body),
        });
        success = res.ok;
        if (!success) errorMessage = await extractError(res);
      } else if (action.type === "admin_todo") {
        const res = await fetch("/api/admin/todos", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            title: action.title,
            category: action.category || "feature",
            priority: action.priority || "medium",
          }),
        });
        success = res.ok;
        if (!success) errorMessage = await extractError(res);
      } else if (action.type === "list_today") {
        // list_today on web: navigate to the relevant page so the user can see the data
        const filterPageMap: Record<string, string> = {
          tasks: "/",
          habits: "/",
          all: "/",
          events: "/agenda",
          water: "/",
        };
        const filter = (action.filter as string) || "all";
        const path = filterPageMap[filter] || "/";
        routerRef.current.push(path);
        success = true;
      }

      if (success) {
        window.dispatchEvent(new CustomEvent("voice-action-complete", { detail: { type: action.type } }));
      }
      return { success, errorMessage };
    } catch (err) {
      return { success: false, errorMessage: err instanceof Error ? err.message : undefined };
    }
  }, []);

  // --- Process text command via GPT + TTS ---
  // Handles all intelligence: classifies, executes all actions immediately, plays TTS
  const processTextCommand = useCallback(async (text: string) => {
    const t0 = performance.now();
    console.log("[VoiceFab] processTextCommand, text:", text);
    setFabState("processing");

    try {
      const voice = typeof window !== "undefined"
        ? localStorage.getItem("lumeon-tts-voice") || "nova"
        : "nova";

      // ── Fetch with 20s timeout (AbortController) ──
      const controller = new AbortController();
      const fetchTimeout = setTimeout(() => controller.abort(), 20_000);

      let res: Response;
      try {
        if (text === "__AUDIO_BLOB__" && (window as any).__lumeon_voice_blob) {
          // Send audio blob to Whisper for transcription
          const audioBlob = (window as any).__lumeon_voice_blob as Blob;
          delete (window as any).__lumeon_voice_blob;

          const formData = new FormData();
          formData.append("audio", audioBlob, "audio.webm");
          formData.append("voice", voice);

          res = await fetch("/api/voice/process", {
            method: "POST",
            body: formData,
            signal: controller.signal,
          });
        } else {
          // Text from wake word or fallback SpeechRecognition
          res = await fetch("/api/voice/process", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ text, voice }),
            signal: controller.signal,
          });
        }
      } finally {
        clearTimeout(fetchTimeout);
      }
      const tApi = performance.now();
      console.log(`[Timing] API response: ${Math.round(tApi - t0)}ms`);

      // Handle rate limit (daily or burst)
      if (res.status === 429) {
        const errBody = await res.json().catch(() => ({ error: "Limite atingido" }));
        const msg = errBody.limitReached
          ? "Você atingiu o limite diário de comandos de voz. Tente novamente amanhã."
          : "Muitas requisições. Aguarde alguns segundos.";
        setFabState("speaking");
        speakRef.current(msg).catch(() => setFabState("idle"));
        return;
      }

      // Parse the response (either PCM audio with meta headers, or JSON)
      const responseContentType = res.headers.get("Content-Type") || "";
      let data: { ok: boolean; transcription?: string; actions?: VoiceAction[]; action?: VoiceAction; spokenResponse?: string };

      // ── Parse server timing breakdown if available ──
      const timingB64 = res.headers.get("X-Voice-Timing");
      if (timingB64) {
        try {
          const tb = atob(timingB64);
          const serverTiming = JSON.parse(tb);
          console.log(`[Timing] Server breakdown:`, serverTiming);
        } catch {}
      }

      if (responseContentType.includes("audio/pcm") || responseContentType.includes("audio/mpeg")) {
        const metaB64 = res.headers.get("X-Voice-Meta");
        if (!metaB64) {
          setFabState("speaking");
          speakRef.current("Desculpa, deu um erro. Tente novamente.").catch(() => setFabState("idle"));
          return;
        }
        // Decode base64 → binary → UTF-8 (atob alone corrupts multi-byte chars like ç, ã, õ)
        const binary = atob(metaB64);
        const bytes = new Uint8Array(binary.length);
        for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
        data = JSON.parse(new TextDecoder("utf-8").decode(bytes));
      } else {
        data = await res.json();
        if (!data.ok) {
          setFabState("speaking");
          speakRef.current("Desculpa, deu um erro. Tente novamente.").catch(() => setFabState("idle"));
          return;
        }
      }

      const actions = data.actions || (data.action ? [data.action] : []);
      const actionTypes = actions.map((a) => a.type);
      console.log("[VoiceFab] Actions:", actionTypes);

      // Execute all non-chat actions — parallelized (except check_in which must be first)
      const executableActions = actions.filter((a) => a.type !== "chat" && a.type !== "unknown");
      if (executableActions.length > 0) {
        setFabState("executing");
        const tExecStart = performance.now();

        // check_in must run before other actions (it's a prerequisite)
        const checkInAction = executableActions.find((a) => a.type === "check_in");
        const otherActions = executableActions.filter((a) => a.type !== "check_in");

        if (checkInAction) {
          const ciResult = await executeActionApi(checkInAction);
          if (!ciResult.success) {
            console.log(`[VoiceFab] check_in failed:`, ciResult.errorMessage);
          }
        }

        // Run remaining actions in parallel
        if (otherActions.length > 0) {
          const results = await Promise.all(
            otherActions.map((action) => executeActionApi(action))
          );
          results.forEach((result, i) => {
            if (!result.success) {
              console.log(`[VoiceFab] Action ${otherActions[i].type} failed:`, result.errorMessage);
            }
          });
        }

        console.log(`[Timing] Actions executed: ${Math.round(performance.now() - tExecStart)}ms (${executableActions.length} actions)`);
        // Dispatch event to refresh dashboard data without full page reload
        window.dispatchEvent(new Event("voice-action-complete-all"));
      }

      // Play TTS response (single path — never double-speak)
      setFabState("speaking");
      const tTTS = performance.now();
      console.log(`[Timing] Starting TTS playback: ${Math.round(tTTS - t0)}ms total`);

      if (responseContentType.includes("audio/pcm") && res.body) {
        speakStreamRef.current(res.body).catch((err) => {
          console.error("[VoiceFab] speakStream error:", err);
          // Fallback to text TTS if stream fails
          const textToSpeak = data.spokenResponse || "Pode repetir, por favor?";
          speakRef.current(textToSpeak);
        });
      } else {
        // JSON-only response or audio/mpeg — use text-to-speech fallback
        const textToSpeak = data.spokenResponse || "Pode repetir, por favor?";
        speakRef.current(textToSpeak).catch((err) => {
          console.error("[VoiceFab] speak error:", err);
          setFabState("idle");
        });
      }

      // Log full E2E timing
      console.log(`[Timing] E2E breakdown: api=${Math.round(tApi - t0)}ms exec=${executableActions.length > 0 ? Math.round(tTTS - tApi) + "ms" : "skip"} total=${Math.round(tTTS - t0)}ms`);
    } catch (err) {
      // Handle timeout specifically
      if (err instanceof DOMException && err.name === "AbortError") {
        console.error("[VoiceFab] Request timeout (15s)");
        setFabState("speaking");
        speakRef.current("O servidor demorou demais. Tente novamente.").catch(() => setFabState("idle"));
      } else {
        console.error("[VoiceFab] processTextCommand ERROR:", err);
        setFabState("speaking");
        speakRef.current("Erro de conexão. Tente novamente.").catch(() => setFabState("idle"));
      }
    }
  }, [executeActionApi]);

  const processTextCommandRef = useRef(processTextCommand);
  processTextCommandRef.current = processTextCommand;

  // --- Start listening for command via SpeechRecognition ---
  const startListening = useCallback(() => {
    console.log("[VoiceFab] startListening (SR)");
    cleanupMic();
    setFabState("recording");
    listenerRef.current = listenForSpeech(
      (text) => {
        listenerRef.current = null;
        processTextCommandRef.current(text);
      },
      () => {
        listenerRef.current = null;
        endConversation();
      },
    );
  }, [endConversation, cleanupMic]);

  // --- Listen for follow-up response ---
  const startListeningForResponse = useCallback(() => {
    console.log("[VoiceFab] startListeningForResponse (SR)");
    cleanupMic();
    setFabState("listening");
    listenerRef.current = listenForSpeech(
      (text) => {
        listenerRef.current = null;
        processTextCommandRef.current(text);
      },
      () => {
        listenerRef.current = null;
        endConversation();
      },
      { timeoutMs: 12000 },
    );
  }, [endConversation, cleanupMic]);

  // --- TTS finished — always listen for follow-up ---
  const handleTTSFinished = useCallback(() => {
    console.log("[VoiceFab] handleTTSFinished");
    startListeningForResponse();
  }, [startListeningForResponse]);

  handleTTSFinishedRef.current = handleTTSFinished;

  // --- Wake word ---
  const handleWakeWordDetected = useCallback((commandText?: string) => {
    console.log("[VoiceFab] Wake word detected! fabState:", fabState, "commandText:", commandText);
    if (fabState !== "idle") return;

    if (commandText && commandText.length >= 3) {
      // User said "Lu, <command>" all at once — send text directly
      console.log("[VoiceFab] Full command from SR, sending text directly");
      processTextCommandRef.current(commandText);
    } else {
      // User just said "Lu" — listen for command
      startListening();
    }
  }, [fabState, startListening]);

  const {
    enabled: wakeWordEnabled,
    status: wakeWordStatus,
    toggle: toggleWakeWord,
    isSupported: wakeWordSupported,
    resumeListening: resumeWakeWord,
  } = useWakeWord({
    onWakeWord: handleWakeWordDetected,
    paused: fabState !== "idle",
  });

  // Abre modal quando SR entra em estado de erro
  useEffect(() => {
    if (wakeWordEnabled && wakeWordStatus === "error") {
      const ios = /iPad|iPhone|iPod/.test(navigator.userAgent) ||
        (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
      // No iOS, erro mais comum é service-not-allowed (SR), não mic
      setPermErrorModal(ios ? "sr" : "mic");
    }
  }, [wakeWordStatus, wakeWordEnabled]);

  // No iOS, desbloqueia AudioContext + pede getUserMedia antes de ativar wake word
  const handleToggleWakeWord = useCallback(() => {
    // Unlock AudioContext durante o tap (necessário para TTS no iOS)
    try {
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const AC = window.AudioContext || (window as any).webkitAudioContext;
      if (AC) {
        const ctx = new AC() as AudioContext;
        const buf = ctx.createBuffer(1, 1, 22050);
        const src = ctx.createBufferSource();
        src.buffer = buf; src.connect(ctx.destination); src.start(0);
        setTimeout(() => ctx.close(), 500);
      }
    } catch {}

    // Pede getUserMedia primeiro no iOS para garantir permissão antes do SR
    const ios = /iPad|iPhone|iPod/.test(navigator.userAgent) ||
      (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
    if (ios && navigator.mediaDevices?.getUserMedia) {
      navigator.mediaDevices.getUserMedia({ audio: true })
        .then(stream => { stream.getTracks().forEach(t => t.stop()); toggleWakeWord(); })
        .catch(() => setPermErrorModal("mic"));
    } else {
      toggleWakeWord();
    }
  }, [toggleWakeWord]);

  useEffect(() => {
    if (fabState === "idle") {
      resumeWakeWord();
    }
  }, [fabState, resumeWakeWord]);

  const handleCancel = useCallback(() => {
    stopTTS();
    if (listenerRef.current) {
      listenerRef.current.cancel();
      listenerRef.current = null;
    }
    endConversation();
  }, [stopTTS, endConversation]);

  if (isPublic || !isSupported) return null;

  const isConversing = fabState !== "idle";
  // Map executing → processing visually (executing is too short to warrant its own state)
  const visualState = fabState === "executing" ? "processing" : fabState;

  return (
    <>
    {/* ── Modal de permissão negada ── */}
    {permErrorModal && (
      <div className="fixed inset-0 z-[200] flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm" onClick={() => setPermErrorModal(null)}>
        <div className="bg-[#0F172A] border border-slate-700/60 rounded-2xl p-6 max-w-sm w-full shadow-2xl" onClick={e => e.stopPropagation()}>
          <div className="flex items-center gap-3 mb-4">
            <div className="w-10 h-10 rounded-full bg-red-500/15 border border-red-500/30 flex items-center justify-center shrink-0">
              <MicOff className="w-5 h-5 text-red-400" />
            </div>
            <div>
              <p className="text-sm font-semibold text-white">
                {permErrorModal === "sr" ? t("permModal.titleSr") : t("permModal.titleMic")}
              </p>
              <p className="text-[11px] text-[#8A8F98]">{t("permModal.subtitle")}</p>
            </div>
          </div>

          {permErrorModal === "sr" ? (
            <div className="bg-slate-800/50 rounded-xl p-3 mb-4">
              <p className="text-[12px] text-[#8A8F98] leading-relaxed">
                {t("permModal.srInstructions")}<br/><br/>
                <span className="text-white font-medium">{t("permModal.srPath")}</span><br/>
                <span className="text-[#8A8F98]">{t("permModal.enableSafari")} </span><span className="text-white font-medium">{t("permModal.safari")}</span>
              </p>
            </div>
          ) : (
            <div className="bg-slate-800/50 rounded-xl p-3 mb-4">
              <p className="text-[12px] text-[#8A8F98] leading-relaxed">
                {t("permModal.micInstructions")}<br/><br/>
                <span className="text-white font-medium">{t("permModal.micPath")}</span><br/>
                <span className="text-[#8A8F98]">{t("permModal.enableSafari")} </span><span className="text-white font-medium">{t("permModal.safari")}</span>
              </p>
            </div>
          )}

          <button
            onClick={() => setPermErrorModal(null)}
            className="w-full py-2.5 rounded-xl bg-primary-600/20 border border-primary-500/30 text-primary-300 text-sm font-medium"
          >
            {t("permModal.gotIt")}
          </button>
        </div>
      </div>
    )}

    {/* ── Modal de Suporte ── */}
    {showSupportModal && (
      <div className="fixed inset-0 z-[60] flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm" onClick={() => setShowSupportModal(false)}>
        <div className="w-full max-w-sm bg-surface-card border border-zinc-800 rounded-2xl p-6 space-y-5 shadow-2xl" onClick={e => e.stopPropagation()}>
          <div className="text-center space-y-2">
            <div className="mx-auto w-12 h-12 rounded-full bg-primary-500/15 flex items-center justify-center">
              <MessageCircle className="w-6 h-6 text-primary-400" />
            </div>
            <h3 className="text-base font-semibold text-zinc-100">{t("support.title")}</h3>
            <p className="text-sm text-zinc-400 leading-relaxed">
              {t("support.description")}
            </p>
          </div>

          <a
            href="https://wa.me/5511940887781?text=Olá!%20Preciso%20de%20ajuda%20com%20o%20Lumeon%20🙏"
            target="_blank"
            rel="noopener noreferrer"
            className="flex items-center justify-center gap-2 w-full py-3 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white font-semibold text-sm transition-colors"
          >
            <MessageCircle className="w-4 h-4" />
            {t("support.whatsapp")}
          </a>

          <div className="flex items-center gap-3 p-3 rounded-xl bg-zinc-800/50 border border-zinc-700/40">
            <Phone className="w-4 h-4 text-zinc-400 shrink-0" />
            <p className="text-xs text-zinc-400 leading-relaxed">
              {t("support.urgentPrefix")} <span className="text-zinc-200 font-medium">{t("support.urgent")}</span>{t("support.urgentSuffix")}
            </p>
          </div>

          <button
            onClick={() => setShowSupportModal(false)}
            className="w-full py-2.5 rounded-xl bg-zinc-800/60 border border-zinc-700/50 text-sm text-zinc-400 hover:text-zinc-200 hover:border-zinc-600 transition-colors"
          >
            {tCommon("close")}
          </button>
        </div>
      </div>
    )}

    <div className="fixed bottom-24 lg:bottom-6 right-4 z-[45] flex flex-col items-center gap-2">
      {/* ── Botão de suporte ── */}
      <button
        onClick={() => setShowSupportModal(true)}
        title={t("fab.needHelp")}
        className="w-8 h-8 rounded-full bg-zinc-800/80 border border-zinc-700/60 flex items-center justify-center text-zinc-400 hover:text-primary-400 hover:border-primary-500/40 hover:bg-primary-500/10 transition-all duration-200"
      >
        <HelpCircle className="w-4 h-4" />
      </button>

      {/* ── Container: always rendered, animated in/out ── */}
      <div className="relative">
        {/* Cancel button — fades with orb */}
        <button
          onClick={handleCancel}
          className={cn(
            "absolute -top-1 -right-1 z-10 w-5 h-5 rounded-full bg-zinc-100 dark:bg-surface-elevated/90 border border-zinc-300 dark:border-zinc-700/60 flex items-center justify-center hover:bg-zinc-200 dark:hover:bg-zinc-700 transition-all duration-300",
            isConversing ? "opacity-100 scale-100" : "opacity-0 scale-0 pointer-events-none"
          )}
        >
          <X className="w-2.5 h-2.5 text-zinc-400" />
        </button>

        {/* ── Orb: scales in from the mic button position ── */}
        <div className={cn(
          "relative w-12 h-12 rounded-full flex items-center justify-center transition-all duration-[400ms] ease-out",
          isConversing ? "scale-100 opacity-100" : "scale-0 opacity-0 pointer-events-none",
          visualState === "recording" && "voice-orb-recording",
          visualState === "processing" && "voice-orb-processing",
          visualState === "speaking" && "voice-orb-speaking",
          visualState === "listening" && "voice-orb-listening",
        )}>
          {/* Outer glow ring */}
          <div className={cn(
            "absolute inset-0 rounded-full transition-all duration-500",
            visualState === "recording" && "voice-ring-recording",
            visualState === "processing" && "voice-ring-processing",
            visualState === "speaking" && "voice-ring-speaking",
            visualState === "listening" && "voice-ring-listening",
          )} />

          {/* Inner animation layers — all always mounted, opacity-controlled for crossfade */}

          {/* Recording: cyan audio waves */}
          <div className={cn(
            "absolute inset-0 flex items-center justify-center transition-opacity duration-300",
            visualState === "recording" ? "opacity-100" : "opacity-0 pointer-events-none"
          )}>
            <div className="voice-wave-container">
              <div className="voice-wave voice-wave-1" />
              <div className="voice-wave voice-wave-2" />
              <div className="voice-wave voice-wave-3" />
              <div className="voice-wave voice-wave-4" />
              <div className="voice-wave voice-wave-5" />
            </div>
          </div>

          {/* Processing: orbital dots */}
          <div className={cn(
            "absolute inset-0 flex items-center justify-center transition-opacity duration-300",
            visualState === "processing" ? "opacity-100" : "opacity-0 pointer-events-none"
          )}>
            <div className="voice-orbit-container">
              <div className="voice-orbit-dot voice-orbit-dot-1" />
              <div className="voice-orbit-dot voice-orbit-dot-2" />
              <div className="voice-orbit-dot voice-orbit-dot-3" />
            </div>
            <div className="absolute w-2 h-2 rounded-full bg-primary-400 voice-pulse-core" />
          </div>

          {/* Speaking: radial pulse rings */}
          <div className={cn(
            "absolute inset-0 flex items-center justify-center transition-opacity duration-300",
            visualState === "speaking" ? "opacity-100" : "opacity-0 pointer-events-none"
          )}>
            <div className="voice-speak-pulse voice-speak-pulse-1" />
            <div className="voice-speak-pulse voice-speak-pulse-2" />
            <div className="voice-speak-pulse voice-speak-pulse-3" />
            <div className="absolute w-3 h-3 rounded-full bg-primary-300 voice-speak-core" />
          </div>

          {/* Listening: expanding ripple rings */}
          <div className={cn(
            "absolute inset-0 flex items-center justify-center transition-opacity duration-300",
            visualState === "listening" ? "opacity-100" : "opacity-0 pointer-events-none"
          )}>
            <div className="voice-listen-ring voice-listen-ring-1" />
            <div className="voice-listen-ring voice-listen-ring-2" />
            <div className="w-2.5 h-2.5 rounded-full bg-emerald-400 voice-listen-core" />
          </div>
        </div>

        {/* ── Idle mic button: scales out when orb appears ── */}
        {wakeWordSupported && (
          <div className="absolute inset-0">
            <button
              onClick={isConversing ? undefined : () => { warmup(); handleToggleWakeWord(); }}
              className={cn(
                "absolute inset-0 w-12 h-12 rounded-full flex items-center justify-center transition-all duration-[400ms] ease-out",
                isConversing
                  ? "scale-0 opacity-0 pointer-events-none"
                  : "scale-100 opacity-100",
                !isConversing && (
                  wakeWordEnabled
                    ? wakeWordStatus === "listening"
                      ? "bg-emerald-500/15 border border-emerald-500/40 text-emerald-400 shadow-[0_0_12px_rgba(16,185,129,0.15)]"
                      : wakeWordStatus === "heard"
                      ? "bg-primary-500/20 border border-primary-400/60 text-primary-300 scale-110"
                      : wakeWordStatus === "error"
                      ? "bg-red-600/20 border border-red-500/40 text-red-400"
                      : "bg-primary-600/15 border border-primary-500/30 text-primary-400"
                    : "bg-zinc-100 dark:bg-zinc-800/80 border border-zinc-300 dark:border-zinc-700/50 text-zinc-500 hover:text-zinc-700 dark:hover:text-zinc-300 hover:border-zinc-400 dark:hover:border-zinc-600"
                )
              )}
              title={wakeWordEnabled ? t("fab.disableLu") : t("fab.enableLu")}
            >
              {wakeWordEnabled ? <Mic className="w-[18px] h-[18px]" /> : <MicOff className="w-[18px] h-[18px]" />}
              {/* Listening indicator dots */}
              {wakeWordEnabled && wakeWordStatus === "listening" && !isConversing && (
                <span className="absolute -bottom-0.5 left-1/2 -translate-x-1/2 flex gap-[3px]">
                  <span className="w-[3px] h-[3px] rounded-full bg-emerald-400/40 animate-breathe-1" />
                  <span className="w-[3px] h-[3px] rounded-full bg-emerald-400/40 animate-breathe-2" />
                  <span className="w-[3px] h-[3px] rounded-full bg-emerald-400/40 animate-breathe-3" />
                </span>
              )}
            </button>

            {/* Tooltip de erro — aparece acima do botão */}
            {wakeWordEnabled && wakeWordStatus === "error" && !isConversing && (
              <div className="absolute bottom-14 right-0 w-56 bg-[#0F172A] border border-red-500/30 rounded-xl p-3 shadow-xl z-50 pointer-events-none">
                <p className="text-[11px] font-semibold text-red-400 mb-1">{t("fab.errorTooltipTitle")}</p>
                <p className="text-[10px] text-[#8A8F98] leading-relaxed">
                  {t("fab.errorTooltipIos")}<br/>
                  <span className="text-white">{t("fab.errorTooltipPath")}</span>
                </p>
                {/* setinha */}
                <div className="absolute -bottom-1.5 right-4 w-3 h-3 bg-[#0F172A] border-r border-b border-red-500/30 rotate-45" />
              </div>
            )}
          </div>
        )}
      </div>
    </div>
    </>
  );
}
