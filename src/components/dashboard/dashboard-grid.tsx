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
  DndContextProps,
} from "@dnd-kit/core";
import {
  arrayMove,
  SortableContext,
  sortableKeyboardCoordinates,
  verticalListSortingStrategy,
} from "@dnd-kit/sortable";
import { useTranslations } from "next-intl";
import { Button } from "@/components/ui/button";
import { Edit3, Check, RotateCcw, Plus } from "lucide-react";
import { SortableWidgetCard } from "./sortable-widget-card";
import { AddWidgetsModal } from "./add-widgets-modal";
import {
  type WidgetId,
  type DashboardLayoutV3,
  type ColumnType,
  WIDGET_TO_MODULE,
  loadWidgetLayout,
  loadWidgetLayoutSync,
  saveWidgetLayout,
  getDefaultLayout,
  resetLayoutToDefault,
  findContainerForWidget,
  hideWidget,
  showWidget,
} from "./widget-types";
import { useEnabledModules } from "@/lib/hooks/use-enabled-modules";

interface DashboardGridProps {
  widgets: Record<WidgetId, React.ReactNode>;
}

// Componente para tornar colunas explicitamente droppables
function DroppableColumn({
  id,
  children,
  isEditMode,
  isActive,
}: {
  id: ColumnType;
  children: React.ReactNode;
  isEditMode: boolean;
  isActive: boolean;
}) {
  const { setNodeRef, isOver } = useDroppable({ id });

  return (
    <div
      ref={setNodeRef}
      className={`space-y-4 min-h-[200px] transition-all ${
        isEditMode && isOver && isActive
          ? "ring-4 ring-primary-500/50 bg-primary-500/5 rounded-lg p-2"
          : isEditMode && isActive
          ? "ring-2 ring-primary-500/20 rounded-lg p-2"
          : ""
      }`}
    >
      {children}
    </div>
  );
}

