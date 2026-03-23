"use client";

import { MapPin } from "lucide-react";
import { CardioView } from "./cardio/cardio-view";
import dynamic from "next/dynamic";

const TerritoryView = dynamic(
  () =>
    import("./territory/territory-view").then((m) => ({
      default: m.TerritoryView,
    })),
  {
    ssr: false,
    loading: () => (
      <div className="flex items-center justify-center py-12">
        <div className="w-8 h-8 border-2 border-primary-400 border-t-transparent rounded-full animate-spin" />
      </div>
    ),
  }
);

export function CardioTerritoryView() {
  return (
    <div className="space-y-6">
      <CardioView />

      {/* Territory Section */}
      <div className="border-t border-zinc-800 pt-6">
        <h3 className="text-sm font-semibold text-zinc-400 mb-4 flex items-center gap-2">
          <MapPin className="w-4 h-4" />
          Território
        </h3>
        <TerritoryView />
      </div>
    </div>
  );
}
