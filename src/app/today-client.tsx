"use client";

import dynamic from "next/dynamic";
import { useState, useEffect, useCallback } from "react";
import { Header } from "@/components/layout/header";
import { ToastContainer } from "@/components/ui/toast";
import { CommunityAnnouncementBanner } from "@/components/community/community-announcement-banner";
import { CheckInPromptModal } from "@/components/ui/check-in-prompt-modal";
import { WaterQuickModal } from "@/components/meals/water-quick-modal";
import { DashboardDesktopSkeleton, DashboardMobileSkeleton } from "@/components/ui/widget-skeletons";
import { DashboardDesktop } from "@/components/dashboard/dashboard-desktop";
import { DashboardMobile } from "@/components/dashboard/dashboard-mobile";
import { useDashboard } from "@/hooks/use-dashboard";
import { AlertTriangle } from "lucide-react";

// Lazy-load modais raramente usados (só baixam JS no primeiro click)
const HabitManagementModal = dynamic(() => import("@/components/habits/habit-management-modal").then(m => ({ default: m.HabitManagementModal })), { ssr: false });
const TransactionForm = dynamic(() => import("@/components/finance/transaction-form").then(m => ({ default: m.TransactionForm })), { ssr: false });
const CategoryTransactionsModal = dynamic(() => import("@/components/finance/category-transactions-modal").then(m => ({ default: m.CategoryTransactionsModal })), { ssr: false });
const MealForm = dynamic(() => import("@/components/meals/meal-form").then(m => ({ default: m.MealForm })), { ssr: false });
const DashboardAiInsightModal = dynamic(() => import("@/components/dashboard/dashboard-ai-insight-modal").then(m => ({ default: m.DashboardAiInsightModal })), { ssr: false });
const TaskForm = dynamic(() => import("@/components/tasks/task-form").then(m => ({ default: m.TaskForm })), { ssr: false });
const HabitForm = dynamic(() => import("@/components/habits/habit-form").then(m => ({ default: m.HabitForm })), { ssr: false });
const ReminderForm = dynamic(() => import("@/components/reminders/reminder-form").then(m => ({ default: m.ReminderForm })), { ssr: false });
const GiftModal = dynamic(() => import("@/components/gift/gift-modal").then(m => ({ default: m.GiftModal })), { ssr: false });

