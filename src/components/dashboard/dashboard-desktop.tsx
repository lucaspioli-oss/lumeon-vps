"use client";

import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { HabitList } from "@/components/habits/habit-list";
import { MissionCard } from "@/components/ui/mission-card";
// CollapsibleSection removed — now using inline headers
import { FinanceQuickCard } from "@/components/finance/finance-quick-card";
import { MealQuickCard } from "@/components/meals/meal-quick-card";
import { MacrosQuickCard } from "@/components/dashboard/macros-quick-card";
import { WaterCard } from "@/components/meals/water-card";
import { MedicineChecklistCard } from "@/components/meals/medicine-checklist-card";
import { TaskQuickCard } from "@/components/tasks/task-quick-card";
import { TaskCard } from "@/components/tasks/task-card-habit-style";
import { SortableList } from "@/components/ui/sortable-list";
import { ReminderCard } from "@/components/reminders/reminder-card";
import { StatsInsightCard } from "@/components/dashboard/stats-insight-card";
import { HabitsInsightCard } from "@/components/dashboard/habits-insight-card";
import { DashboardGrid } from "@/components/dashboard/dashboard-grid";
import { WorkTimerWidget } from "@/components/dashboard/work-timer-widget";
import { VoiceCommandCard } from "@/components/dashboard/voice-command-card";
import { AiInsightCard } from "@/components/ui/ai-insight-card";
import { DailyScoreCard } from "@/components/dashboard/daily-score-card";
import { UpcomingEventsCard } from "@/components/dashboard/upcoming-events-card";
import { MiniStreakHeatmap } from "@/components/dashboard/mini-streak-heatmap";
import { ActivityFeedCard } from "@/components/dashboard/activity-feed-card";
import { FocusScoreCard } from "@/components/dashboard/focus-score-card";
import { RoomWidget } from "@/components/dashboard/room-widget";
import { TrainingWidget } from "@/components/dashboard/training-widget";
import { EstudosWidget } from "@/components/dashboard/estudos-widget";
import { DayTimeline } from "@/components/tasks/day-timeline";
import { Plus, DollarSign, UtensilsCrossed, CheckSquare, Target, Bell, List, Clock, MessageSquare, X, Settings } from "lucide-react";
import { useTranslations } from "next-intl";
import type { DashboardState } from "@/hooks/use-dashboard";

