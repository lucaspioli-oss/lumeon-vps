"use client";

import { createContext, useContext, useState, useEffect, useCallback } from "react";

export type TabId = "home" | "month" | "agenda" | "finance" | "meals" | "room" | "tools" | "training" | "estudos";

const TAB_TO_PATH: Record<TabId, string> = {
  home: "/dash",
  month: "/month",
  agenda: "/agenda",
  finance: "/finance",
  meals: "/meals",
  room: "/room",
  tools: "/tools",
  training: "/training",
  estudos: "/estudos",
};

const PATH_TO_TAB: Record<string, TabId> = {
  "/": "home",
  "/dash": "home",
  "/month": "month",
  "/agenda": "agenda",
  "/finance": "finance",
  "/meals": "meals",
  "/room": "room",
  "/tools": "tools",
  "/training": "training",
  "/estudos": "estudos",
};

interface TabContextValue {
  activeTab: TabId;
  setActiveTab: (tab: TabId) => void;
}

const TabContext = createContext<TabContextValue | null>(null);

export function TabProvider({
  children,
}: {
  children: React.ReactNode;
}) {
  const [activeTab, setActiveTabState] = useState<TabId>("home");

  // Sync tab from URL after hydration
  useEffect(() => {
    const tab = PATH_TO_TAB[window.location.pathname];
    if (tab) setActiveTabState(tab);
  }, []);

  const setActiveTab = useCallback((tab: TabId) => {
    setActiveTabState(tab);
    const path = TAB_TO_PATH[tab];
    if (window.location.pathname !== path) {
      window.history.pushState(null, "", path);
    }
  }, []);

  // Handle browser back/forward
  useEffect(() => {
    const handlePopState = () => {
      const tab = PATH_TO_TAB[window.location.pathname];
      if (tab) {
        setActiveTabState(tab);
      }
    };
    window.addEventListener("popstate", handlePopState);
    return () => window.removeEventListener("popstate", handlePopState);
  }, []);

  return (
    <TabContext.Provider value={{ activeTab, setActiveTab }}>
      {children}
    </TabContext.Provider>
  );
}

export function useTab() {
  const ctx = useContext(TabContext);
  if (!ctx) throw new Error("useTab must be used within TabProvider");
  return ctx;
}

export { PATH_TO_TAB };
