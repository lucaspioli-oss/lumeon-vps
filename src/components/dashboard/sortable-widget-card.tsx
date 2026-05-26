"use client";

import { useSortable } from "@dnd-kit/sortable";
import { CSS } from "@dnd-kit/utilities";
import { useTranslations } from "next-intl";
import { GripVertical, X } from "lucide-react";
import { cn } from "@/lib/utils";
import type { WidgetId } from "./widget-types";

interface SortableWidgetCardProps {
  id: WidgetId;
  children: React.ReactNode;
  isEditMode: boolean;
  onRemove?: (id: WidgetId) => void;
  className?: string;
}

export function SortableWidgetCard({
  id,
  children,
  isEditMode,
  onRemove,
  className,
}: SortableWidgetCardProps) {
  const t = useTranslations("dashboard");
  const {
    attributes,
    listeners,
    setNodeRef,
    transform,
    transition,
    isDragging,
  } = useSortable({ id, disabled: !isEditMode });

  const style: React.CSSProperties = {
    transform: CSS.Transform.toString(transform),
    transition,
  };

  const handleRemove = (e: React.MouseEvent) => {
    e.stopPropagation();
    if (onRemove && confirm(t("sortableCard.removeConfirm"))) {
      onRemove(id);
    }
  };

  return (
    <div
      ref={setNodeRef}
      style={style}
      data-widget-id={id}
      className={cn(
        "relative transition-all",
        isDragging && "z-50 opacity-90",
        isEditMode &&
          "outline outline-2 outline-primary-500/30 outline-offset-2",
        className
      )}
    >
      {/* Drag Handle - Only visible in edit mode */}
      {isEditMode && (
        <div
          {...attributes}
          {...listeners}
          className={cn(
            "absolute -top-2 left-1/2 -translate-x-1/2 z-10",
            "flex items-center gap-1 px-3 py-1.5 rounded-full",
            "bg-primary-500 text-white shadow-lg",
            "cursor-grab active:cursor-grabbing",
            "hover:bg-primary-600 transition-colors"
          )}
          aria-label={t("sortableCard.dragAria")}
        >
          <GripVertical className="w-4 h-4" />
          <span className="text-xs font-medium">{t("sortableCard.drag")}</span>
        </div>
      )}

      {/* Remove Button - Only visible in edit mode */}
      {isEditMode && onRemove && (
        <button
          onClick={handleRemove}
          className={cn(
            "absolute -top-2 -right-2 z-10",
            "flex items-center justify-center w-7 h-7 rounded-full",
            "bg-red-500 text-white shadow-lg",
            "hover:bg-red-600 transition-colors",
            "pointer-events-auto"
          )}
          aria-label={t("sortableCard.removeAria")}
        >
          <X className="w-4 h-4" />
        </button>
      )}

      {/* Widget Content */}
      <div className={cn(isEditMode && "pointer-events-none")}>
        {children}
      </div>
    </div>
  );
}
