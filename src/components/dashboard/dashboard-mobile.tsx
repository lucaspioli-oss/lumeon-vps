"use client";

import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { HabitList } from "@/components/habits/habit-list";
import { MissionCard } from "@/components/ui/mission-card";
// CollapsibleSection removed — now using inline headers
import { FinanceQuickCard } from "@/components/finance/finance-quick-card";
import { MacrosQuickCard } from "@/components/dashboard/macros-quick-card";
import { WaterCard } from "@/components/meals/water-card";
import { MedicineChecklistCard } from "@/components/meals/medicine-checklist-card";
import { TaskCard } from "@/components/tasks/task-card-habit-style";
import { SortableList } from "@/components/ui/sortable-list";
import { ReminderCard } from "@/components/reminders/reminder-card";
import { AiInsightCard } from "@/components/ui/ai-insight-card";
import { DailyScoreCard } from "@/components/dashboard/daily-score-card";
import { UpcomingEventsCard } from "@/components/dashboard/upcoming-events-card";
import { RoomWidget } from "@/components/dashboard/room-widget";
import { TrainingWidget } from "@/components/dashboard/training-widget";
import { WeeklyPulseBanner } from "@/components/habits/weekly-pulse-banner";
import { PullToRefresh } from "@/components/ui/pull-to-refresh";
import { DayTimeline } from "@/components/tasks/day-timeline";
import { Plus, CheckSquare, Target, List, Clock, MessageSquare, X, Settings } from "lucide-react";
import type { DashboardState } from "@/hooks/use-dashboard";

