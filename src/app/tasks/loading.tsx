export default function TasksLoading() {
  return (
    <div className="max-w-7xl mx-auto px-4 py-6 space-y-6 mb-20">
      {/* Header skeleton */}
      <div className="flex items-center justify-between">
        <div className="space-y-2">
          <div className="w-64 h-8 bg-zinc-200 dark:bg-zinc-700 rounded animate-pulse" />
          <div className="w-48 h-4 bg-zinc-200 dark:bg-zinc-700 rounded animate-pulse" />
        </div>
        <div className="w-32 h-10 bg-zinc-200 dark:bg-zinc-700 rounded animate-pulse" />
      </div>

      {/* Week view skeleton */}
      <div className="grid grid-cols-1 md:grid-cols-7 gap-4">
        {Array.from({ length: 7 }).map((_, i) => (
          <div
            key={i}
            className="bg-zinc-50 dark:bg-zinc-900 rounded-lg p-4 min-h-[300px] space-y-3"
          >
            {/* Day header */}
            <div className="flex items-center justify-between">
              <div className="space-y-1">
                <div className="w-12 h-4 bg-zinc-200 dark:bg-zinc-700 rounded animate-pulse" />
                <div className="w-16 h-3 bg-zinc-200 dark:bg-zinc-700 rounded animate-pulse" />
              </div>
              <div className="w-6 h-6 bg-zinc-200 dark:bg-zinc-700 rounded animate-pulse" />
            </div>

            {/* Task cards skeleton */}
            {Array.from({ length: Math.floor(Math.random() * 3) + 1 }).map((_, j) => (
              <div
                key={j}
                className="bg-white dark:bg-zinc-800 rounded-lg p-3 space-y-2 border border-zinc-200 dark:border-zinc-700"
              >
                <div className="w-3/4 h-4 bg-zinc-200 dark:bg-zinc-700 rounded animate-pulse" />
                <div className="flex items-center gap-2">
                  <div className="w-4 h-4 bg-zinc-200 dark:bg-zinc-700 rounded animate-pulse" />
                  <div className="w-12 h-3 bg-zinc-200 dark:bg-zinc-700 rounded animate-pulse" />
                </div>
              </div>
            ))}
          </div>
        ))}
      </div>

      {/* Tips skeleton */}
      <div className="bg-zinc-100 dark:bg-zinc-800 rounded-lg p-4 space-y-2">
        <div className="w-24 h-5 bg-zinc-200 dark:bg-zinc-700 rounded animate-pulse" />
        <div className="space-y-1">
          {Array.from({ length: 3 }).map((_, i) => (
            <div key={i} className="w-full h-4 bg-zinc-200 dark:bg-zinc-700 rounded animate-pulse" />
          ))}
        </div>
      </div>
    </div>
  );
}
