"use client";

import { useState } from "react";
import { usePomodoro } from "@/contexts/pomodoro-context";
import { useWorkTimer } from "@/contexts/work-timer-context";
import { Play, Pause, X } from "lucide-react";
import { usePathname } from "next/navigation";
import { useTab } from "@/contexts/tab-context";
import { cn } from "@/lib/utils";

function formatTime(seconds: number): string {
  const m = Math.floor(seconds / 60);
  const s = seconds % 60;
  return `${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")}`;
}

function formatStopwatch(seconds: number): string {
  const h = Math.floor(seconds / 3600);
  const m = Math.floor((seconds % 3600) / 60);
  const s = seconds % 60;
  if (h > 0) {
    return `${String(h).padStart(2, "0")}:${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")}`;
  }
  return `${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")}`;
}

const dotColors = {
  work: "bg-red-400",
  shortBreak: "bg-emerald-400",
  longBreak: "bg-blue-400",
};

export function FloatingPomodoroWidget() {
  const pomodoro = usePomodoro();
  const workTimer = useWorkTimer();
  const pathname = usePathname();
  const { activeTab, setActiveTab } = useTab();

  const [pomodoroHidden, setPomodoroHidden] = useState(false);
  const [workTimerHidden, setWorkTimerHidden] = useState(false);

  const publicRoutes = ["/welcome", "/login", "/cadastro"];
  const isPublic = publicRoutes.includes(pathname);
  const isToolsPage = activeTab === "tools";

  // Determine which timer(s) are active
  const pomodoroActive = pomodoro.status !== "idle";
  const workTimerActive = workTimer.mode !== "idle";

  // Re-show when timer resets to idle then starts again
  const showPomodoro = pomodoroActive && !pomodoroHidden;
  const showWorkTimer = workTimerActive && !workTimerHidden;

  // Reset hidden state when timer becomes inactive
  if (!pomodoroActive && pomodoroHidden) setPomodoroHidden(false);
  if (!workTimerActive && workTimerHidden) setWorkTimerHidden(false);

  if (isPublic || isToolsPage || (!showPomodoro && !showWorkTimer)) return null;

  const pomodoroRunning = pomodoro.status === "running";
  const isWork = workTimer.mode === "work";
  const isRest = workTimer.mode === "rest";

  return (
    <div className="fixed bottom-24 lg:bottom-20 right-4 z-[45] flex flex-col gap-2 animate-slide-in-right">
      {/* Pomodoro widget */}
      {showPomodoro && (
        <div
          className={cn(
            "flex items-center gap-2 px-3.5 py-2 rounded-full",
            "bg-surface-card/95 border backdrop-blur-sm shadow-lg",
            pomodoroRunning
              ? "border-primary-500/40 glow-pulse-subtle"
              : "border-zinc-700 opacity-80"
          )}
        >
          <div
            className={cn(
              "w-2 h-2 rounded-full flex-shrink-0",
              dotColors[pomodoro.phase],
              pomodoroRunning && "animate-pulse"
            )}
          />
          <button
            onClick={() => setActiveTab("tools")}
            className="text-sm font-mono tabular-nums text-zinc-700 dark:text-zinc-200 hover:text-zinc-900 dark:hover:text-white transition-colors"
          >
            {formatTime(pomodoro.timeRemaining)}
          </button>
          <button
            onClick={pomodoroRunning ? pomodoro.pause : pomodoro.resume}
            className="p-1 rounded-full text-zinc-400 hover:text-zinc-700 dark:hover:text-zinc-200 transition-colors"
          >
            {pomodoroRunning ? (
              <Pause className="w-3.5 h-3.5" />
            ) : (
              <Play className="w-3.5 h-3.5 ml-0.5" />
            )}
          </button>
          <button
            onClick={() => setPomodoroHidden(true)}
            className="p-1 -mr-1 rounded-full text-zinc-500 hover:text-zinc-700 dark:hover:text-zinc-200 transition-colors"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {/* Work Timer widget */}
      {showWorkTimer && (
        <div
          className={cn(
            "flex items-center gap-2 px-3.5 py-2 rounded-full",
            "bg-surface-card/95 border backdrop-blur-sm shadow-lg",
            isWork
              ? "border-green-500/40"
              : "border-blue-500/40 opacity-90"
          )}
          style={isWork
            ? { boxShadow: "0 0 12px rgba(34, 197, 94, 0.15)" }
            : { boxShadow: "0 0 12px rgba(59, 130, 246, 0.15)" }
          }
        >
          <div
            className={cn(
              "w-2 h-2 rounded-full flex-shrink-0",
              isWork ? "bg-green-400" : "bg-blue-400",
              "animate-pulse"
            )}
          />
          <button
            onClick={() => setActiveTab("tools")}
            className="text-sm font-mono tabular-nums text-zinc-700 dark:text-zinc-200 hover:text-zinc-900 dark:hover:text-white transition-colors"
          >
            {formatStopwatch(isWork ? workTimer.workElapsed : workTimer.restElapsed)}
          </button>
          <button
            onClick={isWork ? workTimer.pauseWork : workTimer.resumeWork}
            className="p-1 rounded-full text-zinc-400 hover:text-zinc-700 dark:hover:text-zinc-200 transition-colors"
          >
            {isWork ? (
              <Pause className="w-3.5 h-3.5" />
            ) : (
              <Play className="w-3.5 h-3.5 ml-0.5" />
            )}
          </button>
          <button
            onClick={() => setWorkTimerHidden(true)}
            className="p-1 -mr-1 rounded-full text-zinc-500 hover:text-zinc-700 dark:hover:text-zinc-200 transition-colors"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}
    </div>
  );
}
