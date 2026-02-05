export default function HomeLoading() {
  return (
    <div className="max-w-md mx-auto px-4 py-6 space-y-6 mb-20">
      {/* Mission Card Skeleton */}
      <div className="bg-white dark:bg-zinc-800 rounded-lg border-2 border-zinc-300 dark:border-zinc-700 overflow-hidden">
        <div className="p-6 space-y-4">
          <div className="flex items-start justify-between">
            <div className="space-y-2 flex-1">
              <div className="w-48 h-8 bg-zinc-200 dark:bg-zinc-700 rounded animate-pulse" />
              <div className="w-32 h-4 bg-zinc-200 dark:bg-zinc-700 rounded animate-pulse" />
            </div>
            <div className="w-16 h-16 bg-zinc-200 dark:bg-zinc-700 rounded-full animate-pulse" />
          </div>

          <div className="space-y-3">
            <div className="flex items-center justify-between">
              <div className="w-32 h-4 bg-zinc-200 dark:bg-zinc-700 rounded animate-pulse" />
              <div className="w-24 h-4 bg-zinc-200 dark:bg-zinc-700 rounded animate-pulse" />
            </div>
            <div className="h-3 bg-zinc-200 dark:bg-zinc-700 rounded-full animate-pulse" />
          </div>

          <div className="w-full h-12 bg-zinc-200 dark:bg-zinc-700 rounded-lg animate-pulse" />
        </div>
      </div>

      {/* Quick Actions Skeleton */}
      <div className="space-y-3">
        <div className="w-32 h-6 bg-zinc-200 dark:bg-zinc-700 rounded animate-pulse" />
        <div className="grid grid-cols-2 gap-3">
          {Array.from({ length: 4 }).map((_, i) => (
            <div
              key={i}
              className="h-24 bg-zinc-100 dark:bg-zinc-800 border border-zinc-200 dark:border-zinc-700 rounded-lg animate-pulse"
            />
          ))}
        </div>
      </div>

      {/* Summary Cards Skeleton */}
      <div className="grid grid-cols-3 gap-2">
        {Array.from({ length: 3 }).map((_, i) => (
          <div
            key={i}
            className="h-20 bg-zinc-100 dark:bg-zinc-800 border border-zinc-200 dark:border-zinc-700 rounded-lg animate-pulse"
          />
        ))}
      </div>

      {/* Habits Section Skeleton */}
      <div className="space-y-3">
        <div className="w-40 h-6 bg-zinc-200 dark:bg-zinc-700 rounded animate-pulse" />
        <div className="space-y-2">
          {Array.from({ length: 5 }).map((_, i) => (
            <div
              key={i}
              className="h-16 bg-zinc-100 dark:bg-zinc-800 border border-zinc-200 dark:border-zinc-700 rounded-lg animate-pulse"
            />
          ))}
        </div>
      </div>
    </div>
  );
}
