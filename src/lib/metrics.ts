// In-memory metrics tracking system
// Uses globalThis for persistence across module reloads (HMR / serverless)

interface LatencyEntry {
  ms: number;
  timestamp: number;
}

interface MetricsState {
  counters: Record<string, number>;
  latencies: Record<string, LatencyEntry[]>;
  startedAt: string;
}

export interface MetricsSnapshot {
  counters: Record<string, number>;
  latencies: Record<string, { count: number; avgMs: number; p95Ms: number; maxMs: number }>;
  startedAt: string;
}

const LATENCY_WINDOW_MS = 60 * 60 * 1000; // 1 hour

const globalKey = '__lumeon_metrics__' as const;

function getState(): MetricsState {
  const g = globalThis as Record<string, unknown>;
  if (!g[globalKey]) {
    g[globalKey] = {
      counters: {} as Record<string, number>,
      latencies: {} as Record<string, LatencyEntry[]>,
      startedAt: new Date().toISOString(),
    };
  }
  return g[globalKey] as MetricsState;
}

function buildKey(name: string, labels?: Record<string, string>): string {
  if (!labels || Object.keys(labels).length === 0) return name;
  const sorted = Object.keys(labels).sort();
  const suffix = sorted.map((k) => `${k}=${labels[k]}`).join(',');
  return `${name}{${suffix}}`;
}

function pruneOld(entries: LatencyEntry[], windowMs: number): LatencyEntry[] {
  const cutoff = Date.now() - windowMs;
  // Find first index within window (entries are append-order, roughly chronological)
  let start = 0;
  while (start < entries.length && entries[start].timestamp < cutoff) start++;
  if (start > 0) entries.splice(0, start);
  return entries;
}

function computeLatencyStats(entries: LatencyEntry[]): {
  count: number;
  avgMs: number;
  p95Ms: number;
  maxMs: number;
} {
  if (entries.length === 0) {
    return { count: 0, avgMs: 0, p95Ms: 0, maxMs: 0 };
  }
  const values = entries.map((e) => e.ms).sort((a, b) => a - b);
  const sum = values.reduce((a, b) => a + b, 0);
  const p95Index = Math.min(Math.floor(values.length * 0.95), values.length - 1);
  return {
    count: values.length,
    avgMs: Math.round(sum / values.length),
    p95Ms: values[p95Index],
    maxMs: values[values.length - 1],
  };
}

/**
 * Increment a counter metric.
 * Use labels to distinguish sub-types, e.g. incrementCounter('api_requests_total', { endpoint: '/api/voice/process' })
 */
export function incrementCounter(name: string, labels?: Record<string, string>): void {
  const state = getState();
  const key = buildKey(name, labels);
  state.counters[key] = (state.counters[key] ?? 0) + 1;
}

/**
 * Record a latency sample (kept for a 1-hour rolling window).
 */
export function recordLatency(name: string, ms: number): void {
  const state = getState();
  if (!state.latencies[name]) state.latencies[name] = [];
  state.latencies[name].push({ ms, timestamp: Date.now() });
  // Prune periodically (every 100 entries) to avoid unbounded growth
  if (state.latencies[name].length % 100 === 0) {
    pruneOld(state.latencies[name], LATENCY_WINDOW_MS);
  }
}

/**
 * Get a snapshot of all metrics. Latencies are pruned to the 1-hour window.
 */
export function getMetrics(): MetricsSnapshot {
  const state = getState();
  const latencies: MetricsSnapshot['latencies'] = {};

  for (const [name, entries] of Object.entries(state.latencies)) {
    const pruned = pruneOld(entries, LATENCY_WINDOW_MS);
    latencies[name] = computeLatencyStats(pruned);
  }

  return {
    counters: { ...state.counters },
    latencies,
    startedAt: state.startedAt,
  };
}

/**
 * Get metrics filtered to a custom time window (latencies only within that window).
 * Counters are always cumulative since process start.
 * @param sinceMs - Only include latency entries from the last `sinceMs` milliseconds
 */
export function getMetricsSince(sinceMs: number): MetricsSnapshot {
  const state = getState();
  const cutoff = Date.now() - sinceMs;
  const latencies: MetricsSnapshot['latencies'] = {};

  for (const [name, entries] of Object.entries(state.latencies)) {
    const filtered = entries.filter((e) => e.timestamp >= cutoff);
    latencies[name] = computeLatencyStats(filtered);
  }

  return {
    counters: { ...state.counters },
    latencies,
    startedAt: state.startedAt,
  };
}
