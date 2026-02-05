export default function MonthLoading() {
  return (
    <div className="max-w-4xl mx-auto px-4 py-6 space-y-6">
      {/* Header skeleton */}
      <div className="flex items-center justify-between">
        <div className="w-8 h-8 bg-zinc-200 dark:bg-zinc-700 rounded animate-pulse" />
        <div className="w-32 h-8 bg-zinc-200 dark:bg-zinc-700 rounded animate-pulse" />
        <div className="w-8 h-8 bg-zinc-200 dark:bg-zinc-700 rounded animate-pulse" />
      </div>

      {/* Grid skeleton */}
      <div className="bg-white dark:bg-zinc-800 rounded-lg border border-zinc-200 dark:border-zinc-700 overflow-hidden">
        <div className="overflow-x-auto">
          <div className="min-w-max p-4 space-y-2">
            {/* Header row */}
            <div className="flex gap-2">
              <div className="w-32 h-8 bg-zinc-100 dark:bg-zinc-700/50 rounded animate-pulse" />
              {Array.from({ length: 31 }).map((_, i) => (
                <div key={i} className="w-8 h-8 bg-zinc-100 dark:bg-zinc-700/50 rounded animate-pulse" />
              ))}
            </div>

            {/* Habit rows */}
            {Array.from({ length: 5 }).map((_, i) => (
              <div key={i} className="flex gap-2">
                <div className="w-32 h-8 bg-zinc-100 dark:bg-zinc-700/50 rounded animate-pulse" />
                {Array.from({ length: 31 }).map((_, j) => (
                  <div key={j} className="w-8 h-8 bg-zinc-50 dark:bg-zinc-800/50 rounded animate-pulse" />
                ))}
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* Summary skeleton */}
      <div className="bg-white dark:bg-zinc-800 rounded-lg border border-zinc-200 dark:border-zinc-700 p-4">
        <div className="w-40 h-6 bg-zinc-200 dark:bg-zinc-700 rounded animate-pulse mb-4" />
        <div className="grid grid-cols-3 gap-4 mb-4">
          {Array.from({ length: 3 }).map((_, i) => (
            <div key={i} className="text-center space-y-2">
              <div className="w-12 h-8 bg-zinc-200 dark:bg-zinc-700 rounded animate-pulse mx-auto" />
              <div className="w-20 h-4 bg-zinc-200 dark:bg-zinc-700 rounded animate-pulse mx-auto" />
            </div>
          ))}
        </div>
        <div className="w-full h-2 bg-zinc-200 dark:bg-zinc-700 rounded-full animate-pulse" />
      </div>
    </div>
  );
}
