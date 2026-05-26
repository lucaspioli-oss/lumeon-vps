"use client";

import { useState, useEffect, useCallback, useRef } from "react";
import {
  DndContext,
  closestCorners,
  KeyboardSensor,
  PointerSensor,
  useSensor,
  useSensors,
  DragEndEvent,
  DragStartEvent,
  DragOverEvent,
  DragOverlay,
  defaultDropAnimationSideEffects,
  pointerWithin,
  useDroppable,
  CollisionDetection,
  MeasuringStrategy,
} from "@dnd-kit/core";
import {
  arrayMove,
  SortableContext,
  sortableKeyboardCoordinates,
  verticalListSortingStrategy,
  useSortable,
} from "@dnd-kit/sortable";
import { CSS } from "@dnd-kit/utilities";
import { Button } from "@/components/ui/button";
import { Edit3, Check, RotateCcw, GripVertical, X, Plus } from "lucide-react";
import { cn } from "@/lib/utils";

// ────────────────────────────────────────────
// Types
// ────────────────────────────────────────────

type ColumnId = "left" | "right";

interface ColumnLayout {
  left: string[];
  right: string[];
  hidden?: string[];
}

export interface PageGridSection {
  id: string;
  title: string;
  description?: string;
}

interface SortablePageGridProps {
  storageKey: string;
  defaultLeft: PageGridSection[];
  defaultRight: PageGridSection[];
  children: Record<string, React.ReactNode>;
  leftColSpan?: string;
  rightColSpan?: string;
  /** Quando fornecido, o modo de edição é controlado pelo parent (botão único
   *  "Personalizar" da página). Usado junto com `hideToggle`. */
  externalEditMode?: boolean;
  /** Esconde o botão interno Editar/Salvar (o parent controla via externalEditMode). */
  hideToggle?: boolean;
}

// ────────────────────────────────────────────
// Helpers
// ────────────────────────────────────────────

function loadLayout(storageKey: string, defaultLeft: string[], defaultRight: string[]): ColumnLayout {
  if (typeof window === "undefined") return { left: defaultLeft, right: defaultRight, hidden: [] };
  try {
    const raw = localStorage.getItem(storageKey);
    if (raw) {
      const saved = JSON.parse(raw) as ColumnLayout;
      if (!saved.hidden) saved.hidden = [];
      // Validate: ensure all default sections exist somewhere
      const allSaved = [...saved.left, ...saved.right, ...saved.hidden];
      const allDefault = [...defaultLeft, ...defaultRight];
      const missing = allDefault.filter((id) => !allSaved.includes(id));
      if (missing.length > 0) {
        // Add missing sections to their default column
        for (const id of missing) {
          if (defaultLeft.includes(id)) saved.left.push(id);
          else saved.right.push(id);
        }
      }
      // Remove sections that no longer exist
      saved.left = saved.left.filter((id) => allDefault.includes(id));
      saved.right = saved.right.filter((id) => allDefault.includes(id));
      saved.hidden = saved.hidden.filter((id) => allDefault.includes(id));
      return saved;
    }
  } catch { /* ignore */ }
  return { left: defaultLeft, right: defaultRight, hidden: [] };
}

function saveLayout(storageKey: string, layout: ColumnLayout) {
  if (typeof window === "undefined") return;
  try {
    localStorage.setItem(storageKey, JSON.stringify(layout));
  } catch { /* ignore */ }

  // Persist to database (fire-and-forget)
  fetch("/api/settings", {
    method: "PUT",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ pageLayouts: { [storageKey]: layout } }),
  }).catch(() => {});
}

async function loadLayoutFromApi(storageKey: string): Promise<ColumnLayout | null> {
  try {
    const res = await fetch("/api/settings");
    if (!res.ok) return null;
    const settings = await res.json();
    const layouts = settings.pageLayouts as Record<string, ColumnLayout> | null;
    if (layouts && layouts[storageKey]) return layouts[storageKey];
  } catch { /* ignore */ }
  return null;
}