export function DashboardDesktop({ d }: { d: DashboardState }) {
  const t = useTranslations("dashboard");
  const tc = useTranslations("common");
  return (
    <div className="hidden lg:block">
      <DashboardGrid
        widgets={{
          "ai-insights": (
            <AiInsightCard
              title={t("aiInsight.generalTitle")}
              apiEndpoint="/api/dashboard/ai-insights"
              accentColor="primary"
              onViewDetails={(analysis) => {
                d.setDashboardAiAnalysis(analysis);
                d.setIsDashboardAiModalOpen(true);
              }}
            />
          ),
          "stats-insight": (
            <div id="tutorial-stats">
              <StatsInsightCard
                totalXp={d.stats?.totalXp || 0}
                totalCoins={d.stats?.totalCoins || 0}
                level={d.stats?.level || 1}
                title={d.stats?.title || "Iniciante"}
                xpToday={d.xpToday}
                coinsToday={d.coinsToday}
              />
            </div>
          ),
          "habits-insight": (
            <HabitsInsightCard
              completed={d.completedCount}
              total={d.totalCount}
              streak={d.stats?.globalStreak || 0}
              bestStreak={d.stats?.bestStreak || 0}
              perfectStreak={d.stats?.perfectStreak || 0}
              shields={d.stats?.streakShields || 0}
              coins={d.stats?.totalCoins || 0}
              strugglingCount={d.strugglingHabitsCount}
              todayHasFullCompletion={d.todayHasFullCompletion}
              onShieldBought={d.handleShieldBought}
            />
          ),
          "mission": (
            <div className="space-y-6">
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
                <div className="p-3 bg-orange-500/10 border border-orange-500/30 rounded-lg space-y-2">
                  <div className="flex items-center gap-2">
                    <CheckSquare className="w-4 h-4 text-orange-400 flex-shrink-0" />
                    <span className="text-sm font-medium text-orange-300">
                      {t("tasks.yesterdayPending", { count: d.tasksYesterday.length })}
                    </span>
                  </div>
                  {d.tasksYesterday.map(task => (
                    <div key={task.id} className="flex items-center gap-2 pl-6">
                      <span className="text-sm text-zinc-600 dark:text-zinc-300 truncate flex-1">{task.title}</span>
                      <Button size="sm" variant="ghost" onClick={() => d.handleAddYesterdayTask(task)} className="text-xs text-orange-400 hover:text-orange-300 px-2 h-7 flex-shrink-0">
                        {tc("add")}
                      </Button>
                      <button onClick={() => d.handleDismissYesterdayTask(task.id)} className="text-zinc-500 hover:text-zinc-700 dark:hover:text-zinc-300 p-1 flex-shrink-0">
                        ✕
                      </button>
                    </div>
                  ))}
                </div>
              )}

              {/* WhatsApp banner removed — now in today-client.tsx */}
            </div>
          ),
          "habits-list": (
            <div id="tutorial-habits" className="space-y-5">
              {/* Habits Header */}
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <span className="text-base">🎯</span>
                  <h3 className="text-sm font-bold text-zinc-100">{t("sections.habits")}</h3>
                  <span className="px-1.5 py-0.5 rounded-full bg-primary-900/30 text-[11px] font-semibold text-primary-400">
                    {d.completedCount}/{d.totalCount}
                  </span>
                </div>
                <div className="flex items-center gap-0.5">
                  <button
                    onClick={() => d.setIsHabitManagementOpen(true)}
                    className="p-1.5 rounded-lg hover:bg-zinc-800 transition-colors text-zinc-400 hover:text-zinc-200"
                    title={t("habits.manageTitle")}
                  >
                    <Settings className="w-3.5 h-3.5" />
                  </button>
                  <button
                    onClick={() => d.setIsHabitFormOpen(true)}
                    className="p-1.5 rounded-lg hover:bg-zinc-800 transition-colors text-zinc-400 hover:text-zinc-200"
                    title={t("habits.newHabit")}
                  >
                    <Plus className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>

              {d.totalCount === 0 ? (
                <Card className="p-8 text-center">
                  <Target className="w-12 h-12 text-zinc-700 mx-auto mb-3" />
                  <p className="text-zinc-500 mb-4">{t("habits.empty")}</p>
                  <Button variant="secondary" size="sm" className="gap-2" onClick={() => d.setIsHabitFormOpen(true)}>
                    <Plus className="w-4 h-4" />
                    {t("habits.createFirst")}
                  </Button>
                </Card>
              ) : (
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
                      onReorder={d.handleReorderHabits}
                      disabled={d.isDayPending}
                      serverDate={d.today}
                    />
                  )}
                </div>
              )}

              {/* Medicine Section */}
              {d.medicineHabits.length > 0 && (
                <div className="space-y-2">
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-2">
                      <span className="text-base">💊</span>
                      <h3 className="text-sm font-bold text-zinc-100">{t("sections.medicines")}</h3>
                      <span className="px-1.5 py-0.5 rounded-full bg-blue-900/30 text-[11px] font-semibold text-blue-400">
                        {d.medicineHabits.filter(m => m.completedToday).length}/{d.medicineHabits.length}
                      </span>
                    </div>
                    <button
                      onClick={() => { d.setDefaultHabitCategory("medicine"); d.setIsHabitFormOpen(true); }}
                      className="p-1.5 rounded-lg hover:bg-zinc-800 transition-colors text-zinc-400 hover:text-zinc-200"
                      title={t("medicines.newMedicine")}
                    >
                      <Plus className="w-3.5 h-3.5" />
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
              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <span className="text-base">☑️</span>
                    <h3 className="text-sm font-bold text-zinc-100">{t("sections.tasks")}</h3>
                    {d.tasksToday.length > 0 && (
                      <span className="px-1.5 py-0.5 rounded-full bg-primary-900/30 text-[11px] font-semibold text-primary-400">
                        {d.tasksToday.filter(t => t.completed).length}/{d.tasksToday.length}
                      </span>
                    )}
                    {/* Filtro de data */}
                    <div className="flex items-center gap-0.5 ml-1">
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
                            className={`px-1.5 py-0.5 rounded-md text-[10px] font-medium transition-colors ${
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
                  </div>
                  <div className="flex items-center gap-0.5">
                    {d.tasksToday.length > 0 && (
                      <>
                        <button
                          onClick={() => d.setTaskViewMode("list")}
                          className={`p-1.5 rounded-lg transition-colors ${d.taskViewMode === "list" ? "bg-primary-950/30 text-primary-400" : "text-zinc-500 hover:text-zinc-300"}`}
                          title={t("tasks.listView")}
                        >
                          <List className="w-3.5 h-3.5" />
                        </button>
                        <button
                          onClick={() => d.setTaskViewMode("timeline")}
                          className={`p-1.5 rounded-lg transition-colors ${d.taskViewMode === "timeline" ? "bg-primary-950/30 text-primary-400" : "text-zinc-500 hover:text-zinc-300"}`}
                          title={t("tasks.timelineView")}
                        >
                          <Clock className="w-3.5 h-3.5" />
                        </button>
                      </>
                    )}
                    <button
                      onClick={() => d.setIsTaskFormOpen(true)}
                      className="p-1.5 rounded-lg hover:bg-zinc-800 transition-colors text-zinc-400 hover:text-zinc-200"
                      title={t("tasks.newTask")}
                    >
                      <Plus className="w-3.5 h-3.5" />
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
                  <Card className="p-5 text-center">
                    <p className="text-sm text-zinc-500 mb-3">{t("tasks.empty")}</p>
                    <Button variant="secondary" size="sm" className="gap-2" onClick={() => d.setIsTaskFormOpen(true)}>
                      <Plus className="w-4 h-4" />
                      {t("tasks.createTask")}
                    </Button>
                  </Card>
                )}
              </div>
            </div>
          ),
          "finance-dashboard": (
            <FinanceQuickCard
              onAddTransaction={() => d.setIsTransactionFormOpen(true)}
              refreshKey={d.financeRefreshKey}
              onCategoryClick={(name, emoji, color) => d.setFinanceDrillDown({ name, emoji, color })}
              onNavigate={() => d.setActiveTab("finance")}
            />
          ),
          "quick-actions": (
            <Card className="p-4">
              <h3 className="font-semibold text-zinc-800 dark:text-zinc-100 mb-3 text-sm">{t("quickActions.title")}</h3>
              <div className="space-y-2">
                <button
                  onClick={() => d.setIsTaskFormOpen(true)}
                  className="w-full p-3 rounded-lg bg-zinc-100 dark:bg-zinc-800 hover:bg-zinc-200 dark:hover:bg-zinc-700 transition-colors flex items-center gap-3"
                >
                  <CheckSquare className="w-4 h-4 text-primary-400" />
                  <span className="text-sm text-zinc-800 dark:text-zinc-100">{t("quickActions.tasksAndEvents")}</span>
                </button>
                <button
                  onClick={() => d.setIsTransactionFormOpen(true)}
                  className="w-full p-3 rounded-lg bg-zinc-100 dark:bg-zinc-800 hover:bg-zinc-200 dark:hover:bg-zinc-700 transition-colors flex items-center gap-3"
                >
                  <DollarSign className="w-4 h-4 text-green-400" />
                  <span className="text-sm text-zinc-800 dark:text-zinc-100">{t("quickActions.addTransaction")}</span>
                </button>
                <button
                  onClick={() => d.setIsMealFormOpen(true)}
                  className="w-full p-3 rounded-lg bg-zinc-100 dark:bg-zinc-800 hover:bg-zinc-200 dark:hover:bg-zinc-700 transition-colors flex items-center gap-3"
                >
                  <UtensilsCrossed className="w-4 h-4 text-orange-400" />
                  <span className="text-sm text-zinc-800 dark:text-zinc-100">{t("quickActions.logMeal")}</span>
                </button>
                <button
                  onClick={() => d.setIsWaterModalOpen(true)}
                  className="w-full p-3 rounded-lg bg-zinc-100 dark:bg-zinc-800 hover:bg-zinc-200 dark:hover:bg-zinc-700 transition-colors flex items-center gap-3"
                >
                  <span className="text-lg">💧</span>
                  <span className="text-sm text-zinc-800 dark:text-zinc-100">{t("quickActions.logWater")}</span>
                </button>
                <button
                  onClick={() => d.setIsReminderFormOpen(true)}
                  className="w-full p-3 rounded-lg bg-zinc-100 dark:bg-zinc-800 hover:bg-zinc-200 dark:hover:bg-zinc-700 transition-colors flex items-center gap-3"
                >
                  <Bell className="w-4 h-4 text-amber-400" />
                  <span className="text-sm text-zinc-800 dark:text-zinc-100">{t("quickActions.newReminder")}</span>
                </button>
                <button
                  onClick={() => d.setIsHabitManagementOpen(true)}
                  className="w-full p-3 rounded-lg bg-zinc-100 dark:bg-zinc-800 hover:bg-zinc-200 dark:hover:bg-zinc-700 transition-colors flex items-center gap-3"
                >
                  <Target className="w-4 h-4 text-purple-400" />
                  <span className="text-sm text-zinc-800 dark:text-zinc-100">{t("quickActions.manageHabits")}</span>
                </button>
              </div>
            </Card>
          ),
          "tasks-quick": (
            <TaskQuickCard
              tasks={d.tasksToday}
              onAddTask={() => d.setIsTaskFormOpen(true)}
              onToggleTask={d.handleToggleTask}
            />
          ),
          "meals-quick": (
            <MealQuickCard
              onAddMeal={() => d.setIsMealFormOpen(true)}
              refreshKey={d.mealRefreshKey}
              onNavigate={() => d.setActiveTab("meals")}
              onOpenMealPlan={() => d.setActiveTab("meals")}
            />
          ),
          "macros": (
            <MacrosQuickCard
              refreshKey={d.macrosRefreshKey}
              onOpenMealPlan={() => d.setActiveTab("meals")}
            />
          ),
          "water": (
            <WaterCard
              onRefresh={d.handleWaterRefresh}
              refreshKey={d.waterRefreshKey}
              onNavigate={() => d.setActiveTab("meals")}
              onXpGain={(xp, coins) => {
                d.playRewardSound();
                d.addToast(t("toasts.waterLogged"), xp, coins);
              }}
            />
          ),
          "reminders": (
            <ReminderCard
              onAdd={() => d.setIsReminderFormOpen(true)}
              onResolveWithAmount={d.handleReminderResolveWithAmount}
              onXpGain={d.handleReminderXpGain}
              refreshKey={d.reminderRefreshKey}
            />
          ),
          "work-timer": <WorkTimerWidget />,
          "voice-command": <VoiceCommandCard />,
          "daily-score": (
            <DailyScoreCard
              habits={d.habits}
              tasks={d.tasksToday}
              completionsToday={d.completionsToday}
              day={d.day}
              waterRefreshKey={d.waterRefreshKey}
              mealRefreshKey={d.mealRefreshKey}
            />
          ),
          "upcoming-events": (
            <UpcomingEventsCard onNavigate={() => d.setActiveTab("agenda")} refreshKey={d.eventRefreshKey} />
          ),
          "streak-heatmap": (
            <MiniStreakHeatmap
              streak={d.stats?.globalStreak || 0}
              bestStreak={d.stats?.bestStreak}
            />
          ),
          "activity-feed": (
            <ActivityFeedCard
              habits={d.habits}
              tasksToday={d.tasksToday}
              completionsToday={d.completionsToday}
              day={d.day}
              today={d.today}
            />
          ),
          "focus-score": <FocusScoreCard />,
          "room-preview": <RoomWidget prefetchedRoom={d.roomData} prefetchedHasRoom={d.roomLoaded ? d.hasRoom : undefined} />,
          "training": <TrainingWidget onNavigate={() => d.setActiveTab("training")} />,
          "estudos": <EstudosWidget onNavigate={() => d.setActiveTab("estudos")} />,
        }}
      />
    </div>
  );
}
