"use client";

function S({ className = "" }: { className?: string }) {
  return <div className={`bg-surface-skeleton rounded skeleton-shimmer ${className}`} />;
}

function SkeletonCard({ children, className = "" }: { children: React.ReactNode; className?: string }) {
  return (
    <div className={`bg-surface-card rounded-xl border border-zinc-800/40 p-4 space-y-3 ${className}`}>
      {children}
    </div>
  );
}

export function MissionSkeleton() {
  return (
    <SkeletonCard>
      <div className="flex items-center gap-3">
        <S className="w-10 h-10 rounded-full flex-shrink-0" />
        <div className="flex-1 space-y-2">
          <S className="h-4 w-32" />
          <S className="h-3 w-48" />
        </div>
      </div>
      <S className="h-10 w-full rounded-lg" />
    </SkeletonCard>
  );
}

export function HabitsSkeleton() {
  return (
    <SkeletonCard className="space-y-2">
      <div className="flex items-center justify-between mb-2">
        <S className="h-4 w-24" />
        <S className="h-4 w-16" />
      </div>
      {[1, 2, 3, 4].map((i) => (
        <div key={i} className="flex items-center gap-3 py-2">
          <S className="w-8 h-8 rounded-lg flex-shrink-0" />
          <div className="flex-1 space-y-1.5">
            <S className="h-3.5 w-28" />
            <S className="h-1.5 w-full rounded-full" />
          </div>
          <S className="w-8 h-8 rounded-full flex-shrink-0" />
        </div>
      ))}
    </SkeletonCard>
  );
}

export function FinanceSkeleton() {
  return (
    <SkeletonCard>
      <S className="h-4 w-20" />
      <S className="h-24 w-full rounded-lg" />
      <div className="space-y-2">
        {[1, 2, 3].map((i) => (
          <div key={i} className="flex items-center gap-2">
            <S className="w-3 h-3 rounded-full flex-shrink-0" />
            <S className="h-3 flex-1" />
            <S className="h-3 w-12" />
          </div>
        ))}
      </div>
    </SkeletonCard>
  );
}

export function WaterSkeleton() {
  return (
    <SkeletonCard>
      <div className="flex items-center justify-between">
        <S className="h-4 w-16" />
        <S className="h-4 w-20" />
      </div>
      <S className="h-2 w-full rounded-full" />
      <div className="flex justify-center gap-2">
        <S className="h-9 w-16 rounded-lg" />
        <S className="h-9 w-16 rounded-lg" />
        <S className="h-9 w-16 rounded-lg" />
      </div>
    </SkeletonCard>
  );
}

export function RoomSkeleton() {
  return (
    <SkeletonCard className="p-0 overflow-hidden">
      <S className="h-32 w-full rounded-none" />
      <div className="p-3 space-y-2">
        <S className="h-3.5 w-24" />
        <S className="h-3 w-36" />
      </div>
    </SkeletonCard>
  );
}

export function ScoreSkeleton() {
  return (
    <SkeletonCard className="flex flex-col items-center gap-2">
      <S className="h-4 w-24" />
      <S className="h-10 w-16 rounded-lg" />
      <S className="h-2 w-full rounded-full" />
    </SkeletonCard>
  );
}

export function StatsInsightSkeleton() {
  return (
    <SkeletonCard>
      <div className="flex items-center gap-3">
        <S className="w-10 h-10 rounded-lg flex-shrink-0" />
        <div className="flex-1 space-y-1.5">
          <S className="h-4 w-20" />
          <S className="h-3 w-32" />
        </div>
      </div>
      <div className="grid grid-cols-3 gap-2">
        {[1, 2, 3].map((i) => (
          <div key={i} className="flex flex-col items-center gap-1">
            <S className="h-5 w-10" />
            <S className="h-3 w-8" />
          </div>
        ))}
      </div>
    </SkeletonCard>
  );
}

export function EventsSkeleton() {
  return (
    <SkeletonCard>
      <S className="h-4 w-28" />
      {[1, 2].map((i) => (
        <div key={i} className="flex items-center gap-3">
          <S className="w-1 h-8 rounded-full flex-shrink-0" />
          <div className="flex-1 space-y-1">
            <S className="h-3.5 w-32" />
            <S className="h-3 w-20" />
          </div>
        </div>
      ))}
    </SkeletonCard>
  );
}

export function ReminderSkeleton() {
  return (
    <SkeletonCard>
      <S className="h-4 w-20" />
      {[1, 2].map((i) => (
        <div key={i} className="flex items-center gap-3">
          <S className="w-5 h-5 rounded flex-shrink-0" />
          <div className="flex-1 space-y-1">
            <S className="h-3.5 w-28" />
            <S className="h-3 w-16" />
          </div>
        </div>
      ))}
    </SkeletonCard>
  );
}

export function MacrosSkeleton() {
  return (
    <SkeletonCard>
      <div className="flex items-center justify-between">
        <S className="h-4 w-16" />
        <S className="h-4 w-12" />
      </div>
      <div className="flex justify-center">
        <S className="w-20 h-20 rounded-full" />
      </div>
      <div className="grid grid-cols-3 gap-2">
        {[1, 2, 3].map((i) => (
          <div key={i} className="flex flex-col items-center gap-1">
            <S className="h-3 w-8" />
            <S className="h-4 w-10" />
          </div>
        ))}
      </div>
    </SkeletonCard>
  );
}

// Full dashboard skeleton layouts
export function DashboardDesktopSkeleton() {
  return (
    <div className="hidden lg:grid grid-cols-12 gap-6">
      <div className="col-span-3 space-y-4">
        <ScoreSkeleton />
        <StatsInsightSkeleton />
        <StatsInsightSkeleton />
      </div>
      <div className="col-span-6 space-y-4">
        <RoomSkeleton />
        <MissionSkeleton />
        <HabitsSkeleton />
        <EventsSkeleton />
      </div>
      <div className="col-span-3 space-y-4">
        <FinanceSkeleton />
        <MacrosSkeleton />
        <WaterSkeleton />
        <ReminderSkeleton />
      </div>
    </div>
  );
}

export function DashboardMobileSkeleton() {
  return (
    <div className="lg:hidden space-y-4">
      <MissionSkeleton />
      <ScoreSkeleton />
      <RoomSkeleton />
      <HabitsSkeleton />
      <EventsSkeleton />
      <MacrosSkeleton />
      <WaterSkeleton />
      <FinanceSkeleton />
      <ReminderSkeleton />
    </div>
  );
}
