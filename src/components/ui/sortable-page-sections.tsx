"use client";

import { useState, useEffect, useCallback } from "react";
import {
  DndContext,
  closestCenter,
  KeyboardSensor,
  PointerSensor,
  useSensor,
  useSensors,
  DragEndEvent,
  DragOverlay,
  defaultDropAnimationSideEffects,
} from "@dnd-kit/core";
import {
  arrayMove,
  SortableContext,
  sortableKeyboardCoordinates,
  verticalListSortingStrategy,
  useSortable,
} from "@dnd-kit/sortable";
import { CSS } from "@dnd-kit/utilities";
import { Button } from "./button";
import { Edit3, Check, RotateCcw, Plus, GripVertical, X } from "lucide-react";
import { cn } from "@/lib/utils";

// ─── Types ───

export interface PageSection {
  id: string;
  title: string;
  description?: string;
}

interface SortablePageLayout {
  order: string[];
  hidden: string[];
}

// ─── Persistence ───

/**
 * Mescla seções que o user ainda não tem no layout salvo, inserindo cada uma na
 * posição relativa que o desenvolvedor definiu em `allIds` — não empurra pro fim.
 *
 * Ex: salvo=[A, C, E], allIds=[A, B, C, D, E] → resultado=[A, B, C, D, E].
 * B entra antes de C (próxima referência conhecida); D entra antes de E.
 */
function mergeMissingPreservingPosition(savedOrder: string[], allIds: string[]): string[] {
  const result = [...savedOrder];
  const present = new Set(savedOrder);
  for (let i = 0; i < allIds.length; i++) {
    const id = allIds[i];
    if (present.has(id)) continue;
    let insertAt = result.length;
    for (let j = i + 1; j < allIds.length; j++) {
      const nextId = allIds[j];
      const idx = result.indexOf(nextId);
      if (idx >= 0) {
        insertAt = idx;
        break;
      }
    }
    result.splice(insertAt, 0, id);
    present.add(id);
  }
  return result;
}

function loadPageLayout(storageKey: string, allIds: string[]): SortablePageLayout {
  try {
    const stored = localStorage.getItem(storageKey);
    if (stored) {
      const parsed = JSON.parse(stored) as SortablePageLayout;
      const seen = new Set<string>();
      const order = parsed.order.filter((id) => {
        if (!allIds.includes(id) || seen.has(id)) return false;
        seen.add(id);
        return true;
      });
      const hidden = parsed.hidden.filter((id) => {
        if (!allIds.includes(id) || seen.has(id)) return false;
        seen.add(id);
        return true;
      });
      // Mescla missing respeitando a posição original do dev
      const fullOrder = mergeMissingPreservingPosition(order, allIds.filter((id) => !hidden.includes(id)));
      return { order: fullOrder, hidden };
    }
  } catch {}
  return { order: [...allIds], hidden: [] };
}

function savePageLayout(storageKey: string, layout: SortablePageLayout): void {
  try {
    localStorage.setItem(storageKey, JSON.stringify(layout));
  } catch {}

  // Persist to database (fire-and-forget)
  fetch("/api/settings", {
    method: "PUT",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ pageLayouts: { [storageKey]: layout } }),
  }).catch(() => {});
}

async function loadPageLayoutFromApi(storageKey: string): Promise<SortablePageLayout | null> {
  try {
    const res = await fetch("/api/settings");
    if (!res.ok) return null;
    const settings = await res.json();
    const layouts = settings.pageLayouts as Record<string, SortablePageLayout> | null;
    if (layouts && layouts[storageKey]) return layouts[storageKey];
  } catch {}
  return null;
}

// ─── Sortable Item ───