export function DashboardMobile({ d }: { d: DashboardState }) {
  return (
    <div className="lg:hidden">
      <PullToRefresh onRefresh={d.loadData}>
        <div className="space-y-6">
          {/* Mission Card - Hero Section */}
          <MissionCard
            status={d.day?.status || "pending"}
            completedHabits={d.completedCount}
            totalHabits={d.totalCount}
            globalStreak={d.stats?.globalStreak || 0}
            onCheckIn={d.handleCheckIn}
            onCheckOut={d.handleCheckOut}
            onUndoCheckout={d.handleUndoCheckout}
            onCancelCheckIn={d.handleCancelCheckIn}
            todayDisplay={d.todayDisplay}
          />

          {/* Tasks from Yesterday - Compact Banner */}
          {d.tasksYesterday.length > 0 && (
            <div className="p-4 bg-orange-500/10 border border-orange-500/30 rounded-xl space-y-2.5">
              <div className="flex items-center gap-2.5">
                <CheckSquare className="w-5 h-5 text-orange-400 flex-shrink-0" />
                <span className="text-sm font-semibold text-orange-300">
                  {d.tasksYesterday.length} tarefa{d.tasksYesterday.length > 1 ? 's' : ''} pendente{d.tasksYesterday.length > 1 ? 's' : ''} de antes
                </span>
              </div>
              {d.tasksYesterday.map(task => (
                <div key={task.id} className="flex items-center gap-2 pl-7">
                  <span className="text-sm text-zinc-600 dark:text-zinc-300 truncate flex-1">{task.title}</span>
                  <Button size="sm" variant="ghost" onClick={() => d.handleAddYesterdayTask(task)} className="text-xs text-orange-400 hover:text-orange-300 px-3 h-8 flex-shrink-0">
                    Adicionar
                  </Button>
                  <button onClick={() => d.handleDismissYesterdayTask(task.id)} className="text-zinc-500 hover:text-zinc-700 dark:hover:text-zinc-300 p-2.5 flex-shrink-0">
                    ✕
                  </button>
                </div>
              ))}
            </div>
          )}

          {/* WhatsApp banner placeholder (moved to top) */}
          {false && (
            <div>
            </div>
          )}

          {/* Daily Score - Mobile */}
          <DailyScoreCard
            habits={d.habits}
            tasks={d.tasksToday}
            completionsToday={d.completionsToday}
            day={d.day}
            waterRefreshKey={d.waterRefreshKey}
            mealRefreshKey={d.mealRefreshKey}
          />

          {/* Room Preview - Mobile */}
          <RoomWidget prefetchedRoom={d.roomData} prefetchedHasRoom={d.roomLoaded ? d.hasRoom : undefined} />

          {/* Training Widget - Mobile */}
          <TrainingWidget onNavigate={() => d.setActiveTab("training")} />

          {/* Habits Section */}
          <div id="tutorial-habits" className="space-y-3">
            {/* Habits Header */}
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <span className="text-lg">🎯</span>
                <h3 className="text-base font-bold text-zinc-100">Hábitos</h3>
                <span className="px-2 py-0.5 rounded-full bg-primary-900/30 text-xs font-semibold text-primary-400">
                  {d.completedCount}/{d.totalCount}
                </span>
              </div>
              <div className="flex items-center gap-1">
                <button
                  onClick={() => d.setIsHabitManagementOpen(true)}
                  className="p-2.5 rounded-lg hover:bg-zinc-800 transition-colors text-zinc-400 hover:text-zinc-200"
                  title="Gerenciar hábitos"
                >
                  <Settings className="w-4 h-4" />
                </button>
                <button
                  onClick={() => d.setIsHabitFormOpen(true)}
                  className="p-2.5 rounded-lg hover:bg-zinc-800 transition-colors text-zinc-400 hover:text-zinc-200"
                  title="Novo hábito"
                >
                  <Plus className="w-4 h-4" />
                </button>
              </div>
            </div>

            {d.totalCount === 0 ? (
              <Card className="p-8 text-center">
                <Target className="w-14 h-14 text-zinc-300 dark:text-zinc-700 mx-auto mb-4" />
                <p className="text-zinc-500 mb-5 text-base">Nenhum hábito criado ainda</p>
                <Button variant="secondary" size="lg" className="gap-2" onClick={() => d.setIsHabitFormOpen(true)}>
                  <Plus className="w-5 h-5" />
                  Criar Primeiro Hábito
                </Button>
              </Card>
            ) : (
              <>
                <WeeklyPulseBanner habits={d.habits} serverDate={d.today} />
                <div className="relative">
                  {d.isDayPending && (
                    <div
                      className="absolute inset-0 z-10 cursor-pointer rounded-xl"
                      onClick={() => d.setShowCheckInPrompt(true)}
                    />
                  )}
                  {d.generalHabits.length > 0 && (
                    <HabitList
                      habits={d.generalHabits}
                      onToggle={d.handleToggleHabit}
                      disabled={d.isDayPending}
                      serverDate={d.today}
                    />
                  )}
                </div>
              </>
            )}
          </div>

          {/* Medicine Section */}
          {d.medicineHabits.length > 0 && (
            <div id="tutorial-medicine" className="space-y-3">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <span className="text-lg">💊</span>
                  <h3 className="text-base font-bold text-zinc-100">Remédios</h3>
                  <span className="px-2 py-0.5 rounded-full bg-blue-900/30 text-xs font-semibold text-blue-400">
                    {d.medicineHabits.filter(m => m.completedToday).length}/{d.medicineHabits.length}
                  </span>
                </div>
                <button
                  onClick={() => { d.setDefaultHabitCategory("medicine"); d.setIsHabitFormOpen(true); }}
                  className="p-2.5 rounded-lg hover:bg-zinc-800 transition-colors text-zinc-400 hover:text-zinc-200"
                  title="Novo remédio"
                >
                  <Plus className="w-4 h-4" />
                </button>
              </div>
              <div className="relative">
                {d.isDayPending && (
                  <div
                    className="absolute inset-0 z-10 cursor-pointer rounded-xl"
                    onClick={() => d.setShowCheckInPrompt(true)}
                  />
                )}
                <MedicineChecklistCard
                  medicines={d.medicineHabits}
                  onToggle={d.handleToggleHabit}
                />
              </div>
            </div>
          )}

          {/* Tasks Section */}
          <div className="space-y-3">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <span className="text-lg">☑️</span>
                <h3 className="text-base font-bold text-zinc-100">Tarefas</h3>
                {d.tasksToday.length > 0 && (
                  <span className="px-2 py-0.5 rounded-full bg-primary-900/30 text-xs font-semibold text-primary-400">
                    {d.tasksToday.filter(t => t.completed).length}/{d.tasksToday.length}
                  </span>
                )}
              </div>
            </div>
            {/* Filtro de data - Mobile */}
            <div className="flex items-center gap-1">
              {[
                { label: "Ontem", offset: -1 },
                { label: "Hoje", offset: 0 },
                { label: "Amanhã", offset: 1 },
                { label: "+2d", offset: 2 },
              ].map(({ label, offset }) => {
                const target = new Date();
                target.setDate(target.getDate() + offset);
                const targetStr = target.toISOString().split("T")[0];
                const isActive = offset === 0 ? !d.taskDateFilter : d.taskDateFilter === targetStr;
                return (
                  <button
                    key={label}
                    onClick={() => d.setTaskDateFilter(offset === 0 ? null : targetStr)}
                    className={`px-2 py-1 rounded-lg text-xs font-medium transition-colors ${
                      isActive
                        ? "bg-primary-500/20 text-primary-400"
                        : "text-zinc-500 hover:text-zinc-300 hover:bg-zinc-800"
                    }`}
                  >
                    {label}
                  </button>
                );
              })}
            </div>
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-1">
                {d.tasksToday.length > 0 && (
                  <>
                    <button
                      onClick={() => d.setTaskViewMode("list")}
                      className={`p-2 rounded-lg transition-colors ${d.taskViewMode === "list" ? "bg-primary-950/30 text-primary-400" : "text-zinc-500 hover:text-zinc-300"}`}
                      title="Lista"
                    >
                      <List className="w-4 h-4" />
                    </button>
                    <button
                      onClick={() => d.setTaskViewMode("timeline")}
                      className={`p-2 rounded-lg transition-colors ${d.taskViewMode === "timeline" ? "bg-primary-950/30 text-primary-400" : "text-zinc-500 hover:text-zinc-300"}`}
                      title="Timeline"
                    >
                      <Clock className="w-4 h-4" />
                    </button>
                  </>
                )}
                <button
                  onClick={() => d.setIsTaskFormOpen(true)}
                  className="p-2.5 rounded-lg hover:bg-zinc-800 transition-colors text-zinc-400 hover:text-zinc-200"
                  title="Nova tarefa"
                >
                  <Plus className="w-4 h-4" />
                </button>
              </div>
            </div>

            {d.tasksToday.length > 0 ? (
              <div className="relative">
                {d.isDayPending && (
                  <div
                    className="absolute inset-0 z-10 cursor-pointer rounded-xl"
                    onClick={() => d.setShowCheckInPrompt(true)}
                  />
                )}
                {d.taskViewMode === "list" ? (
                  <SortableList
                    items={d.tasksToday}
                    onReorder={d.handleReorderTasks}
                    gap="space-y-4"
                    renderItem={(task, dragHandleProps) => (
                      <TaskCard
                        key={task.id}
                        task={task}
                        onToggle={d.handleToggleTask}
                        onDelete={d.handleDeleteTask}
                        onEdit={d.handleEditTask}
                        onSubtaskToggle={d.handleSubtaskToggle}
                        disabled={d.isDayPending}
                        dragHandleProps={dragHandleProps}
                      />
                    )}
                  />
                ) : (
                  <DayTimeline
                    tasks={d.tasksToday}
                    date={d.today}
                    onToggleTask={d.handleToggleTask}
                    onDeleteTask={d.handleDeleteTask}
                    onAddTask={() => d.setIsTaskFormOpen(true)}
                    disabled={d.isDayPending}
                  />
                )}
              </div>
            ) : (
              <Card className="p-6 text-center">
                <p className="text-sm text-zinc-500 mb-3">Nenhuma tarefa para hoje</p>
                <Button variant="secondary" size="sm" className="gap-2" onClick={() => d.setIsTaskFormOpen(true)}>
                  <Plus className="w-4 h-4" />
                  Criar Tarefa
                </Button>
              </Card>
            )}
          </div>

          {/* Upcoming Events - Mobile */}
          <UpcomingEventsCard onNavigate={() => d.setActiveTab("agenda")} refreshKey={d.eventRefreshKey} />

          {/* Macros & Calorias - Mobile */}
          <MacrosQuickCard
            refreshKey={d.macrosRefreshKey}
            onOpenMealPlan={() => d.setActiveTab("meals")}
          />

          {/* Água - Mobile */}
          <WaterCard
            onRefresh={d.handleWaterRefresh}
            refreshKey={d.waterRefreshKey}
            onNavigate={() => d.setActiveTab("meals")}
            onXpGain={(xp, coins) => {
              d.playRewardSound();
              d.addToast("Água registrada!", xp, coins);
            }}
          />

          {/* Finanças - Mobile */}
          <div id="tutorial-finance">
            <FinanceQuickCard
              onAddTransaction={() => d.setIsTransactionFormOpen(true)}
              refreshKey={d.financeRefreshKey}
              onCategoryClick={(name, emoji, color) => d.setFinanceDrillDown({ name, emoji, color })}
              onNavigate={() => d.setActiveTab("finance")}
            />
          </div>

          {/* Lembretes - Mobile */}
          <ReminderCard
            onAdd={() => d.setIsReminderFormOpen(true)}
            onResolveWithAmount={d.handleReminderResolveWithAmount}
            onXpGain={d.handleReminderXpGain}
            refreshKey={d.reminderRefreshKey}
          />

          {/* AI Insights - Mobile */}
          <AiInsightCard
            title="Insights Gerais"
            apiEndpoint="/api/dashboard/ai-insights"
            accentColor="primary"
            onViewDetails={(analysis) => {
              d.setDashboardAiAnalysis(analysis);
              d.setIsDashboardAiModalOpen(true);
            }}
          />
        </div>
      </PullToRefresh>
    </div>
  );
}
