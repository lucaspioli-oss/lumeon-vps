"use client";

import { useState, useCallback } from "react";
import { useTranslations } from "next-intl";
import { Mic, Square } from "lucide-react";
import { useVoiceInput } from "@/hooks/use-voice-input";
import { cn } from "@/lib/utils";
import { DotSpinner } from "@/components/ui/dot-spinner";

interface MicButtonProps {
  onTranscription: (text: string) => void;
  disabled?: boolean;
  className?: string;
}

export function MicButton({ onTranscription, disabled, className }: MicButtonProps) {
  const t = useTranslations("voice");
  const [processing, setProcessing] = useState(false);

  const handleRecordingComplete = useCallback(
    async (blob: Blob) => {
      setProcessing(true);
      try {
        const formData = new FormData();
        formData.append("audio", blob, "audio.webm");

        const res = await fetch("/api/voice/transcribe", {
          method: "POST",
          body: formData,
        });
        const data = await res.json();
        if (data.ok && data.text) {
          onTranscription(data.text);
        }
      } catch (err) {
        console.error("Transcription error:", err);
      } finally {
        setProcessing(false);
      }
    },
    [onTranscription]
  );

  const { state, startRecording, stopRecording, isSupported } = useVoiceInput({
    maxDurationMs: 15000,
    onRecordingComplete: handleRecordingComplete,
  });

  if (!isSupported) return null;

  const isRecording = state === "recording";
  const isBusy = processing || state === "requesting";

  const handleClick = () => {
    if (disabled || isBusy) return;
    if (isRecording) {
      stopRecording();
    } else {
      startRecording();
    }
  };

  return (
    <button
      type="button"
      onClick={handleClick}
      disabled={disabled || isBusy}
      className={cn(
        "p-2 rounded-xl border transition-all flex-shrink-0",
        isRecording
          ? "border-red-500/50 text-red-400 bg-red-500/10 animate-pulse"
          : "border-zinc-700 text-zinc-400 hover:text-primary-400 hover:border-primary-500/50",
        (disabled || isBusy) && "opacity-40 cursor-not-allowed",
        className
      )}
      title={isRecording ? t("mic.stop") : t("mic.dictate")}
    >
      {isBusy ? (
        <DotSpinner size="sm" />
      ) : isRecording ? (
        <Square className="w-4 h-4" />
      ) : (
        <Mic className="w-4 h-4" />
      )}
    </button>
  );
}
