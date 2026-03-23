"use client";

import dynamic from "next/dynamic";
import { useState, useEffect, useCallback } from "react";
import { Header } from "@/components/layout/header";
import { ToastContainer } from "@/components/ui/toast";
import { CheckInPromptModal } from "@/components/ui/check-in-prompt-modal";
import { WaterQuickModal } from "@/components/meals/water-quick-modal";
import { DashboardDesktopSkeleton, DashboardMobileSkeleton } from "@/components/ui/widget-skeletons";
import { DashboardDesktop } from "@/components/dashboard/dashboard-desktop";
import { DashboardMobile } from "@/components/dashboard/dashboard-mobile";
import { useDashboard } from "@/hooks/use-dashboard";
import { AlertTriangle, X } from "lucide-react";

const MAINTENANCE_NOTICE_KEY = "lumeon_maintenance_notice_mar17_v1";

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
  const [showMaintenanceNotice, setShowMaintenanceNotice] = useState(false);
  const [pendingGift, setPendingGift] = useState<null | { id: string; coins: number; message: string | null; roomChoices: number; charChoices: number }>(null);
  const [giftRooms, setGiftRooms] = useState<any[]>([]);
  const [giftChars, setGiftChars] = useState<any[]>([]);

  useEffect(() => {
    if (!localStorage.getItem(MAINTENANCE_NOTICE_KEY)) {
      setShowMaintenanceNotice(true);
    }
  }, []);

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

  const dismissMaintenanceNotice = () => {
    localStorage.setItem(MAINTENANCE_NOTICE_KEY, "1");
    setShowMaintenanceNotice(false);
  };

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

      {/* Aviso de manutenção — aparece 1x por usuário */}
      {showMaintenanceNotice && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm">
          <div className="bg-[#0F172A] border border-orange-500/40 rounded-2xl p-6 max-w-md w-full shadow-2xl">
            <div className="flex items-start gap-4">
              <div className="w-10 h-10 bg-orange-500/20 rounded-xl flex items-center justify-center shrink-0">
                <AlertTriangle size={20} className="text-orange-400" />
              </div>
              <div className="flex-1">
                <h2 className="text-base font-bold text-white mb-2">Aviso importante</h2>
                <p className="text-sm text-[#8A8F98] leading-relaxed mb-3">
                  Devido a uma alteração técnica no sistema, os dados cadastrados no dia{" "}
                  <strong className="text-white">16 de março de 2026</strong> foram perdidos.
                </p>
                <p className="text-sm text-[#8A8F98] leading-relaxed">
                  Pedimos sinceras desculpas pelo inconveniente. Seus dados anteriores a essa data estão intactos e o sistema está funcionando normalmente.
                </p>
              </div>
            </div>
            <button
              onClick={dismissMaintenanceNotice}
              className="mt-5 w-full py-2.5 bg-primary-600 hover:bg-primary-700 text-white text-sm font-medium rounded-xl transition-colors"
            >
              Entendi
            </button>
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
