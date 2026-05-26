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
import { EstudosWidget } from "@/components/dashboard/estudos-widget";
import { WeeklyPulseBanner } from "@/components/habits/weekly-pulse-banner";
import { PullToRefresh } from "@/components/ui/pull-to-refresh";
import { DayTimeline } from "@/components/tasks/day-timeline";
import { Plus, CheckSquare, Target, List, Clock, MessageSquare, X, Settings } from "lucide-react";
import { useTranslations } from "next-intl";
import type { DashboardState } from "@/hooks/use-dashboard";
import { useEnabledModules } from "@/lib/hooks/use-enabled-modules";

export function DashboardMobile({ d }: { d: DashboardState }) {
  const { isEnabled } = useEnabledModules();
  const t = useTranslations("dashboard");
  const tc = useTranslations("common");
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
                  {t("tasks.yesterdayPending", { count: d.tasksYesterday.length })}
                </span>
              </div>
              {d.tasksYesterday.map(task => (
                <div key={task.id} className="flex items-center gap-2 pl-7">
                  <span className="text-sm text-zinc-600 dark:text-zinc-300 truncate flex-1">{task.title}</span>
                  <Button size="sm" variant="ghost" onClick={() => d.handleAddYesterdayTask(task)} className="text-xs text-orange-400 hover:text-orange-300 px-3 h-8 flex-shrink-0">
                    {tc("add")}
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

          {/* Lembretes - Mobile */}
          <ReminderCard
            onAdd={() => d.setIsReminderFormOpen(true)}
            onResolveWithAmount={d.handleReminderResolveWithAmount}
            onXpGain={d.handleReminderXpGain}
            refreshKey={d.reminderRefreshKey}
          />

          {/* Habits Section */}
          <div id="tutorial-habits" className="space-y-3">
            {/* Habits Header */}
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <span className="text-lg">🎯</span>
                <h3 className="text-base font-bold text-zinc-100">{t("sections.habits")}</h3>
                <span className="px-2 py-0.5 rounded-full bg-primary-900/30 text-xs font-semibold text-primary-400">
                  {d.completedCount}/{d.totalCount}
                </span>
              </div>
              <div className="flex items-center gap-1">
                <button
                  onClick={() => d.setIsHabitManagementOpen(true)}
                  className="p-2.5 rounded-lg hover:bg-zinc-800 transition-colors text-zinc-400 hover:text-zinc-200"
                  title={t("habits.manageTitle")}
                >
                  <Settings className="w-4 h-4" />
                </button>
                <button
                  onClick={() => d.setIsHabitFormOpen(true)}
                  className="p-2.5 rounded-lg hover:bg-zinc-800 transition-colors text-zinc-400 hover:text-zinc-200"
                  title={t("habits.newHabit")}
                >
                  <Plus className="w-4 h-4" />
                </button>
              </div>
            </div>

            {d.totalCount === 0 ? (
              <Card className="p-8 text-center">
                <Target className="w-14 h-14 text-zinc-300 dark:text-zinc-700 mx-auto mb-4" />
                <p className="text-zinc-500 mb-5 text-base">{t("habits.empty")}</p>
                <Button variant="secondary" size="lg" className="gap-2" onClick={() => d.setIsHabitFormOpen(true)}>
                  <Plus className="w-5 h-5" />
                  {t("habits.createFirst")}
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
                  <h3 className="text-base font-bold text-zinc-100">{t("sections.medicines")}</h3>
                  <span className="px-2 py-0.5 rounded-full bg-blue-900/30 text-xs font-semibold text-blue-400">
                    {d.medicineHabits.filter(m => m.completedToday).length}/{d.medicineHabits.length}
                  </span>
                </div>
                <button
                  onClick={() => { d.setDefaultHabitCategory("medicine"); d.setIsHabitFormOpen(true); }}
                  className="p-2.5 rounded-lg hover:bg-zinc-800 transition-colors text-zinc-400 hover:text-zinc-200"
                  title={t("medicines.newMedicine")}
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
                <h3 className="text-base font-bold text-zinc-100">{t("sections.tasks")}</h3>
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
                { label: t("tasks.filterYesterday"), offset: -1 },
                { label: t("tasks.filterToday"), offset: 0 },
                { label: t("tasks.filterTomorrow"), offset: 1 },
                { label: t("tasks.filterPlus2d"), offset: 2 },
              ].map(({ label, offset }) => {
                const target = new Date();
                target.setDate(target.getDate() + offset);
                const targetStr = target.toISOString().split("T")[0];
                const isActive = offset === 0 ? !d.taskDateFilter : d.taskDateFilter === targetStr;
                return (
                  <button
                    key={offset}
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
                      title={t("tasks.listView")}
                    >
                      <List className="w-4 h-4" />
                    </button>
                    <button
                      onClick={() => d.setTaskViewMode("timeline")}
                      className={`p-2 rounded-lg transition-colors ${d.taskViewMode === "timeline" ? "bg-primary-950/30 text-primary-400" : "text-zinc-500 hover:text-zinc-300"}`}
                      title={t("tasks.timelineView")}
                    >
                      <Clock className="w-4 h-4" />
                    </button>
                  </>
                )}
                <button
                  onClick={() => d.setIsTaskFormOpen(true)}
                  className="p-2.5 rounded-lg hover:bg-zinc-800 transition-colors text-zinc-400 hover:text-zinc-200"
                  title={t("tasks.newTask")}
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
                <p className="text-sm text-zinc-500 mb-3">{t("tasks.empty")}</p>
                <Button variant="secondary" size="sm" className="gap-2" onClick={() => d.setIsTaskFormOpen(true)}>
                  <Plus className="w-4 h-4" />
                  {t("tasks.createTask")}
                </Button>
              </Card>
            )}
          </div>

          {/* Upcoming Events - Mobile (módulo: agenda) */}
          {isEnabled("agenda") && (
            <UpcomingEventsCard onNavigate={() => d.setActiveTab("agenda")} refreshKey={d.eventRefreshKey} />
          )}

          {/* Água - Mobile (módulo: refeicao) */}
          {isEnabled("refeicao") && (
            <WaterCard
              onRefresh={d.handleWaterRefresh}
              refreshKey={d.waterRefreshKey}
              onNavigate={() => d.setActiveTab("meals")}
              onXpGain={(xp, coins) => {
                d.playRewardSound();
                d.addToast(t("toasts.waterLogged"), xp, coins);
              }}
            />
          )}

          {/* Macros & Calorias - Mobile (módulo: refeicao) */}
          {isEnabled("refeicao") && (
            <MacrosQuickCard
              refreshKey={d.macrosRefreshKey}
              onOpenMealPlan={() => d.setActiveTab("meals")}
            />
          )}

          {/* Finanças - Mobile (módulo: financeiro) */}
          {isEnabled("financeiro") && (
            <div id="tutorial-finance">
              <FinanceQuickCard
                onAddTransaction={() => d.setIsTransactionFormOpen(true)}
                refreshKey={d.financeRefreshKey}
                onCategoryClick={(name, emoji, color) => d.setFinanceDrillDown({ name, emoji, color })}
                onNavigate={() => d.setActiveTab("finance")}
              />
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

          {/* AI Insights - Mobile */}
          <AiInsightCard
            title={t("aiInsight.generalTitle")}
            apiEndpoint="/api/dashboard/ai-insights"
            accentColor="primary"
            onViewDetails={(analysis) => {
              d.setDashboardAiAnalysis(analysis);
              d.setIsDashboardAiModalOpen(true);
            }}
          />

          {/* Training Widget - Mobile (módulo: treino) */}
          {isEnabled("treino") && (
            <TrainingWidget onNavigate={() => d.setActiveTab("training")} />
          )}

          {/* Estudos Widget - Mobile (módulo: estudos) */}
          {isEnabled("estudos") && (
            <EstudosWidget onNavigate={() => d.setActiveTab("estudos")} />
          )}

          {/* Room Preview - Mobile */}
          <RoomWidget prefetchedRoom={d.roomData} prefetchedHasRoom={d.roomLoaded ? d.hasRoom : undefined} />
        </div>
      </PullToRefresh>
    </div>
  );
}
