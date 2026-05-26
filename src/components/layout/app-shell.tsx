"use client";

import { useState, useEffect } from "react";
import dynamic from "next/dynamic";
import { useTab, type TabId } from "@/contexts/tab-context";
import { TabLoading } from "@/components/ui/tab-loading";
import TodayPageClient from "@/app/today-client";

const MonthPage = dynamic(() => import("@/app/month/month-client"), {
  loading: () => <TabLoading />,
  ssr: false,
});

const FinancePage = dynamic(() => import("@/app/finance/finance-client"), {
  loading: () => <TabLoading />,
  ssr: false,
});

const MealsPage = dynamic(() => import("@/app/meals/meals-client"), {
  loading: () => <TabLoading />,
  ssr: false,
});

const AnalyticsPage = dynamic(() => import("@/app/analytics/analytics-client"), {
  loading: () => <TabLoading />,
  ssr: false,
});

const ToolsPage = dynamic(() => import("@/app/tools/tools-client"), {
  loading: () => <TabLoading />,
  ssr: false,
});

const AgendaPage = dynamic(() => import("@/app/agenda/agenda-client"), {
  loading: () => <TabLoading />,
  ssr: false,
});

const RoomPage = dynamic(() => import("@/app/room/room-client"), {
  loading: () => <TabLoading />,
  ssr: false,
});

const TrainingPage = dynamic(() => import("@/app/training/training-client"), {
  loading: () => <TabLoading />,
  ssr: false,
});

const EstudosPage = dynamic(() => import("@/app/estudos/estudos-client"), {
  loading: () => <TabLoading />,
  ssr: false,
});

const TAB_COMPONENTS: Record<TabId, React.ComponentType> = {
  home: TodayPageClient,
  month: MonthPage,
  agenda: AgendaPage,
  finance: FinancePage,
  meals: MealsPage,
  analytics: AnalyticsPage,
  room: RoomPage,
  tools: ToolsPage,
  training: TrainingPage,
  estudos: EstudosPage,
};

const TAB_ORDER: TabId[] = ["home", "month", "agenda", "finance", "meals", "analytics", "room", "tools", "training", "estudos"];

export function AppShell() {
  const { activeTab } = useTab();
  const [mountedTabs, setMountedTabs] = useState<Set<TabId>>(() => new Set([activeTab]));

  // Mount a tab the first time it becomes active
  useEffect(() => {
    setMountedTabs((prev) => {
      if (prev.has(activeTab)) return prev;
      const next = new Set(prev);
      next.add(activeTab);
      return next;
    });
  }, [activeTab]);

  return (
    <>
      {TAB_ORDER.map((tabId) => {
        if (!mountedTabs.has(tabId)) return null;
        const Component = TAB_COMPONENTS[tabId];
        return (
          <div
            key={tabId}
            style={{ display: activeTab === tabId ? "block" : "none" }}
          >
            <Component />
          </div>
        );
      })}
    </>
  );
}