export default function TodayPage() {
  const d = useDashboard();
  const [pendingGift, setPendingGift] = useState<null | { id: string; coins: number; message: string | null; roomChoices: number; charChoices: number }>(null);
  const [giftRooms, setGiftRooms] = useState<any[]>([]);
  const [giftChars, setGiftChars] = useState<any[]>([]);

  useEffect(() => {
    fetch("/api/gifts/pending")
      .then(r => r.json())
      .then(data => {
        if (data.gift) {
          setPendingGift(data.gift);
          setGiftRooms(data.rooms ?? []);
          setGiftChars(data.characters ?? []);
        }
      })
      .catch(() => {});
  }, []);

  const handleClaimGift = useCallback(async (selectedRoomId: string, selectedCharId: string) => {
    if (!pendingGift) return;
    const res = await fetch("/api/gifts/claim", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ giftId: pendingGift.id, selectedRoomId, selectedCharId }),
    });
    if (!res.ok) throw new Error("Erro ao resgatar presente");
    const data = await res.json();
    setPendingGift(null);
    // Atualiza coins no dashboard
    if (data.totalCoins !== undefined && d.stats) {
      d.stats.totalCoins = data.totalCoins;
    }
  }, [pendingGift, d.stats]);

  if (d.loading) {
    return (
      <>
        <Header stats={null} streakAtRisk={false} userName={d.userName} userImage={d.userImage} />
        <main className="max-w-md lg:max-w-7xl mx-auto px-5 lg:px-4 py-8 lg:py-6 mb-24 lg:mb-20">
          <DashboardDesktopSkeleton />
          <DashboardMobileSkeleton />
        </main>
      </>
    );
  }

  return (
    <>
      <Header stats={d.stats} streakAtRisk={d.streakAtRisk} userName={d.userName} userImage={d.userImage} />
      <ToastContainer toasts={d.toasts} onClose={d.removeToast} />

      {/* Community announcement (lançamento da feature) — dismissible */}
      <CommunityAnnouncementBanner />

      {/* WhatsApp Reconnect Banner — GLOBAL, above everything */}
      {d.showWppBanner && (
        <div className="max-w-md lg:max-w-7xl mx-auto px-5 lg:px-4 pt-6">
          <div className="p-5 bg-emerald-500/15 border-2 border-emerald-500/40 rounded-2xl">
            <div className="flex items-start gap-4">
              <div className="w-12 h-12 bg-emerald-500/20 rounded-xl flex items-center justify-center flex-shrink-0">
                <AlertTriangle size={24} className="text-emerald-400" />
              </div>
              <div className="flex-1">
                <p className="text-base font-bold text-emerald-300">WhatsApp disponível novamente!</p>
                <p className="text-sm text-zinc-400 mt-1.5 leading-relaxed">
                  A funcionalidade do WhatsApp está de volta ao ar com melhorias de estabilidade e entrega.
                  Reconecte seu número para voltar a receber lembretes, check-ins e notificações personalizadas.
                </p>
                <button
                  onClick={() => d.router.push("/settings")}
                  className="mt-3 px-5 py-2 text-sm font-semibold bg-emerald-600 hover:bg-emerald-500 text-white rounded-xl transition-colors"
                >
                  Reconectar WhatsApp
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Gift Modal — não pode ser fechado, aparece até resgatar */}
      {pendingGift && (
        <GiftModal
          recipientName={d.userName ?? ""}
          coins={pendingGift.coins}
          message={pendingGift.message}
          rooms={giftRooms}
          characters={giftChars}
          onClaim={handleClaimGift}
        />
      )}

      {/* Lazy-loaded Modals */}
      {d.isDashboardAiModalOpen && d.dashboardAiAnalysis && (
        <DashboardAiInsightModal
          analysis={d.dashboardAiAnalysis as any}
          onClose={() => d.setIsDashboardAiModalOpen(false)}
        />
      )}
      <CheckInPromptModal
        isOpen={d.showCheckInPrompt}
        onClose={() => d.setShowCheckInPrompt(false)}
        onCheckIn={d.handleCheckInFromPrompt}
      />
      <TransactionForm
        isOpen={d.isTransactionFormOpen}
        onClose={() => {
          d.setIsTransactionFormOpen(false);
          d.setTransactionPrefillAmount(undefined);
          d.setTransactionPrefillNote(undefined);
        }}
        onSuccess={d.handleTransactionSuccess}
        onRefresh={() => d.setFinanceRefreshKey(prev => prev + 1)}
        prefillAmount={d.transactionPrefillAmount}
        prefillNote={d.transactionPrefillNote}
      />
      {d.financeDrillDown && (
        <CategoryTransactionsModal
          isOpen
          onClose={() => d.setFinanceDrillDown(null)}
          onRefresh={() => d.setFinanceRefreshKey((k: number) => k + 1)}
          categoryName={d.financeDrillDown.name}
          categoryEmoji={d.financeDrillDown.emoji}
          categoryColor={d.financeDrillDown.color}
          month={(() => { const n = new Date(); return `${n.getFullYear()}-${String(n.getMonth() + 1).padStart(2, "0")}`; })()}
          period="week"
        />
      )}
      <ReminderForm
        isOpen={d.isReminderFormOpen}
        onClose={() => d.setIsReminderFormOpen(false)}
        onSuccess={d.handleReminderSuccess}
      />
      <MealForm
        isOpen={d.isMealFormOpen}
        onClose={() => d.setIsMealFormOpen(false)}
        onSuccess={d.handleMealSuccess}
        onRefresh={() => d.setMealRefreshKey(prev => prev + 1)}
      />
      <TaskForm
        isOpen={d.isTaskFormOpen}
        onClose={() => { d.setIsTaskFormOpen(false); d.setEditingTask(null); }}
        onSuccess={d.handleTaskSuccess}
        defaultDate={d.today}
        editingTask={d.editingTask}
      />
      <HabitForm
        isOpen={d.isHabitFormOpen}
        onClose={() => { d.setIsHabitFormOpen(false); d.setDefaultHabitCategory(undefined); }}
        onSuccess={d.handleHabitSuccess}
        defaultCategory={d.defaultHabitCategory}
      />
      <HabitManagementModal
        isOpen={d.isHabitManagementOpen}
        onClose={() => d.setIsHabitManagementOpen(false)}
        onSuccess={d.handleHabitSuccess}
      />
      <WaterQuickModal
        isOpen={d.isWaterModalOpen}
        onClose={() => d.setIsWaterModalOpen(false)}
        onSuccess={d.handleWaterRefresh}
      />

      <main className="max-w-md lg:max-w-7xl mx-auto px-5 lg:px-4 py-8 lg:py-6 mb-24 lg:mb-20">
        <DashboardDesktop d={d} />
        <DashboardMobile d={d} />
      </main>
    </>
  );
}