export function DashboardGrid({ widgets }: DashboardGridProps) {
  const t = useTranslations("dashboard");
  const { isEnabled: isModuleEnabled } = useEnabledModules();
  const [isEditMode, setIsEditMode] = useState(false);
  const [layout, setLayout] = useState<DashboardLayoutV3>(() => loadWidgetLayoutSync() ?? getDefaultLayout());
  const [activeId, setActiveId] = useState<WidgetId | null>(null);
  const [showAddModal, setShowAddModal] = useState(false);
  const [activeRect, setActiveRect] = useState<{ width: number; height: number } | null>(null);
  // Se localStorage não tinha layout, espera o fetch da API antes de renderizar
  const [isLayoutReady, setIsLayoutReady] = useState(() => loadWidgetLayoutSync() !== null);

  // Ref para ter sempre o layout atualizado no auto-save
  const layoutRef = useRef<DashboardLayoutV3>(layout);

  // Sincroniza com o banco de dados (fonte de verdade)
  useEffect(() => {
    async function syncLayout() {
      const serverLayout = await loadWidgetLayout();
      if (serverLayout) {
        setLayout(serverLayout);
        // Atualiza cache local
        localStorage.setItem('lumeon-dashboard-layout', JSON.stringify(serverLayout));
      }
      setIsLayoutReady(true);
    }
    syncLayout();
  }, []);

  // Mantém o layoutRef sincronizado
  useEffect(() => {
    layoutRef.current = layout;
  }, [layout]);

  const sensors = useSensors(
    useSensor(PointerSensor, {
      activationConstraint: {
        distance: 8, // Requer 8px de movimento antes de iniciar drag
      },
    }),
    useSensor(KeyboardSensor, {
      coordinateGetter: sortableKeyboardCoordinates,
    })
  );

  // Collision detection customizado: PRIORIZA ITEMS sobre containers
  const customCollisionDetection: CollisionDetection = useCallback((args) => {
    // Detecta colisões baseado no ponteiro
    const pointerCollisions = pointerWithin(args);

    if (pointerCollisions.length > 0) {
      // Separa items de containers
      const itemCollisions = pointerCollisions.filter(
        ({ id }) => !["left", "center", "right"].includes(id as string)
      );
      const containerCollisions = pointerCollisions.filter(({ id }) =>
        ["left", "center", "right"].includes(id as string)
      );

      // PRIORIZA ITEMS: se houver qualquer item, retorna o primeiro (mais relevante)
      if (itemCollisions.length > 0) {
        return [itemCollisions[0]]; // Retorna apenas o primeiro item
      }

      // Só retorna container se NÃO houver items
      if (containerCollisions.length > 0) {
        return [containerCollisions[0]];
      }
    }

    // Fallback para closestCorners se não há colisão com ponteiro
    return closestCorners(args);
  }, []);

  const handleDragStart = (event: DragStartEvent) => {
    setActiveId(event.active.id as WidgetId);

    // Captura dimensões do elemento ativo para o DragOverlay
    const { rect } = event.active;
    if (rect.current.translated) {
      setActiveRect({
        width: rect.current.translated.width,
        height: rect.current.translated.height,
      });
    }
  };

  // Helper: calcula índice de inserção baseado no Y do ponteiro
  const calculateInsertionIndex = useCallback(
    (columnId: ColumnType, pointerY: number): number => {
      const columnWidgets = layout.columns[columnId];
      if (columnWidgets.length === 0) return 0;

      // Obtém elementos DOM dos widgets na coluna
      for (let i = 0; i < columnWidgets.length; i++) {
        const widgetId = columnWidgets[i];
        const element = document.querySelector(`[data-widget-id="${widgetId}"]`);

        if (element) {
          const rect = element.getBoundingClientRect();
          const midpoint = rect.top + rect.height / 2;

          // Se o ponteiro está acima do ponto médio deste item, insere antes dele
          if (pointerY < midpoint) {
            return i;
          }
        }
      }

      // Se chegou aqui, insere no final
      return columnWidgets.length;
    },
    [layout]
  );

  const handleDragOver = (event: DragOverEvent) => {
    const { active, over, activatorEvent } = event;

    if (!over) return;

    const activeId = active.id as WidgetId;
    const overId = over.id as WidgetId | ColumnType;

    // Debug logs (apenas em dev)
    if (process.env.NODE_ENV === "development") {
      const isContainer = ["left", "center", "right"].includes(overId as string);
      console.log("[DND]", { over: overId, isContainer });
    }

    // Encontra coluna do activeId
    const activeColumn = findContainerForWidget(layout, activeId);
    if (!activeColumn || activeColumn === "hidden") return;

    // Determina se over é um widget ou uma coluna
    let overColumn: ColumnType | null = null;
    let overIsColumn = false;

    if (["left", "center", "right"].includes(overId as string)) {
      // Over é uma coluna
      overColumn = overId as ColumnType;
      overIsColumn = true;
    } else {
      // Over é um widget
      const container = findContainerForWidget(layout, overId as WidgetId);
      if (container && container !== "hidden") {
        overColumn = container;
      }
    }

    if (!overColumn) return;

    // Se está na mesma coluna, reordena
    if (activeColumn === overColumn && !overIsColumn) {
      setLayout((prev) => {
        const column = prev.columns[activeColumn];
        const oldIndex = column.indexOf(activeId);
        const newIndex = column.indexOf(overId as WidgetId);

        if (oldIndex === newIndex) return prev;

        return {
          ...prev,
          columns: {
            ...prev.columns,
            [activeColumn]: arrayMove(column, oldIndex, newIndex),
          },
        };
      });
    }

    // Se mudou de coluna, move entre colunas
    if (activeColumn !== overColumn) {
      setLayout((prev) => {
        const sourceColumn = [...prev.columns[activeColumn as ColumnType]];
        const targetColumn = [...prev.columns[overColumn!]];

        // Remove da coluna de origem
        const activeIndex = sourceColumn.indexOf(activeId);
        sourceColumn.splice(activeIndex, 1);

        // Calcula índice de inserção
        let insertIndex: number;

        if (overIsColumn) {
          // Over é container (área vazia) - calcula índice baseado no Y do ponteiro
          const pointerY =
            activatorEvent && "clientY" in activatorEvent
              ? activatorEvent.clientY
              : 0;

          insertIndex = calculateInsertionIndex(overColumn!, pointerY);
        } else {
          // Over é um item - insere antes dele
          insertIndex = targetColumn.indexOf(overId as WidgetId);
        }

        // Insere na posição calculada
        targetColumn.splice(insertIndex, 0, activeId);

        return {
          ...prev,
          columns: {
            ...prev.columns,
            [activeColumn as ColumnType]: sourceColumn,
            [overColumn!]: targetColumn,
          },
        };
      });
    }
  };

  const handleDragEnd = (event: DragEndEvent) => {
    setActiveId(null);
    setActiveRect(null);

    // Auto-save: salva layout atualizado no localStorage usando ref
    saveWidgetLayout(layoutRef.current);
  };

  const handleDragCancel = () => {
    setActiveId(null);
    setActiveRect(null);
  };

  const toggleEditMode = () => {
    setIsEditMode(!isEditMode);
  };

  const handleResetLayout = () => {
    if (confirm(t("grid.resetConfirm"))) {
      resetLayoutToDefault();
      setLayout(getDefaultLayout());
    }
  };

  // Remover/ocultar um widget
  const handleHideWidget = useCallback(
    (widgetId: WidgetId) => {
      setLayout((prev) => {
        const newLayout = hideWidget(prev, widgetId);
        // Salva imediatamente
        saveWidgetLayout(newLayout);
        return newLayout;
      });
    },
    []
  );

  // Adicionar widget de volta
  const handleShowWidget = useCallback(
    (widgetId: WidgetId, targetColumn: ColumnType) => {
      setLayout((prev) => {
        const newLayout = showWidget(prev, widgetId, targetColumn);
        saveWidgetLayout(newLayout);
        return newLayout;
      });
    },
    []
  );

  // Filtra widgets que existem E cujos módulos estão ativados.
  // Filtragem é apenas client-side — layout salvo permanece intacto, então
  // ao reativar um módulo, os widgets voltam à mesma posição.
  const getColumnWidgets = (column: ColumnType): WidgetId[] => {
    return layout.columns[column].filter(
      (widgetId) => widgets[widgetId] && isModuleEnabled(WIDGET_TO_MODULE[widgetId]),
    );
  };

  const leftWidgets = getColumnWidgets("left");
  const centerWidgets = getColumnWidgets("center");
  const rightWidgets = getColumnWidgets("right");
  // Conta apenas widgets de módulos ativos no botão "Adicionar Cards"
  const visibleHiddenCount = layout.hidden.filter((id) =>
    isModuleEnabled(WIDGET_TO_MODULE[id]),
  ).length;

  // Drop animation para o DragOverlay
  const dropAnimation = {
    sideEffects: defaultDropAnimationSideEffects({
      styles: {
        active: {
          opacity: "0.5",
        },
      },
    }),
  };

  // Enquanto espera o layout do servidor, não renderiza nada (evita flash do default)
  if (!isLayoutReady) {
    return <div className="min-h-[400px]" />;
  }

  return (
    <div className="relative">
      {/* Botões de controle - Desktop Only */}
      <div className="hidden lg:flex justify-end items-center gap-2 mb-4">
        {isEditMode && (
          <>
            <Button
              onClick={() => setShowAddModal(true)}
              variant="ghost"
              size="sm"
              className="gap-2 text-primary-400 hover:text-primary-300"
            >
              <Plus className="w-4 h-4" />
              {t("grid.addCards", { count: visibleHiddenCount })}
            </Button>
            <Button
              onClick={handleResetLayout}
              variant="ghost"
              size="sm"
              className="gap-2 text-zinc-400 hover:text-zinc-800 dark:hover:text-zinc-100"
            >
              <RotateCcw className="w-4 h-4" />
              {t("grid.reset")}
            </Button>
          </>
        )}
        <Button
          onClick={toggleEditMode}
          variant={isEditMode ? "primary" : "secondary"}
          size="sm"
          className="gap-2"
        >
          {isEditMode ? (
            <>
              <Check className="w-4 h-4" />
              {t("grid.saveLayout")}
            </>
          ) : (
            <>
              <Edit3 className="w-4 h-4" />
              {t("grid.editLayout")}
            </>
          )}
        </Button>
      </div>

      {/* Indicador de Edit Mode Ativo */}
      {isEditMode && (
        <div className="hidden lg:block mb-4 p-3 bg-primary-500/10 border border-primary-500/30 rounded-lg">
          <p className="text-sm text-primary-400 text-center">
            {t("grid.editModeHint")}
          </p>
        </div>
      )}

      {/* Grid de 3 Colunas com DnD Multi-Containers */}
      <DndContext
        sensors={sensors}
        collisionDetection={customCollisionDetection}
        onDragStart={handleDragStart}
        onDragOver={handleDragOver}
        onDragEnd={handleDragEnd}
        onDragCancel={handleDragCancel}
        measuring={{
          droppable: {
            strategy: MeasuringStrategy.Always,
          },
        }}
      >
        <div className="grid grid-cols-12 gap-6">
          {/* Coluna Esquerda (3/12) */}
          <div className="col-span-3">
            <DroppableColumn
              id="left"
              isEditMode={isEditMode}
              isActive={!!activeId && !leftWidgets.includes(activeId as WidgetId)}
            >
              <SortableContext items={leftWidgets} strategy={verticalListSortingStrategy}>
                {leftWidgets.map((widgetId) => (
                  <SortableWidgetCard
                    key={widgetId}
                    id={widgetId}
                    isEditMode={isEditMode}
                    onRemove={handleHideWidget}
                  >
                    {widgets[widgetId]}
                  </SortableWidgetCard>
                ))}
                {/* Placeholder para coluna vazia */}
                {leftWidgets.length === 0 && isEditMode && (
                  <div className="h-32 flex items-center justify-center border-2 border-dashed border-zinc-700 rounded-lg text-sm text-zinc-500">
                    {t("grid.dropHere")}
                  </div>
                )}
              </SortableContext>
            </DroppableColumn>
          </div>

          {/* Coluna Central (6/12) */}
          <div className="col-span-6">
            <DroppableColumn
              id="center"
              isEditMode={isEditMode}
              isActive={!!activeId && !centerWidgets.includes(activeId as WidgetId)}
            >
              <SortableContext items={centerWidgets} strategy={verticalListSortingStrategy}>
                {centerWidgets.map((widgetId) => (
                  <SortableWidgetCard
                    key={widgetId}
                    id={widgetId}
                    isEditMode={isEditMode}
                    onRemove={handleHideWidget}
                  >
                    {widgets[widgetId]}
                  </SortableWidgetCard>
                ))}
                {centerWidgets.length === 0 && isEditMode && (
                  <div className="h-32 flex items-center justify-center border-2 border-dashed border-zinc-700 rounded-lg text-sm text-zinc-500">
                    {t("grid.dropHere")}
                  </div>
                )}
              </SortableContext>
            </DroppableColumn>
          </div>

          {/* Coluna Direita (3/12) */}
          <div className="col-span-3">
            <DroppableColumn
              id="right"
              isEditMode={isEditMode}
              isActive={!!activeId && !rightWidgets.includes(activeId as WidgetId)}
            >
              <SortableContext items={rightWidgets} strategy={verticalListSortingStrategy}>
                {rightWidgets.map((widgetId) => (
                  <SortableWidgetCard
                    key={widgetId}
                    id={widgetId}
                    isEditMode={isEditMode}
                    onRemove={handleHideWidget}
                  >
                    {widgets[widgetId]}
                  </SortableWidgetCard>
                ))}
                {rightWidgets.length === 0 && isEditMode && (
                  <div className="h-32 flex items-center justify-center border-2 border-dashed border-zinc-700 rounded-lg text-sm text-zinc-500">
                    {t("grid.dropHere")}
                  </div>
                )}
              </SortableContext>
            </DroppableColumn>
          </div>
        </div>

        {/* DragOverlay para melhor UX visual */}
        <DragOverlay dropAnimation={dropAnimation}>
          {activeId ? (
            <div
              className="opacity-90 rotate-2 scale-105 shadow-2xl"
              style={
                activeRect
                  ? {
                      width: activeRect.width,
                      height: activeRect.height,
                    }
                  : undefined
              }
            >
              {widgets[activeId]}
            </div>
          ) : null}
        </DragOverlay>
      </DndContext>

      {/* Modal Adicionar Cards — só lista widgets de módulos ativos */}
      {showAddModal && (
        <AddWidgetsModal
          hiddenWidgets={layout.hidden.filter((id) =>
            isModuleEnabled(WIDGET_TO_MODULE[id]),
          )}
          onAdd={handleShowWidget}
          onClose={() => setShowAddModal(false)}
        />
      )}
    </div>
  );
}
