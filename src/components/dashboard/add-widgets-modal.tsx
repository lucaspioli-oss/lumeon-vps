"use client";

import { useState } from "react";
import { useTranslations } from "next-intl";
import { X, Plus } from "lucide-react";
import { Button } from "@/components/ui/button";
import { type WidgetId, type ColumnType, WIDGET_METADATA } from "./widget-types";

interface AddWidgetsModalProps {
  hiddenWidgets: WidgetId[];
  onAdd: (widgetId: WidgetId, targetColumn: ColumnType) => void;
  onClose: () => void;
}

export function AddWidgetsModal({ hiddenWidgets, onAdd, onClose }: AddWidgetsModalProps) {
  const t = useTranslations("dashboard");
  const tc = useTranslations("common");
  const [selectedColumn, setSelectedColumn] = useState<ColumnType>("center");

  const handleAdd = (widgetId: WidgetId) => {
    onAdd(widgetId, selectedColumn);
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-sm">
      <div className="relative w-full max-w-lg lg:max-w-2xl bg-white dark:bg-surface-card border border-zinc-200 dark:border-zinc-800 rounded-2xl shadow-2xl max-h-[90vh] overflow-hidden flex flex-col">
        {/* Header */}
        <div className="flex items-center justify-between p-6 border-b border-zinc-200 dark:border-zinc-800">
          <div>
            <h2 className="text-2xl font-bold text-zinc-800 dark:text-zinc-100">{t("addWidgets.title")}</h2>
            <p className="text-sm text-zinc-400 mt-1">
              {t("addWidgets.subtitle")}
            </p>
          </div>
          <button
            onClick={onClose}
            className="p-2 rounded-lg hover:bg-zinc-100 dark:hover:bg-zinc-800 transition-colors"
            aria-label={t("addWidgets.closeAria")}
          >
            <X className="w-5 h-5 text-zinc-400" />
          </button>
        </div>

        {/* Content */}
        <div className="p-6">
          {hiddenWidgets.length === 0 ? (
            <div className="py-12 text-center">
              <div className="inline-flex items-center justify-center w-16 h-16 rounded-full bg-zinc-100 dark:bg-zinc-800 mb-4">
                <Plus className="w-8 h-8 text-zinc-500" />
              </div>
              <p className="text-zinc-400">{t("addWidgets.noHidden")}</p>
              <p className="text-sm text-zinc-500 mt-1">
                {t("addWidgets.allVisible")}
              </p>
            </div>
          ) : (
            <>
              {/* Seletor de Coluna */}
              <div className="mb-6">
                <label className="block text-sm font-medium text-zinc-700 dark:text-zinc-300 mb-2">
                  {t("addWidgets.addToColumn")}
                </label>
                <div className="flex gap-2">
                  <button
                    onClick={() => setSelectedColumn("left")}
                    className={`flex-1 px-4 py-2 rounded-lg font-medium transition-all ${
                      selectedColumn === "left"
                        ? "bg-primary-500 text-white shadow-lg shadow-primary-500/30"
                        : "bg-zinc-100 dark:bg-zinc-800 text-zinc-500 dark:text-zinc-400 hover:bg-zinc-200 dark:hover:bg-zinc-700"
                    }`}
                  >
                    {t("addWidgets.columnLeft")}
                  </button>
                  <button
                    onClick={() => setSelectedColumn("center")}
                    className={`flex-1 px-4 py-2 rounded-lg font-medium transition-all ${
                      selectedColumn === "center"
                        ? "bg-primary-500 text-white shadow-lg shadow-primary-500/30"
                        : "bg-zinc-100 dark:bg-zinc-800 text-zinc-500 dark:text-zinc-400 hover:bg-zinc-200 dark:hover:bg-zinc-700"
                    }`}
                  >
                    {t("addWidgets.columnCenter")}
                  </button>
                  <button
                    onClick={() => setSelectedColumn("right")}
                    className={`flex-1 px-4 py-2 rounded-lg font-medium transition-all ${
                      selectedColumn === "right"
                        ? "bg-primary-500 text-white shadow-lg shadow-primary-500/30"
                        : "bg-zinc-100 dark:bg-zinc-800 text-zinc-500 dark:text-zinc-400 hover:bg-zinc-200 dark:hover:bg-zinc-700"
                    }`}
                  >
                    {t("addWidgets.columnRight")}
                  </button>
                </div>
              </div>

              {/* Lista de Widgets Ocultos */}
              <div className="space-y-3 max-h-96 overflow-y-auto pr-2">
                {hiddenWidgets.map((widgetId) => {
                  return (
                    <div
                      key={widgetId}
                      className="flex items-center justify-between p-4 bg-zinc-50 dark:bg-zinc-800/50 border border-zinc-200 dark:border-zinc-700 rounded-lg hover:bg-zinc-100 dark:hover:bg-zinc-800 transition-colors"
                    >
                      <div className="flex-1">
                        <h3 className="font-semibold text-zinc-800 dark:text-zinc-100">{t(`widgets.${widgetId}.title`)}</h3>
                        <p className="text-sm text-zinc-400 mt-0.5">{t(`widgets.${widgetId}.description`)}</p>
                      </div>
                      <Button
                        onClick={() => handleAdd(widgetId)}
                        size="sm"
                        className="ml-4 gap-1.5"
                      >
                        <Plus className="w-4 h-4" />
                        {tc("add")}
                      </Button>
                    </div>
                  );
                })}
              </div>
            </>
          )}
        </div>

        {/* Footer */}
        <div className="flex items-center justify-end gap-3 p-6 border-t border-zinc-200 dark:border-zinc-800">
          <Button onClick={onClose} variant="secondary">
            {tc("close")}
          </Button>
        </div>
      </div>
    </div>
  );
}