function findContainer(layout: ColumnLayout, itemId: string): ColumnId | null {
  if (layout.left.includes(itemId)) return "left";
  if (layout.right.includes(itemId)) return "right";
  return null;
}

// ────────────────────────────────────────────
// DroppableColumn
// ────────────────────────────────────────────

function DroppableColumn({
  id,
  children,
  isEditMode,
  isActive,
}: {
  id: ColumnId;
  children: React.ReactNode;
  isEditMode: boolean;
  isActive: boolean;
}) {
  const { setNodeRef, isOver } = useDroppable({ id });

  return (
    <div
      ref={setNodeRef}
      className={cn(
        "space-y-6 min-h-[200px] transition-all rounded-xl",
        isEditMode && isOver && isActive && "ring-4 ring-primary-500/50 bg-primary-500/5 p-2",
        isEditMode && isActive && !isOver && "ring-2 ring-primary-500/20 p-2",
      )}
    >
      {children}
    </div>
  );
}

// ────────────────────────────────────────────
// SortableItem
// ────────────────────────────────────────────

function SortableItem({
  id,
  children,
  isEditMode,
  onRemove,
}: {
  id: string;
  children: React.ReactNode;
  isEditMode: boolean;
  onRemove?: (id: string) => void;
}) {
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

  return (
    <div
      ref={setNodeRef}
      style={style}
      data-widget-id={id}
      className={cn(
        "relative transition-all",
        isDragging && "z-50 opacity-50",
        isEditMode && "outline outline-2 outline-primary-500/30 outline-offset-2 rounded-2xl",
      )}
    >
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
          aria-label="Arrastar para reorganizar"
        >
          <GripVertical className="w-4 h-4" />
          <span className="text-xs font-medium">Arrastar</span>
        </div>
      )}

      {isEditMode && onRemove && (
        <button
          onClick={(e) => {
            e.stopPropagation();
            if (confirm("Deseja remover esta seção?")) onRemove(id);
          }}
          className={cn(
            "absolute -top-2 -right-2 z-10",
            "flex items-center justify-center w-7 h-7 rounded-full",
            "bg-red-500 text-white shadow-lg",
            "hover:bg-red-600 transition-colors"
          )}
        >
          <X className="w-4 h-4" />
        </button>
      )}

      <div className={cn(isEditMode && "pointer-events-none")}>
        {children}
      </div>
    </div>
  );
}

// ────────────────────────────────────────────
// Add Sections Modal
// ────────────────────────────────────────────

