"use client";

import { useState } from "react";
import { X } from "lucide-react";
import { useTranslations } from "next-intl";
import { ACTIVITY_TYPE_LABELS } from "@/types/training";
import { DotSpinner } from "@/components/ui/dot-spinner";

interface ManualCardioFormProps {
  onClose: () => void;
  onSave: () => void;
}

export function ManualCardioForm({ onClose, onSave }: ManualCardioFormProps) {
  const t = useTranslations("training");
  const tCommon = useTranslations("common");
  const [activityType, setActivityType] = useState("run");
  const [date, setDate] = useState(new Date().toISOString().split("T")[0]);
  const [distanceKm, setDistanceKm] = useState("");
  const [durationMin, setDurationMin] = useState("");
  const [notes, setNotes] = useState("");
  const [saving, setSaving] = useState(false);

  const handleSubmit = async () => {
    if (!distanceKm && !durationMin) return;

    setSaving(true);
    try {
      const now = new Date();
      const durationSec = durationMin ? Math.round(parseFloat(durationMin) * 60) : undefined;
      const distanceMeters = distanceKm ? Math.round(parseFloat(distanceKm) * 1000) : undefined;

      const res = await fetch("/api/training/cardio", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          activityType,
          date,
          startedAt: now.toISOString(),
          durationSec,
          distanceMeters,
          notes: notes || undefined,
          status: "completed",
        }),
      });

      if (res.ok) {
        onSave();
      }
    } catch (err) {
      console.error("Failed to save cardio session:", err);
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center p-0 sm:p-4 bg-black/50 backdrop-blur-sm">
      <div className="bg-surface-card rounded-t-2xl sm:rounded-2xl p-6 w-full max-w-md border border-zinc-800 max-h-[85vh] overflow-y-auto">
        <div className="flex items-center justify-between mb-5">
          <h3 className="text-lg font-bold text-zinc-100">{t("cardio.form.title")}</h3>
          <button onClick={onClose} className="p-1.5 rounded-lg hover:bg-zinc-800 text-zinc-400">
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="space-y-4">
          {/* Activity Type */}
          <div>
            <label className="text-xs font-medium text-zinc-400 mb-1.5 block">{t("cardio.form.typeLabel")}</label>
            <div className="grid grid-cols-5 gap-1">
              {Object.keys(ACTIVITY_TYPE_LABELS).map((key) => (
                <button
                  key={key}
                  onClick={() => setActivityType(key)}
                  className={`py-2 rounded-lg text-xs font-medium transition-colors ${
                    activityType === key
                      ? "bg-primary-500/20 text-primary-400 border border-primary-500/30"
                      : "bg-zinc-900 text-zinc-500 border border-zinc-800 hover:text-zinc-300"
                  }`}
                >
                  {t(`activityTypes.${key}`)}
                </button>
              ))}
            </div>
          </div>

          {/* Date */}
          <div>
            <label className="text-xs font-medium text-zinc-400 mb-1.5 block">{t("cardio.form.dateLabel")}</label>
            <input
              type="date"
              value={date}
              onChange={(e) => setDate(e.target.value)}
              className="w-full px-3 py-2.5 rounded-xl bg-zinc-900 border border-zinc-800 text-zinc-200 text-sm focus:outline-none focus:ring-2 focus:ring-primary-500/50"
            />
          </div>

          {/* Distance */}
          <div>
            <label className="text-xs font-medium text-zinc-400 mb-1.5 block">{t("cardio.form.distanceLabel")}</label>
            <input
              type="number"
              step="0.1"
              min="0"
              placeholder={t("cardio.form.distancePlaceholder")}
              value={distanceKm}
              onChange={(e) => setDistanceKm(e.target.value)}
              className="w-full px-3 py-2.5 rounded-xl bg-zinc-900 border border-zinc-800 text-zinc-200 text-sm focus:outline-none focus:ring-2 focus:ring-primary-500/50"
            />
          </div>

          {/* Duration */}
          <div>
            <label className="text-xs font-medium text-zinc-400 mb-1.5 block">{t("cardio.form.durationLabel")}</label>
            <input
              type="number"
              step="1"
              min="0"
              placeholder={t("cardio.form.durationPlaceholder")}
              value={durationMin}
              onChange={(e) => setDurationMin(e.target.value)}
              className="w-full px-3 py-2.5 rounded-xl bg-zinc-900 border border-zinc-800 text-zinc-200 text-sm focus:outline-none focus:ring-2 focus:ring-primary-500/50"
            />
          </div>

          {/* Notes */}
          <div>
            <label className="text-xs font-medium text-zinc-400 mb-1.5 block">{t("cardio.form.notesLabel")}</label>
            <textarea
              placeholder={t("cardio.form.notesPlaceholder")}
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              rows={2}
              className="w-full px-3 py-2.5 rounded-xl bg-zinc-900 border border-zinc-800 text-zinc-200 text-sm focus:outline-none focus:ring-2 focus:ring-primary-500/50 resize-none"
            />
          </div>

          {/* Computed Pace */}
          {distanceKm && durationMin && parseFloat(distanceKm) > 0 && parseFloat(durationMin) > 0 && (
            <div className="bg-zinc-900/50 rounded-xl p-3 text-center">
              <p className="text-xs text-zinc-500 mb-1">{t("cardio.form.computedPace")}</p>
              <p className="text-lg font-bold text-primary-400">
                {(() => {
                  const totalSec = (parseFloat(durationMin) * 60) / parseFloat(distanceKm);
                  const min = Math.floor(totalSec / 60);
                  const sec = Math.round(totalSec % 60);
                  return `${min}:${String(sec).padStart(2, "0")} /km`;
                })()}
              </p>
            </div>
          )}

          {/* Submit */}
          <button
            onClick={handleSubmit}
            disabled={saving || (!distanceKm && !durationMin)}
            className="w-full py-3 rounded-xl bg-primary-500 text-white font-medium text-sm hover:bg-primary-600 disabled:opacity-50 disabled:cursor-not-allowed transition-colors flex items-center justify-center gap-2"
          >
            {saving ? (
              <>
                <DotSpinner size="sm" />
                {tCommon("saving")}
              </>
            ) : (
              tCommon("save")
            )}
          </button>
        </div>
      </div>
    </div>
  );
}