function SortableItem({
  id,
  children,
  isEditMode,
  onRemove,
}: {
  id: string;
  children: React.ReactNode;
  isEditMode: boolean;
  onRemove: (id: string) => void;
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
      className={cn(
        "relative transition-all",
        isDragging && "z-50 opacity-90",
        isEditMode && "outline outline-2 outline-primary-500/30 outline-offset-2 rounded-2xl"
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
        >
          <GripVertical className="w-4 h-4" />
          <span className="text-xs font-medium">Arrastar</span>
        </div>
      )}

      {isEditMode && (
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

// ─── Add Sections Modal ───

function AddSectionsModal({
  hiddenSections,
  sections,
  onAdd,
  onClose,
}: {
  hiddenSections: string[];
  sections: PageSection[];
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
              const section = sections.find((s) => s.id === id);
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

// ─── Main Component ───

interface SortablePageSectionsProps {
  storageKey: string;
  sections: PageSection[];
  children: Record<string, React.ReactNode>;
  /** Quando fornecido, o modo de edição é controlado pelo parent (botão único
   *  "Personalizar" da página). Usado junto com `hideToggle`. */
  externalEditMode?: boolean;
  /** Esconde o botão interno Editar/Salvar (o parent controla via externalEditMode). */
  hideToggle?: boolean;
}

export function SortablePageSections({
  storageKey,
  sections,
  children,
  externalEditMode,
  hideToggle,
}: SortablePageSectionsProps) {
  const allIds = sections.map((s) => s.id);
  const [layout, setLayout] = useState<SortablePageLayout>({ order: allIds, hidden: [] });
  const [internalEdit, setInternalEdit] = useState(false);
  const isEditMode = hideToggle ? !!externalEditMode : internalEdit;
  const [showAddModal, setShowAddModal] = useState(false);
  const [mounted, setMounted] = useState(false);

  useEffect(() => {
    setLayout(loadPageLayout(storageKey, allIds));
    setMounted(true);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [storageKey]);

  // Background sync from database (like dashboard does)
  useEffect(() => {
    loadPageLayoutFromApi(storageKey).then((serverLayout) => {
      if (serverLayout) {
        // Validate: ensure all sections exist
        const seen = new Set<string>();
        const order = (serverLayout.order || []).filter((id: string) => {
          if (!allIds.includes(id) || seen.has(id)) return false;
          seen.add(id);
          return true;
        });
        const hidden = (serverLayout.hidden || []).filter((id: string) => {
          if (!allIds.includes(id) || seen.has(id)) return false;
          seen.add(id);
          return true;
        });
        // Mescla missing respeitando a posição original do dev
        const fullOrder = mergeMissingPreservingPosition(
          order,
          allIds.filter((id) => !hidden.includes(id)),
        );
        const validLayout = { order: fullOrder, hidden };

        setLayout(validLayout);
        // Update localStorage cache
        try { localStorage.setItem(storageKey, JSON.stringify(validLayout)); } catch {}
      }
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [storageKey]);

  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 8 } }),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates })
  );

  const handleDragEnd = useCallback(
    (event: DragEndEvent) => {
      const { active, over } = event;
      if (!over || active.id === over.id) return;

      setLayout((prev) => {
        const oldIndex = prev.order.indexOf(active.id as string);
        const newIndex = prev.order.indexOf(over.id as string);
        const newLayout = { ...prev, order: arrayMove(prev.order, oldIndex, newIndex) };
        savePageLayout(storageKey, newLayout);
        return newLayout;
      });
    },
    [storageKey]
  );

  const handleHide = useCallback(
    (id: string) => {
      setLayout((prev) => {
        const newLayout = {
          order: prev.order.filter((i) => i !== id),
          hidden: [...prev.hidden, id],
        };
        savePageLayout(storageKey, newLayout);
        return newLayout;
      });
    },
    [storageKey]
  );

  const handleShow = useCallback(
    (id: string) => {
      setLayout((prev) => {
        const newLayout = {
          order: [...prev.order, id],
          hidden: prev.hidden.filter((i) => i !== id),
        };
        savePageLayout(storageKey, newLayout);
        return newLayout;
      });
    },
    [storageKey]
  );

  const handleReset = () => {
    if (confirm("Restaurar layout padrão?")) {
      const defaultLayout = { order: allIds, hidden: [] as string[] };
      setLayout(defaultLayout);
      savePageLayout(storageKey, defaultLayout);
    }
  };

  // Render children in order, excluding hidden
  const visibleIds = layout.order.filter(
    (id) => !layout.hidden.includes(id) && children[id]
  );

  if (!mounted) return null;

  return (
    <>
      {/* Edit controls */}
      {(isEditMode || !hideToggle) && (
        <div className="flex justify-end items-center gap-2 mb-2">
          {isEditMode && (
            <>
              <Button
                onClick={() => setShowAddModal(true)}
                variant="ghost"
                size="sm"
                className="gap-1.5 text-primary-400 hover:text-primary-300"
              >
                <Plus className="w-4 h-4" />
                Seções ({layout.hidden.length})
              </Button>
              <Button
                onClick={handleReset}
                variant="ghost"
                size="sm"
                className="gap-1.5 text-zinc-400 hover:text-zinc-800 dark:hover:text-zinc-100"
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
              className="gap-1.5"
            >
              {isEditMode ? (
                <>
                  <Check className="w-4 h-4" />
                  Salvar
                </>
              ) : (
                <>
                  <Edit3 className="w-4 h-4" />
                  Editar
                </>
              )}
            </Button>
          )}
        </div>
      )}

      {isEditMode && (
        <div className="mb-4 p-3 bg-primary-500/10 border border-primary-500/30 rounded-lg">
          <p className="text-sm text-primary-400 text-center">
            Arraste as seções para reorganizar ou remova as que não quer ver
          </p>
        </div>
      )}

      {/* DnD List */}
      <DndContext
        sensors={sensors}
        collisionDetection={closestCenter}
        onDragEnd={handleDragEnd}
      >
        <SortableContext items={visibleIds} strategy={verticalListSortingStrategy}>
          <div className="space-y-6">
            {visibleIds.map((id) => (
              <SortableItem
                key={id}
                id={id}
                isEditMode={isEditMode}
                onRemove={handleHide}
              >
                {children[id]}
              </SortableItem>
            ))}
          </div>
        </SortableContext>

        <DragOverlay
          dropAnimation={{
            sideEffects: defaultDropAnimationSideEffects({
              styles: { active: { opacity: "0.5" } },
            }),
          }}
        >
          {null}
        </DragOverlay>
      </DndContext>

      {/* Add Sections Modal */}
      {showAddModal && (
        <AddSectionsModal
          hiddenSections={layout.hidden}
          sections={sections}
          onAdd={(id) => {
            handleShow(id);
          }}
          onClose={() => setShowAddModal(false)}
        />
      )}
    </>
  );
}