function AddGridSectionsModal({
  hiddenSections,
  allSections,
  onAdd,
  onClose,
}: {
  hiddenSections: string[];
  allSections: PageGridSection[];
  onAdd: (id: string) => void;
  onClose: () => void;
}) {
  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/50 backdrop-blur-sm"
      onClick={onClose}
    >
      <div
        className="bg-white dark:bg-surface-card rounded-2xl w-full max-w-md p-6 mx-4 animate-in fade-in zoom-in-95 duration-200"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between mb-4">
          <h2 className="text-lg font-bold text-zinc-900 dark:text-zinc-100">
            Adicionar Seções
          </h2>
          <button
            onClick={onClose}
            className="p-2 rounded-lg hover:bg-zinc-100 dark:hover:bg-zinc-800 transition-colors"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {hiddenSections.length === 0 ? (
          <p className="text-sm text-zinc-500 text-center py-8">
            Todas as seções estão visíveis
          </p>
        ) : (
          <div className="space-y-2">
            {hiddenSections.map((id) => {
              const section = allSections.find((s) => s.id === id);
              if (!section) return null;
              return (
                <div
                  key={id}
                  className="flex items-center justify-between p-3 bg-zinc-50 dark:bg-zinc-800/50 border border-zinc-200 dark:border-zinc-700 rounded-xl"
                >
                  <div>
                    <p className="font-medium text-sm text-zinc-900 dark:text-zinc-100">
                      {section.title}
                    </p>
                    {section.description && (
                      <p className="text-xs text-zinc-500">{section.description}</p>
                    )}
                  </div>
                  <Button size="sm" onClick={() => onAdd(id)} className="gap-1">
                    <Plus className="w-3 h-3" />
                    Adicionar
                  </Button>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}

// ────────────────────────────────────────────
// SortablePageGrid
// ────────────────────────────────────────────

export function SortablePageGrid({
  storageKey,
  defaultLeft,
  defaultRight,
  children,
  leftColSpan = "col-span-8",
  rightColSpan = "col-span-4",
  externalEditMode,
  hideToggle,
}: SortablePageGridProps) {
  const defaultLeftIds = defaultLeft.map((s) => s.id);
  const defaultRightIds = defaultRight.map((s) => s.id);
  const allSections = [...defaultLeft, ...defaultRight];

  const [layout, setLayout] = useState<ColumnLayout>({ left: defaultLeftIds, right: defaultRightIds, hidden: [] });
  const [internalEdit, setInternalEdit] = useState(false);
  const isEditMode = hideToggle ? !!externalEditMode : internalEdit;
  const [activeId, setActiveId] = useState<string | null>(null);
  const [activeRect, setActiveRect] = useState<{ width: number; height: number } | null>(null);
  const [showAddModal, setShowAddModal] = useState(false);

  const layoutRef = useRef(layout);

  // Sync ref
  useEffect(() => {
    layoutRef.current = layout;
  }, [layout]);

  // Re-sync when storageKey/defaults change (e.g. switching tabs)
  useEffect(() => {
    setLayout(loadLayout(storageKey, defaultLeftIds, defaultRightIds));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [storageKey]);

  // Background sync from database (like dashboard does)
  useEffect(() => {
    loadLayoutFromApi(storageKey).then((serverLayout) => {
      if (serverLayout) {
        // Validate: ensure all default sections exist
        if (!serverLayout.hidden) serverLayout.hidden = [];
        const allSaved = [...(serverLayout.left || []), ...(serverLayout.right || []), ...(serverLayout.hidden || [])];
        const allDefault = [...defaultLeftIds, ...defaultRightIds];
        const missing = allDefault.filter((id) => !allSaved.includes(id));
        for (const id of missing) {
          if (defaultLeftIds.includes(id)) serverLayout.left.push(id);
          else serverLayout.right.push(id);
        }
        serverLayout.left = serverLayout.left.filter((id: string) => allDefault.includes(id));
        serverLayout.right = serverLayout.right.filter((id: string) => allDefault.includes(id));
        serverLayout.hidden = serverLayout.hidden.filter((id: string) => allDefault.includes(id));

        setLayout(serverLayout);
        // Update localStorage cache
        try { localStorage.setItem(storageKey, JSON.stringify(serverLayout)); } catch {}
      }
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [storageKey]);

  const sensors = useSensors(
    useSensor(PointerSensor, {
      activationConstraint: { distance: 8 },
    }),
    useSensor(KeyboardSensor, {
      coordinateGetter: sortableKeyboardCoordinates,
    })
  );

  // Custom collision: prioritize items over containers
  const customCollision: CollisionDetection = useCallback((args) => {
    const pointerCollisions = pointerWithin(args);
    if (pointerCollisions.length > 0) {
      const items = pointerCollisions.filter(({ id }) => !["left", "right"].includes(id as string));
      const containers = pointerCollisions.filter(({ id }) => ["left", "right"].includes(id as string));
      if (items.length > 0) return [items[0]];
      if (containers.length > 0) return [containers[0]];
    }
    return closestCorners(args);
  }, []);

  const handleDragStart = (event: DragStartEvent) => {
    setActiveId(event.active.id as string);
    const { rect } = event.active;
    if (rect.current.translated) {
      setActiveRect({ width: rect.current.translated.width, height: rect.current.translated.height });
    }
  };

  const calculateInsertionIndex = useCallback(
    (columnId: ColumnId, pointerY: number): number => {
      const items = layout[columnId];
      if (!items || items.length === 0) return 0;
      for (let i = 0; i < items.length; i++) {
        const el = document.querySelector(`[data-widget-id="${items[i]}"]`);
        if (el) {
          const rect = el.getBoundingClientRect();
          if (pointerY < rect.top + rect.height / 2) return i;
        }
      }
      return items.length;
    },
    [layout]
  );

  const handleDragOver = (event: DragOverEvent) => {
    const { active, over, activatorEvent } = event;
    if (!over) return;

    const dragId = active.id as string;
    const overId = over.id as string;

    const activeColumn = findContainer(layout, dragId);
    if (!activeColumn) return;

    let overColumn: ColumnId | null = null;
    let overIsColumn = false;

    if (["left", "right"].includes(overId)) {
      overColumn = overId as ColumnId;
      overIsColumn = true;
    } else {
      overColumn = findContainer(layout, overId);
    }

    if (!overColumn) return;

    // Same column reorder
    if (activeColumn === overColumn && !overIsColumn) {
      setLayout((prev) => {
        const col = [...prev[activeColumn]];
        const oldIdx = col.indexOf(dragId);
        const newIdx = col.indexOf(overId);
        if (oldIdx === newIdx) return prev;
        return { ...prev, [activeColumn]: arrayMove(col, oldIdx, newIdx) };
      });
    }

    // Cross-column move
    if (activeColumn !== overColumn) {
      setLayout((prev) => {
        const source = [...prev[activeColumn]];
        const target = [...prev[overColumn!]];

        source.splice(source.indexOf(dragId), 1);

        let insertIdx: number;
        if (overIsColumn) {
          const pointerY = activatorEvent && "clientY" in activatorEvent ? (activatorEvent as MouseEvent).clientY : 0;
          insertIdx = calculateInsertionIndex(overColumn!, pointerY);
        } else {
          insertIdx = target.indexOf(overId);
        }

        target.splice(insertIdx, 0, dragId);

        return { ...prev, [activeColumn]: source, [overColumn!]: target };
      });
    }
  };

  const handleDragEnd = (_event: DragEndEvent) => {
    setActiveId(null);
    setActiveRect(null);
    saveLayout(storageKey, layoutRef.current);
  };

  const handleDragCancel = () => {
    setActiveId(null);
    setActiveRect(null);
  };

  const handleHide = useCallback(
    (id: string) => {
      setLayout((prev) => {
        const newLayout = {
          left: prev.left.filter((i) => i !== id),
          right: prev.right.filter((i) => i !== id),
          hidden: [...(prev.hidden || []), id],
        };
        saveLayout(storageKey, newLayout);
        return newLayout;
      });
    },
    [storageKey]
  );

  const handleShow = useCallback(
    (id: string) => {
      setLayout((prev) => {
        // Add to left column by default (user can drag to right)
        const newLayout = {
          left: [...prev.left, id],
          right: prev.right,
          hidden: (prev.hidden || []).filter((i) => i !== id),
        };
        saveLayout(storageKey, newLayout);
        return newLayout;
      });
    },
    [storageKey]
  );

  const handleReset = () => {
    if (confirm("Deseja restaurar o layout padrão?")) {
      const defaultLayout: ColumnLayout = { left: defaultLeftIds, right: defaultRightIds, hidden: [] };
      setLayout(defaultLayout);
      saveLayout(storageKey, defaultLayout);
    }
  };

  const hiddenSections = layout.hidden || [];

  // Filter to only sections that have a widget and are not hidden
  const leftItems = layout.left.filter((id) => children[id] && !hiddenSections.includes(id));
  const rightItems = layout.right.filter((id) => children[id] && !hiddenSections.includes(id));

  const dropAnimation = {
    sideEffects: defaultDropAnimationSideEffects({
      styles: { active: { opacity: "0.5" } },
    }),
  };

  return (
    <div className="relative">
      {/* Edit controls */}
      {(isEditMode || !hideToggle) && (
        <div className="flex justify-end items-center gap-2 mb-4">
          {isEditMode && (
            <>
              <Button
                onClick={() => setShowAddModal(true)}
                variant="ghost"
                size="sm"
                className="gap-1.5 text-primary-400 hover:text-primary-300"
              >
                <Plus className="w-4 h-4" />
                Seções ({hiddenSections.length})
              </Button>
              <Button
                onClick={handleReset}
                variant="ghost"
                size="sm"
                className="gap-2 text-zinc-400 hover:text-zinc-800 dark:hover:text-zinc-100"
              >
                <RotateCcw className="w-4 h-4" />
                Resetar
              </Button>
            </>
          )}
          {!hideToggle && (
            <Button
              onClick={() => setInternalEdit(!internalEdit)}
              variant={isEditMode ? "primary" : "secondary"}
              size="sm"
              className="gap-2"
            >
              {isEditMode ? (
                <>
                  <Check className="w-4 h-4" />
                  Salvar Layout
                </>
              ) : (
                <>
                  <Edit3 className="w-4 h-4" />
                  Editar Layout
                </>
              )}
            </Button>
          )}
        </div>
      )}

      {isEditMode && (
        <div className="mb-4 p-3 bg-primary-500/10 border border-primary-500/30 rounded-lg">
          <p className="text-sm text-primary-400 text-center">
            Arraste os cards para reorganizar ou mover entre colunas
          </p>
        </div>
      )}

      <DndContext
        sensors={sensors}
        collisionDetection={customCollision}
        onDragStart={handleDragStart}
        onDragOver={handleDragOver}
        onDragEnd={handleDragEnd}
        onDragCancel={handleDragCancel}
        measuring={{ droppable: { strategy: MeasuringStrategy.Always } }}
      >
        <div className="grid grid-cols-12 gap-6">
          {/* Left column */}
          <div className={leftColSpan}>
            <DroppableColumn
              id="left"
              isEditMode={isEditMode}
              isActive={!!activeId && !leftItems.includes(activeId)}
            >
              <SortableContext items={leftItems} strategy={verticalListSortingStrategy}>
                {leftItems.map((id) => (
                  <SortableItem key={id} id={id} isEditMode={isEditMode} onRemove={handleHide}>
                    {children[id]}
                  </SortableItem>
                ))}
                {leftItems.length === 0 && isEditMode && (
                  <div className="h-32 flex items-center justify-center border-2 border-dashed border-zinc-700 rounded-lg text-sm text-zinc-500">
                    Solte cards aqui
                  </div>
                )}
              </SortableContext>
            </DroppableColumn>
          </div>

          {/* Right column */}
          <div className={rightColSpan}>
            <DroppableColumn
              id="right"
              isEditMode={isEditMode}
              isActive={!!activeId && !rightItems.includes(activeId)}
            >
              <SortableContext items={rightItems} strategy={verticalListSortingStrategy}>
                {rightItems.map((id) => (
                  <SortableItem key={id} id={id} isEditMode={isEditMode} onRemove={handleHide}>
                    {children[id]}
                  </SortableItem>
                ))}
                {rightItems.length === 0 && isEditMode && (
                  <div className="h-32 flex items-center justify-center border-2 border-dashed border-zinc-700 rounded-lg text-sm text-zinc-500">
                    Solte cards aqui
                  </div>
                )}
              </SortableContext>
            </DroppableColumn>
          </div>
        </div>

        <DragOverlay dropAnimation={dropAnimation}>
          {activeId && children[activeId] ? (
            <div
              className="opacity-90 rotate-2 scale-105 shadow-2xl"
              style={activeRect ? { width: activeRect.width, height: activeRect.height } : undefined}
            >
              {children[activeId]}
            </div>
          ) : null}
        </DragOverlay>
      </DndContext>

      {/* Add Sections Modal */}
      {showAddModal && (
        <AddGridSectionsModal
          hiddenSections={hiddenSections}
          allSections={allSections}
          onAdd={handleShow}
          onClose={() => setShowAddModal(false)}
        />
      )}
    </div>
  );
}
