"use client";

import React, { useState, useEffect, useCallback, useRef, useMemo } from "react";
import { Card } from "@/components/ui/card";
import {
  Sparkles,
  Users,
  DollarSign,
  Zap,
  AlertTriangle,
  ChevronDown,
  Shield,
  Activity,
  RefreshCw,
  X,
  Wifi,
  Target,
  CheckSquare,
  Droplets,
  UtensilsCrossed,
  Wallet,
  Bell,
  Timer,
  TrendingUp,
  BarChart3,
  Trophy,
  ChevronRight,
  Monitor,
  ClipboardList,
  MessageCircle,
  Bug,
  Mail,
  WifiOff,
  Headphones,
  HandCoins,
  LayoutDashboard,
} from "lucide-react";
import { cn } from "@/lib/utils";
import Link from "next/link";

// ─── Types ───────────────────────────────────────────────────────

interface UserStats {
  totalXp: number;
  totalCoins: number;
  globalStreak: number;
  level: number;
  title: string;
}

interface AiUsageEntry {
  count: number;
  inputTokens: number;
  outputTokens: number;
  costCents: number;
}

interface AdminUser {
  id: string;
  name: string | null;
  email: string;
  createdAt: string;
  lastSeenAt: string | null;
  stats: UserStats | null;
  aiUsage: Record<string, AiUsageEntry>;
  habitCount: number;
  completionsMonth: number;
  transactionCount: number;
  modules: string[];
}

interface AbuseFlag {
  userId: string;
  email: string;
  name: string | null;
  flags: string[];
}

interface RecentLog {
  id: string;
  userId: string;
  type: string;
  inputTokens: number;
  outputTokens: number;
  costCents: number;
  createdAt: string;
  user: { name: string | null; email: string };
}

interface ActivityFeedItem {
  type: "completion" | "transaction" | "checkin" | "task";
  createdAt: string;
  userName: string | null;
  email: string;
  detail: string;
  icon: string;
}

interface ChurnRiskUser {
  id: string;
  name: string | null;
  email: string;
  lastSeenAt: string;
  level: number;
  streak: number;
}

interface UserActivityEvent {
  id: string;
  type: string;
  label: string;
  detail: string;
  createdAt: string;
  color: string;
}

interface WowMetric {
  current: number;
  previous: number;
}

interface AdminData {
  users: AdminUser[];
  totalUsers: number;
  activeSubscribersCount: number;
  planBreakdown: Record<string, number>;
  canceledRenewalCount: number;
  page: number;
  perPage: number;
  monthlyTotals: { count: number; inputTokens: number; outputTokens: number; costCents: number };
  allTimeTotals: { count: number; inputTokens: number; outputTokens: number; costCents: number };
  activeToday: number;
  active7d: number;
  active30d: number;
  dailyCosts: { date: string; costCents: number }[];
  pluggyStats: {
    total: number;
    totalItems: number;
    byStatus: Record<string, number>;
    lastSync: string | null;
  };
  abuseFlags: AbuseFlag[];
  recentLogs: RecentLog[];
  totalHabits: number;
  completionsToday: number;
  featureAdoption: {
    total: number;
    habits: number;
    transactions: number;
    meals: number;
    tasks: number;
    water: number;
    reminders: number;
    pomodoro: number;
    openFinance: number;
  };
  habitCategories: { category: string; count: number }[];
  dailyCompletions: { date: string; count: number }[];
  topEngaged: { userId: string; name: string | null; email: string; completions: number; level: number; streak: number }[];
  levelDistribution: { label: string; count: number }[];
  financeSummary: {
    totalTransactions: number;
    avgAmount: number;
    topCategories: { name: string; emoji: string; count: number }[];
  };
  retention: {
    registered7d: number;
    registered30d: number;
    returned7d: number;
    returned30d: number;
  };
  // V2 fields
  dailyRegistrations: { date: string; count: number }[];
  activityFeed: ActivityFeedItem[];
  churnRisk: ChurnRiskUser[];
  wow: {
    completions: WowMetric;
    activeUsers: WowMetric;
    registrations: WowMetric;
  };
  usageDepth: {
    avgHabitsPerUser: number;
    avgCompletionsPerUserMonth: number;
    avgTransactionsPerUser: number;
    totalMeals: number;
    totalWaterEntries: number;
    totalCompletionsMonth: number;
  };
  heatmap: { dow: number; hour: number; count: number }[];
}

// ─── Constants ───────────────────────────────────────────────────

const TYPE_LABELS: Record<string, string> = {
  meal_plan_generate: "Gerar Plano",
  meal_plan_adjust: "Ajustar Plano",
  meal_estimate_text: "Estimar Texto",
  meal_estimate_photo: "Estimar Foto",
  transaction_classify: "Classif. Despesas",
  financial_analysis: "Analise Financeira",
};

const FLAG_LABELS: Record<string, string> = {
  high_ai_usage: "Uso alto de IA",
  high_cost: "Custo alto",
  suspicious_xp_rate: "XP suspeito",
};

const PLUGGY_STATUS_COLORS: Record<string, string> = {
  CONNECTED: "text-green-400",
  ERROR: "text-red-400",
  DISCONNECTED: "text-zinc-500",
  UPDATING: "text-amber-400",
  CONNECTING: "text-blue-400",
};

const CATEGORY_LABELS: Record<string, string> = {
  general: "Geral",
  medicine: "Medicamento",
  health: "Saude",
  fitness: "Fitness",
  study: "Estudo",
  work: "Trabalho",
  mindfulness: "Mindfulness",
  social: "Social",
  finance: "Financas",
  nutrition: "Nutricao",
};

const ADOPTION_MODULES = [
  { key: "habits", label: "Habitos", icon: Target, color: "text-primary-400" },
  { key: "tasks", label: "Tarefas", icon: CheckSquare, color: "text-blue-400" },
  { key: "transactions", label: "Financas", icon: Wallet, color: "text-green-400" },
  { key: "meals", label: "Refeicoes", icon: UtensilsCrossed, color: "text-amber-400" },
  { key: "water", label: "Agua", icon: Droplets, color: "text-cyan-400" },
  { key: "reminders", label: "Lembretes", icon: Bell, color: "text-orange-400" },
  { key: "pomodoro", label: "Pomodoro", icon: Timer, color: "text-rose-400" },
  { key: "openFinance", label: "Open Finance", icon: Wifi, color: "text-indigo-400" },
] as const;


const MODULE_PILL_COLORS: Record<string, string> = {
  habits: "bg-primary-500/15 text-primary-400",
  tasks: "bg-blue-500/15 text-blue-400",
  finance: "bg-green-500/15 text-green-400",
  meals: "bg-amber-500/15 text-amber-400",
  water: "bg-cyan-500/15 text-cyan-400",
  reminders: "bg-orange-500/15 text-orange-400",
};

// ─── Helpers ─────────────────────────────────────────────────────

function formatCost(costCents: number): string {
  return `$${(costCents / 100).toFixed(4)}`;
}

function formatTokens(tokens: number): string {
  if (tokens >= 1_000_000) return `${(tokens / 1_000_000).toFixed(1)}M`;
  if (tokens >= 1_000) return `${(tokens / 1_000).toFixed(1)}K`;
  return String(tokens);
}

function formatDate(dateStr: string): string {
  return new Date(dateStr).toLocaleDateString("pt-BR", {
    day: "2-digit",
    month: "2-digit",
    year: "2-digit",
  });
}

function formatDateTime(dateStr: string): string {
  return new Date(dateStr).toLocaleString("pt-BR", {
    day: "2-digit",
    month: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
  });
}

function isActiveToday(dateStr: string): boolean {
  const d = new Date(dateStr);
  const now = new Date();
  return d.toDateString() === now.toDateString();
}

function isActive7d(dateStr: string): boolean {
  const d = new Date(dateStr);
  const now = new Date();
  return now.getTime() - d.getTime() < 7 * 86400000;
}

function formatRelativeTime(dateStr: string): string {
  const d = new Date(dateStr);
  const now = new Date();
  const diffMs = now.getTime() - d.getTime();
  const diffHours = Math.floor(diffMs / 3600000);
  const diffDays = Math.floor(diffMs / 86400000);
  if (diffHours < 1) return "Agora";
  if (diffHours < 24) return `${diffHours}h`;
  return `${diffDays}d`;
}

function formatDateShort(d: string) {
  const parts = d.split("-");
  return `${parts[2]}/${parts[1]}`;
}

// ─── WoW Badge ──────────────────────────────────────────────────

function WowBadge({ current, previous }: { current: number; previous: number }) {
  if (previous === 0 && current === 0) return null;
  const diff = current - previous;
  const pct = previous > 0 ? Math.round((diff / previous) * 100) : current > 0 ? 100 : 0;
  if (diff > 0) return <span className="text-[10px] text-green-400">↑{pct}%</span>;
  if (diff < 0) return <span className="text-[10px] text-red-400">↓{Math.abs(pct)}%</span>;
  return <span className="text-[10px] text-zinc-600">=</span>;
}

// ─── SVG Line Chart (reusable) ─────────────────────────────────

function LineChart({
  data,
  valueKey,
  color,
  formatValue,
  formatLabel,
}: {
  data: { date: string; [key: string]: unknown }[];
  valueKey: string;
  color: string;
  formatValue: (v: number) => string;
  formatLabel?: (v: number) => string;
}) {
  const [hoverIdx, setHoverIdx] = useState<number | null>(null);
  const svgRef = useRef<SVGSVGElement>(null);

  if (data.length === 0) return <p className="text-xs text-zinc-600 text-center py-6">Sem dados</p>;

  const W = 700,
    H = 160,
    PL = 55,
    PR = 16,
    PT = 16,
    PB = 28;
  const cW = W - PL - PR;
  const cH = H - PT - PB;

  const values = data.map((d) => Number(d[valueKey]) || 0);
  const maxVal = Math.max(...values, 1);

  const toX = (i: number) => PL + (i / Math.max(data.length - 1, 1)) * cW;
  const toY = (v: number) => PT + cH - (v / maxVal) * cH;

  const pts = data.map((d, i) => ({ x: toX(i), y: toY(Number(d[valueKey]) || 0) }));
  const linePath = pts.map((p, i) => (i === 0 ? `M ${p.x} ${p.y}` : `L ${p.x} ${p.y}`)).join(" ");
  const areaPath = `${linePath} L ${pts[pts.length - 1].x} ${PT + cH} L ${pts[0].x} ${PT + cH} Z`;

  const yTicks = [0, maxVal * 0.5, maxVal];
  const xStep = Math.max(1, Math.ceil(data.length / 6));
  const xLabels = data.map((_, i) => i).filter((i) => i % xStep === 0 || i === data.length - 1);

  const handleMouseMove = (e: React.MouseEvent<SVGSVGElement>) => {
    const svg = svgRef.current;
    if (!svg || data.length < 2) return;
    const rect = svg.getBoundingClientRect();
    const mouseX = ((e.clientX - rect.left) / rect.width) * W;
    let closest = 0,
      closestDist = Infinity;
    for (let i = 0; i < data.length; i++) {
      const dist = Math.abs(toX(i) - mouseX);
      if (dist < closestDist) {
        closestDist = dist;
        closest = i;
      }
    }
    setHoverIdx(closest);
  };

  const hoverData = hoverIdx !== null ? data[hoverIdx] : null;
  const hoverPt = hoverIdx !== null ? pts[hoverIdx] : null;
  const fmtLabel = formatLabel || ((v: number) => String(Math.round(v)));

  return (
    <svg
      ref={svgRef}
      viewBox={`0 0 ${W} ${H}`}
      className="w-full h-auto cursor-crosshair"
      preserveAspectRatio="xMidYMid meet"
      onMouseMove={handleMouseMove}
      onMouseLeave={() => setHoverIdx(null)}
    >
      <defs>
        <linearGradient id={`grad-${color.replace("#", "")}`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor={color} stopOpacity="0.2" />
          <stop offset="100%" stopColor={color} stopOpacity="0" />
        </linearGradient>
      </defs>

      {yTicks.map((v, i) => (
        <g key={`yg-${i}`}>
          <line x1={PL} y1={toY(v)} x2={W - PR} y2={toY(v)} stroke="#1A1B20" strokeWidth="0.8" />
          <text x={PL - 8} y={toY(v) + 4} fill="#3A3D45" fontSize="10" fontFamily="system-ui" textAnchor="end">
            {fmtLabel(v)}
          </text>
        </g>
      ))}

      {xLabels.map((idx) => (
        <text
          key={`xl-${idx}`}
          x={toX(idx)}
          y={H - 4}
          fill="#3A3D45"
          fontSize="9"
          fontFamily="system-ui"
          textAnchor="middle"
        >
          {formatDateShort(data[idx].date)}
        </text>
      ))}

      <path d={areaPath} fill={`url(#grad-${color.replace("#", "")})`} />
      <path d={linePath} fill="none" stroke={color} strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />

      {pts.map((p, i) => (
        <circle key={`d-${i}`} cx={p.x} cy={p.y} r={i === hoverIdx ? 4 : 1.5} fill={color} />
      ))}

      {hoverPt && hoverData && (
        <>
          <line
            x1={hoverPt.x}
            y1={PT}
            x2={hoverPt.x}
            y2={PT + cH}
            stroke="#555"
            strokeWidth="1"
            strokeDasharray="3 3"
            opacity="0.5"
          />
          <rect
            x={Math.min(hoverPt.x - 50, W - PR - 100)}
            y={Math.max(PT, hoverPt.y - 42)}
            width={100}
            height={34}
            rx="6"
            fill="#18191E"
            stroke="#2A2B32"
            strokeWidth="1"
            opacity="0.95"
          />
          <text
            x={Math.min(hoverPt.x, W - PR - 50)}
            y={Math.max(PT, hoverPt.y - 42) + 14}
            fill="#8A8F98"
            fontSize="9"
            fontFamily="system-ui"
            textAnchor="middle"
          >
            {formatDateShort(hoverData.date)}
          </text>
          <text
            x={Math.min(hoverPt.x, W - PR - 50)}
            y={Math.max(PT, hoverPt.y - 42) + 28}
            fill={color}
            fontSize="12"
            fontWeight="bold"
            fontFamily="system-ui"
            textAnchor="middle"
          >
            {formatValue(Number(hoverData[valueKey]) || 0)}
          </text>
        </>
      )}
    </svg>
  );
}

// ─── Horizontal Bar ─────────────────────────────────────────────

function HBar({ value, max, color }: { value: number; max: number; color: string }) {
  const pct = max > 0 ? Math.min((value / max) * 100, 100) : 0;
  return (
    <div className="h-2 rounded-full bg-zinc-100 dark:bg-zinc-800 overflow-hidden">
      <div className={cn("h-full rounded-full transition-all", color)} style={{ width: `${pct}%` }} />
    </div>
  );
}


// ─── Activity Feed helpers ──────────────────────────────────────

function formatFeedDetail(type: string, detail: string): string {
  if (type === "transaction") {
    const parts = detail.split(":");
    if (parts.length === 2) {
      const kind = parts[0] === "expense" ? "despesa" : parts[0] === "income" ? "receita" : parts[0];
      const amount = parseFloat(parts[1]);
      if (!isNaN(amount)) {
        return `R$ ${amount.toFixed(2).replace(".", ",")} (${kind})`;
      }
    }
  }
  return detail;
}

const FEED_TYPE_CONFIG: Record<string, { label: string; bg: string; text: string }> = {
  completion: { label: "Habito", bg: "bg-green-500/10", text: "text-green-400" },
  transaction: { label: "Transacao", bg: "bg-blue-500/10", text: "text-blue-400" },
  checkin: { label: "Check-in", bg: "bg-amber-500/10", text: "text-amber-400" },
  task: { label: "Tarefa", bg: "bg-primary-500/10", text: "text-primary-400" },
};

// ─── Main Page ───────────────────────────────────────────────────

export default function AdminPage() {
  const [data, setData] = useState<AdminData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [expandedUser, setExpandedUser] = useState<string | null>(null);
  const [searchQuery, setSearchQuery] = useState("");
  const [debouncedSearch, setDebouncedSearch] = useState("");
  const [currentPage, setCurrentPage] = useState(1);
  const [refreshing, setRefreshing] = useState(false);
  const [showAiCosts, setShowAiCosts] = useState(false);
  const [unreadEmailCount, setUnreadEmailCount] = useState(0);
  const [bugCount, setBugCount] = useState(0);
  const [suporteCount, setSuporteCount] = useState(0);
  const [waDisconnected, setWaDisconnected] = useState<{ main: boolean; poolDown: string[] } | null>(null);
  const [sortCol, setSortCol] = useState<string | null>(null);
  const [sortDir, setSortDir] = useState<"asc" | "desc">("desc");
  const [userActivity, setUserActivity] = useState<Record<string, UserActivityEvent[] | "loading">>({});

  // Busca contagem de emails não lidos e bugs
  useEffect(() => {
    fetch("/api/admin/emails?unread=true")
      .then(r => r.json())
      .then(d => setUnreadEmailCount(d.unreadCount || 0))
      .catch(() => {});
    fetch("/api/admin/client-errors")
      .then(r => r.json())
      .then(d => setBugCount(d.total || 0))
      .catch(() => {});
    fetch("/api/admin/suporte")
      .then(r => r.json())
      .then(d => setSuporteCount(d.summary?.suporteAberto || 0))
      .catch(() => {});
    // WhatsApp connection status check
    const checkWaStatus = () => {
      Promise.all([
        fetch("/api/admin/whatsapp").then(r => r.ok ? r.json() : null).catch(() => null),
        fetch("/api/admin/whatsapp/pool").then(r => r.ok ? r.json() : null).catch(() => null),
      ]).then(([main, pool]) => {
        const mainDown = main?.state !== "open";
        const poolDown: string[] = [];
        if (pool?.numbers) {
          for (const n of pool.numbers) {
            if (n.enabled && n.connectionState !== "open") {
              poolDown.push(n.label || n.phone || n.id);
            }
          }
        }
        if (mainDown || poolDown.length > 0) {
          setWaDisconnected({ main: mainDown, poolDown });
        } else {
          setWaDisconnected(null);
        }
      });
    };
    checkWaStatus();
    const waInterval = setInterval(checkWaStatus, 30_000);
    return () => clearInterval(waInterval);
  }, []);

  // Debounce search
  useEffect(() => {
    const timer = setTimeout(() => {
      setDebouncedSearch(searchQuery);
      setCurrentPage(1);
    }, 400);
    return () => clearTimeout(timer);
  }, [searchQuery]);

  // Fetch data
  const fetchData = useCallback(
    async (isRefresh = false) => {
      if (isRefresh) setRefreshing(true);
      else setLoading(true);

      try {
        const params = new URLSearchParams({
          page: String(currentPage),
          perPage: "25",
        });
        if (debouncedSearch) params.set("search", debouncedSearch);

        const res = await fetch(`/api/admin/stats?${params}`);
        if (res.status === 403) {
          setError("Acesso negado");
          return;
        }
        if (!res.ok) throw new Error("Erro ao carregar dados");
        setData(await res.json());
        setError(null);
      } catch {
        setError("Erro ao carregar dados");
      } finally {
        setLoading(false);
        setRefreshing(false);
      }
    },
    [currentPage, debouncedSearch]
  );

  useEffect(() => {
    fetchData();
  }, [fetchData]);

  // Definidos antes dos early returns para não violar Rules of Hooks
  const getUserTotalAiCalls = useCallback((u: AdminUser) =>
    Object.values(u.aiUsage).reduce((sum, v) => sum + v.count, 0), []);
  const getUserTotalCost = useCallback((u: AdminUser) =>
    Object.values(u.aiUsage).reduce((sum, v) => sum + v.costCents, 0), []);

  const sortedUsers = useMemo(() => {
    if (!data || !sortCol) return data?.users ?? [];
    return [...data.users].sort((a, b) => {
      let aVal = 0, bVal = 0;
      switch (sortCol) {
        case "level": aVal = a.stats?.level ?? 0; bVal = b.stats?.level ?? 0; break;
        case "xp": aVal = a.stats?.totalXp ?? 0; bVal = b.stats?.totalXp ?? 0; break;
        case "coins": aVal = a.stats?.totalCoins ?? 0; bVal = b.stats?.totalCoins ?? 0; break;
        case "streak": aVal = a.stats?.globalStreak ?? 0; bVal = b.stats?.globalStreak ?? 0; break;
        case "calls": aVal = getUserTotalAiCalls(a); bVal = getUserTotalAiCalls(b); break;
        case "cost": aVal = getUserTotalCost(a); bVal = getUserTotalCost(b); break;
        case "since": aVal = new Date(a.createdAt).getTime(); bVal = new Date(b.createdAt).getTime(); break;
        case "active":
          aVal = a.lastSeenAt ? new Date(a.lastSeenAt).getTime() : 0;
          bVal = b.lastSeenAt ? new Date(b.lastSeenAt).getTime() : 0;
          break;
        default: return 0;
      }
      return sortDir === "asc" ? aVal - bVal : bVal - aVal;
    });
  }, [data, sortCol, sortDir, getUserTotalAiCalls, getUserTotalCost]);

  // ─── Loading ───
  if (loading) {
    return (
      <div className="min-h-screen bg-surface-base p-6">
        <div className="max-w-6xl mx-auto space-y-4">
          <div className="h-8 w-48 bg-zinc-100 dark:bg-zinc-800 rounded animate-pulse" />
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
            {[1, 2, 3, 4].map((i) => (
              <div key={i} className="h-24 bg-white dark:bg-surface-card rounded-xl animate-pulse" />
            ))}
          </div>
          <div className="h-64 bg-white dark:bg-surface-card rounded-xl animate-pulse" />
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            <div className="h-80 bg-white dark:bg-surface-card rounded-xl animate-pulse" />
            <div className="h-80 bg-white dark:bg-surface-card rounded-xl animate-pulse" />
          </div>
        </div>
      </div>
    );
  }

  // ─── Error ───
  if (error && !data) {
    return (
      <div className="min-h-screen bg-surface-base flex items-center justify-center">
        <Card className="p-8 text-center max-w-sm">
          <Shield className="w-12 h-12 text-red-400 mx-auto mb-4" />
          <h1 className="text-xl font-bold text-zinc-800 dark:text-zinc-100 mb-2">{error}</h1>
          <p className="text-sm text-zinc-500">
            {error === "Acesso negado"
              ? "Voce nao tem permissao para acessar esta pagina."
              : "Tente recarregar a pagina. Se o problema persistir, verifique os logs do servidor."}
          </p>
          <button
            onClick={() => window.location.reload()}
            className="mt-4 px-4 py-2 text-xs bg-primary-600 text-white rounded-lg hover:bg-primary-500 transition-colors"
          >
            Recarregar
          </button>
        </Card>
      </div>
    );
  }

  if (!data) return null;

  const handleSort = (col: string) => {
    if (sortCol === col) setSortDir((d) => (d === "asc" ? "desc" : "asc"));
    else { setSortCol(col); setSortDir("desc"); }
  };

  const toggleUser = (userId: string) => {
    if (expandedUser === userId) {
      setExpandedUser(null);
    } else {
      setExpandedUser(userId);
      if (!userActivity[userId]) {
        setUserActivity((prev) => ({ ...prev, [userId]: "loading" }));
        fetch(`/api/admin/user-activity?userId=${userId}`)
          .then((r) => r.json())
          .then((d) => setUserActivity((prev) => ({ ...prev, [userId]: d.events ?? [] })))
          .catch(() => setUserActivity((prev) => ({ ...prev, [userId]: [] })));
      }
    }
  };

  const totalPages = Math.ceil(data.totalUsers / data.perPage);

  const retentionPct7d = data.retention.registered7d > 0
    ? Math.round((data.retention.returned7d / data.retention.registered7d) * 100)
    : 0;
  const retentionPct30d = data.retention.registered30d > 0
    ? Math.round((data.retention.returned30d / data.retention.registered30d) * 100)
    : 0;

  return (
    <div className="min-h-screen bg-surface-base p-4 lg:p-6">
      <div className="max-w-6xl mx-auto space-y-5">
        {/* ─── Header ─── */}
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-primary-900/30 flex items-center justify-center">
            <Shield className="w-5 h-5 text-primary-400" />
          </div>
          <div className="flex-1">
            <h1 className="text-xl font-bold text-zinc-800 dark:text-zinc-100">Painel Admin</h1>
            <p className="text-xs text-zinc-500">{data.totalUsers} usuarios registrados</p>
          </div>
          <Link
            href="/admin/emails"
            className="relative flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-violet-500/10 text-violet-400 hover:bg-violet-500/20 transition-colors text-xs font-medium"
          >
            <Mail className="w-3.5 h-3.5" />
            Emails
            {unreadEmailCount > 0 && (
              <span className="absolute -top-1.5 -right-1.5 min-w-[18px] h-[18px] flex items-center justify-center rounded-full bg-primary-500 text-white text-[10px] font-bold px-1">
                {unreadEmailCount > 99 ? "99+" : unreadEmailCount}
              </span>
            )}
          </Link>
          <Link
            href="/admin/todos"
            className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-primary-500/10 text-primary-400 hover:bg-primary-500/20 transition-colors text-xs font-medium"
          >
            <ClipboardList className="w-3.5 h-3.5" />
            Todos
          </Link>
          <Link
            href="/admin/revenue"
            className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-emerald-500/10 text-emerald-400 hover:bg-emerald-500/20 transition-colors text-xs font-medium"
          >
            <TrendingUp className="w-3.5 h-3.5" />
            Receita
          </Link>
          <Link
            href="/admin/meta-intelligence"
            className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-primary-500/10 text-primary-400 hover:bg-primary-500/20 transition-colors text-xs font-medium"
          >
            <BarChart3 className="w-3.5 h-3.5" />
            Ads
          </Link>
          <Link
            href="/admin/costs"
            className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-green-500/10 text-green-400 hover:bg-green-500/20 transition-colors text-xs font-medium"
          >
            <DollarSign className="w-3.5 h-3.5" />
            Custos
          </Link>
          <Link
            href="/admin/partnership"
            className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-fuchsia-500/10 text-fuchsia-400 hover:bg-fuchsia-500/20 transition-colors text-xs font-medium"
          >
            <HandCoins className="w-3.5 h-3.5" />
            Sociedade
          </Link>
          <Link
            href="/admin/lucas"
            className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-indigo-500/10 text-indigo-400 hover:bg-indigo-500/20 transition-colors text-xs font-medium"
          >
            <LayoutDashboard className="w-3.5 h-3.5" />
            Lucas
          </Link>
          <Link
            href="/admin/renders"
            className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-cyan-500/10 text-cyan-400 hover:bg-cyan-500/20 transition-colors text-xs font-medium"
          >
            <Monitor className="w-3.5 h-3.5" />
            Renders
          </Link>
          <Link
            href="/admin/suporte"
            className="relative flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-primary-500/10 text-primary-400 hover:bg-primary-500/20 transition-colors text-xs font-medium"
          >
            <Headphones className="w-3.5 h-3.5" />
            Suporte
            {suporteCount > 0 && (
              <span className="absolute -top-1.5 -right-1.5 min-w-[18px] h-[18px] flex items-center justify-center rounded-full bg-primary-500 text-white text-[10px] font-bold px-1">
                {suporteCount > 99 ? "99+" : suporteCount}
              </span>
            )}
          </Link>
          <Link
            href="/admin/communities"
            className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-fuchsia-500/10 text-fuchsia-400 hover:bg-fuchsia-500/20 transition-colors text-xs font-medium"
          >
            <Users className="w-3.5 h-3.5" />
            Comunidades
          </Link>
          <Link
            href="/admin/titulos-especiais"
            className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-amber-500/10 text-amber-400 hover:bg-amber-500/20 transition-colors text-xs font-medium"
          >
            <Trophy className="w-3.5 h-3.5" />
            Títulos
          </Link>
          <Link
            href="/admin/community-bans"
            className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-rose-500/10 text-rose-400 hover:bg-rose-500/20 transition-colors text-xs font-medium"
          >
            <Shield className="w-3.5 h-3.5" />
            Bans
          </Link>
          <Link
            href="/admin/nutrition-reports"
            className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-lime-500/10 text-lime-400 hover:bg-lime-500/20 transition-colors text-xs font-medium"
          >
            <UtensilsCrossed className="w-3.5 h-3.5" />
            Tabelas
          </Link>
          <Link
            href="/admin/bug-reports"
            className="relative flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-orange-500/10 text-orange-400 hover:bg-orange-500/20 transition-colors text-xs font-medium"
          >
            <Bug className="w-3.5 h-3.5" />
            Bugs
            {bugCount > 0 && (
              <span className="absolute -top-1.5 -right-1.5 min-w-[18px] h-[18px] flex items-center justify-center rounded-full bg-orange-500 text-white text-[10px] font-bold px-1">
                {bugCount > 99 ? "99+" : bugCount}
              </span>
            )}
          </Link>
          <Link
            href="/admin/lp-analytics"
            className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-orange-500/10 text-orange-400 hover:bg-orange-500/20 transition-colors text-xs font-medium"
          >
            <BarChart3 className="w-3.5 h-3.5" />
            LP Analytics
          </Link>
          <Link
            href="/admin/whatsapp"
            className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-emerald-500/10 text-emerald-400 hover:bg-emerald-500/20 transition-colors text-xs font-medium"
          >
            <MessageCircle className="w-3.5 h-3.5" />
            WhatsApp
          </Link>
          <Link
            href="/admin/system"
            className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-blue-500/10 text-blue-400 hover:bg-blue-500/20 transition-colors text-xs font-medium"
          >
            <Activity className="w-3.5 h-3.5" />
            Sistema
          </Link>
          <Link
            href="/admin/audit"
            className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-red-500/10 text-red-400 hover:bg-red-500/20 transition-colors text-xs font-medium"
          >
            <Shield className="w-3.5 h-3.5" />
            Audit
          </Link>
          <button
            onClick={() => fetchData(true)}
            disabled={refreshing}
            className="p-2.5 rounded-lg hover:bg-zinc-100 dark:hover:bg-zinc-800 transition-colors disabled:opacity-50"
            title="Atualizar"
          >
            <RefreshCw className={cn("w-4 h-4 text-zinc-400", refreshing && "animate-spin")} />
          </button>
        </div>

        {/* ─── WhatsApp Disconnection Alert ─── */}
        {waDisconnected && (
          <Link
            href="/admin/whatsapp"
            className="block animate-pulse-slow"
          >
            <div className="relative overflow-hidden rounded-xl border-2 border-red-500/60 bg-red-950/40 p-4">
              <div className="absolute inset-0 bg-gradient-to-r from-red-500/10 via-red-500/5 to-red-500/10" />
              <div className="relative flex items-center gap-4">
                <div className="flex-shrink-0 w-12 h-12 rounded-xl bg-red-500/20 flex items-center justify-center">
                  <WifiOff className="w-6 h-6 text-red-400" />
                </div>
                <div className="flex-1 min-w-0">
                  <h3 className="text-base font-bold text-red-300">
                    WhatsApp Desconectado
                  </h3>
                  <p className="text-sm text-red-400/80 mt-0.5">
                    {waDisconnected.main && waDisconnected.poolDown.length > 0
                      ? `Numero principal + ${waDisconnected.poolDown.length} numero(s) do pool desconectados`
                      : waDisconnected.main
                        ? "O numero principal de envio esta desconectado — notificacoes e bot pausados"
                        : `${waDisconnected.poolDown.length} numero(s) do pool desconectados: ${waDisconnected.poolDown.join(", ")}`}
                  </p>
                </div>
                <div className="flex-shrink-0 px-3 py-1.5 rounded-lg bg-red-500/20 text-red-300 text-xs font-medium">
                  Reconectar →
                </div>
              </div>
            </div>
          </Link>
        )}

        {/* ═══════════════════════════════════════════════════════════
            1. OVERVIEW CARDS (with WoW badges)
        ═══════════════════════════════════════════════════════════ */}
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
          <Card className="p-4">
            <div className="flex items-center gap-2 mb-2">
              <Users className="w-4 h-4 text-primary-400" />
              <span className="text-xs text-zinc-500">Total Usuarios</span>
            </div>
            <div className="flex items-center gap-2">
              <p className="text-2xl font-bold text-zinc-800 dark:text-zinc-100">{data.totalUsers}</p>
              {data.wow && <WowBadge current={data.wow.registrations.current} previous={data.wow.registrations.previous} />}
            </div>
            {data.retention.registered30d > 0 && (
              <p className="text-[10px] text-green-400 mt-1">+{data.retention.registered30d} este mes</p>
            )}
          </Card>

          <Card className="p-4">
            <div className="flex items-center gap-2 mb-2">
              <Activity className="w-4 h-4 text-green-400" />
              <span className="text-xs text-zinc-500">Usuarios Ativos</span>
              {data.wow && <WowBadge current={data.wow.activeUsers.current} previous={data.wow.activeUsers.previous} />}
            </div>
            <div className="flex items-baseline gap-3">
              <div>
                <p className="text-2xl font-bold text-green-400">{data.activeToday}</p>
                <p className="text-[10px] text-zinc-600">hoje</p>
              </div>
              <div>
                <p className="text-lg font-semibold text-amber-400">{data.active7d}</p>
                <p className="text-[10px] text-zinc-600">7d</p>
              </div>
              <div>
                <p className="text-lg font-semibold text-zinc-400">{data.active30d}</p>
                <p className="text-[10px] text-zinc-600">30d</p>
              </div>
            </div>
          </Card>

          <Card className="p-4">
            <div className="flex items-center gap-2 mb-2">
              <Target className="w-4 h-4 text-amber-400" />
              <span className="text-xs text-zinc-500">Habitos Ativos</span>
            </div>
            <p className="text-2xl font-bold text-zinc-800 dark:text-zinc-100">{data.totalHabits}</p>
            <p className="text-[10px] text-zinc-600 mt-1">
              {data.featureAdoption.habits} usuario{data.featureAdoption.habits !== 1 ? "s" : ""}
            </p>
          </Card>

          <Card className="p-4">
            <div className="flex items-center gap-2 mb-2">
              <CheckSquare className="w-4 h-4 text-cyan-400" />
              <span className="text-xs text-zinc-500">Completions Hoje</span>
              {data.wow && <WowBadge current={data.wow.completions.current} previous={data.wow.completions.previous} />}
            </div>
            <p className="text-2xl font-bold text-zinc-800 dark:text-zinc-100">{data.completionsToday}</p>
            <p className="text-[10px] text-zinc-600 mt-1">marcacoes de habito</p>
          </Card>
        </div>

        {/* ═══════════════════════════════════════════════════════════
            1b. SUBSCRIPTION BREAKDOWN
        ═══════════════════════════════════════════════════════════ */}
        {data.planBreakdown && (
          <Card className="p-4">
            <div className="flex items-center gap-2 mb-3">
              <DollarSign className="w-4 h-4 text-green-400" />
              <h2 className="text-sm font-semibold text-zinc-800 dark:text-zinc-100">Status das Assinaturas</h2>
            </div>
            <div className="grid grid-cols-3 lg:grid-cols-6 gap-3">
              {[
                { key: "active", label: "Ativos", color: "text-green-400", bgColor: "bg-green-500/10", desc: "Pagando" },
                { key: "trialing", label: "Em Trial", color: "text-blue-400", bgColor: "bg-blue-500/10", desc: "7 dias gratis" },
                { key: "past_due", label: "Pagamento Falhou", color: "text-red-400", bgColor: "bg-red-500/10", desc: "Sem acesso" },
                { key: "canceled", label: "Cancelados", color: "text-zinc-400", bgColor: "bg-zinc-500/10", desc: "Encerraram" },
                { key: "none", label: "Sem Plano", color: "text-zinc-500", bgColor: "bg-zinc-500/5", desc: "Nunca assinaram" },
                { key: "canceledRenewal", label: "Cancelam ao Vencer", color: "text-amber-400", bgColor: "bg-amber-500/10", desc: "Ativos, nao renovam" },
              ].map((item) => {
                const count = item.key === "canceledRenewal" ? data.canceledRenewalCount : (data.planBreakdown[item.key] || 0);
                return (
                  <div key={item.key} className={cn("rounded-lg p-3 text-center", item.bgColor)}>
                    <p className={cn("text-2xl font-bold", item.color)}>{count}</p>
                    <p className="text-xs font-medium text-zinc-300 mt-0.5">{item.label}</p>
                    <p className="text-[10px] text-zinc-500">{item.desc}</p>
                  </div>
                );
              })}
            </div>
            <div className="mt-3 pt-3 border-t border-zinc-800 flex items-center gap-4 text-xs text-zinc-500">
              <span>Com acesso: <strong className="text-green-400">{(data.planBreakdown.active || 0) + (data.planBreakdown.trialing || 0)}</strong></span>
              <span>Sem acesso: <strong className="text-red-400">{(data.planBreakdown.past_due || 0) + (data.planBreakdown.canceled || 0) + (data.planBreakdown.none || 0)}</strong></span>
              <span>Total: <strong className="text-zinc-300">{data.totalUsers}</strong></span>
            </div>
          </Card>
        )}

        {/* ═══════════════════════════════════════════════════════════
            V2: USER GROWTH CHART — 30 DAYS
        ═══════════════════════════════════════════════════════════ */}
        {data.dailyRegistrations && data.dailyRegistrations.length > 0 && (
          <Card className="p-4">
            <div className="flex items-center gap-2 mb-3">
              <Users className="w-4 h-4 text-cyan-400" />
              <h2 className="text-sm font-semibold text-zinc-800 dark:text-zinc-100">Crescimento de Usuarios — 30 dias</h2>
              <span className="text-[10px] text-zinc-600 ml-auto">cadastros por dia</span>
            </div>
            <LineChart
              data={data.dailyRegistrations}
              valueKey="count"
              color="#06B6D4"
              formatValue={(v) => `${v} cadastros`}
            />
          </Card>
        )}

        {/* ═══════════════════════════════════════════════════════════
            2. ACTIVITY CHART — 30 DAYS
        ═══════════════════════════════════════════════════════════ */}
        <Card className="p-4">
          <div className="flex items-center gap-2 mb-3">
            <Activity className="w-4 h-4 text-green-400" />
            <h2 className="text-sm font-semibold text-zinc-800 dark:text-zinc-100">Atividade Diaria — 30 dias</h2>
            <span className="text-[10px] text-zinc-600 ml-auto">completions de habitos por dia</span>
          </div>
          <LineChart
            data={data.dailyCompletions}
            valueKey="count"
            color="#10B981"
            formatValue={(v) => `${v} completions`}
          />
        </Card>

        {/* ═══════════════════════════════════════════════════════════
            V2: ACTIVITY FEED
        ═══════════════════════════════════════════════════════════ */}
        {data.activityFeed && data.activityFeed.length > 0 && (
          <Card className="p-4">
            <div className="flex items-center gap-2 mb-3">
              <Zap className="w-4 h-4 text-amber-400" />
              <h2 className="text-sm font-semibold text-zinc-800 dark:text-zinc-100">Atividade Recente</h2>
              <span className="text-[10px] text-zinc-600 ml-auto">{data.activityFeed.length} ultimas acoes</span>
            </div>
            <div className="space-y-1 max-h-72 overflow-y-auto">
              {data.activityFeed.slice(0, 20).map((item, idx) => {
                const config = FEED_TYPE_CONFIG[item.type] || { label: item.type, bg: "bg-zinc-500/10", text: "text-zinc-400" };
                return (
                  <div key={`feed-${idx}`} className="flex items-center gap-3 p-2 rounded-lg bg-zinc-800/30">
                    <span className={cn("text-[10px] px-2 py-0.5 rounded-full font-medium whitespace-nowrap", config.bg, config.text)}>
                      {config.label}
                    </span>
                    <span className="text-xs text-zinc-600 dark:text-zinc-300 truncate flex-shrink-0 max-w-[120px]">
                      {item.userName || item.email}
                    </span>
                    <span className="text-xs text-zinc-500 truncate flex-1">
                      {item.icon && <span className="mr-1">{item.icon}</span>}
                      {formatFeedDetail(item.type, item.detail)}
                    </span>
                    <span className="text-[10px] text-zinc-600 whitespace-nowrap flex-shrink-0">
                      {formatRelativeTime(item.createdAt)}
                    </span>
                  </div>
                );
              })}
            </div>
          </Card>
        )}

        {/* ═══════════════════════════════════════════════════════════
            3. FEATURE ADOPTION + HABIT CATEGORIES
        ═══════════════════════════════════════════════════════════ */}
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          {/* Feature Adoption */}
          <Card className="p-4">
            <div className="flex items-center gap-2 mb-4">
              <BarChart3 className="w-4 h-4 text-primary-400" />
              <h2 className="text-sm font-semibold text-zinc-800 dark:text-zinc-100">Adocao de Funcionalidades</h2>
              <span className="text-[10px] text-zinc-600 ml-auto">{data.featureAdoption.total} usuarios total</span>
            </div>
            <div className="grid grid-cols-2 gap-2">
              {ADOPTION_MODULES.map((mod) => {
                const count = data.featureAdoption[mod.key as keyof typeof data.featureAdoption] as number;
                const total = data.featureAdoption.total;
                const pct = total > 0 ? Math.round((count / total) * 100) : 0;
                return (
                  <div key={mod.key} className="p-3 rounded-lg bg-zinc-800/40 border border-zinc-700/30">
                    <div className="flex items-center gap-2 mb-2">
                      <mod.icon className={cn("w-3.5 h-3.5 flex-shrink-0", mod.color)} />
                      <span className="text-xs text-zinc-400">{mod.label}</span>
                    </div>
                    <p className={cn("text-xl font-bold", mod.color)}>{count}</p>
                    <p className="text-[10px] text-zinc-600 mt-0.5">
                      {count === 1 ? "usuario" : "usuarios"} · {pct}%
                    </p>
                    <div className="mt-2">
                      <HBar value={count} max={Math.max(total, 1)} color="bg-primary-500" />
                    </div>
                  </div>
                );
              })}
            </div>
          </Card>

          {/* Habit Categories */}
          <Card className="p-4">
            <div className="flex items-center gap-2 mb-4">
              <Target className="w-4 h-4 text-amber-400" />
              <h2 className="text-sm font-semibold text-zinc-800 dark:text-zinc-100">Categorias de Habitos</h2>
            </div>
            {data.habitCategories.length === 0 ? (
              <p className="text-xs text-zinc-600 text-center py-6">Nenhum habito registrado</p>
            ) : (
              <div className="space-y-3">
                {data.habitCategories.map((cat, idx) => {
                  const maxCount = data.habitCategories[0]?.count || 1;
                  return (
                    <div key={cat.category}>
                      <div className="flex items-center justify-between mb-1">
                        <div className="flex items-center gap-2">
                          <span className="text-xs text-zinc-500 w-5">#{idx + 1}</span>
                          <span className="text-xs text-zinc-600 dark:text-zinc-300">
                            {CATEGORY_LABELS[cat.category] || cat.category}
                          </span>
                        </div>
                        <span className="text-xs font-medium text-zinc-400">
                          {cat.count} habito{cat.count !== 1 ? "s" : ""}
                        </span>
                      </div>
                      <HBar value={cat.count} max={maxCount} color="bg-amber-500" />
                    </div>
                  );
                })}
              </div>
            )}
          </Card>
        </div>

        {/* ═══════════════════════════════════════════════════════════
            4. TOP ENGAGED + LEVEL DISTRIBUTION
        ═══════════════════════════════════════════════════════════ */}
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          {/* Top Engaged */}
          <Card className="p-4">
            <div className="flex items-center gap-2 mb-4">
              <Trophy className="w-4 h-4 text-amber-400" />
              <h2 className="text-sm font-semibold text-zinc-800 dark:text-zinc-100">Top Engajados (mes)</h2>
            </div>
            {data.topEngaged.length === 0 ? (
              <p className="text-xs text-zinc-600 text-center py-6">Sem dados este mes</p>
            ) : (
              <div className="space-y-1.5">
                {data.topEngaged.map((user, idx) => (
                  <div
                    key={user.userId}
                    className="flex items-center gap-3 p-2.5 rounded-lg bg-zinc-800/30"
                  >
                    <span
                      className={cn(
                        "w-6 h-6 rounded-full flex items-center justify-center text-[10px] font-bold flex-shrink-0",
                        idx === 0
                          ? "bg-amber-500/20 text-amber-400"
                          : idx === 1
                            ? "bg-zinc-400/20 text-zinc-600 dark:text-zinc-300"
                            : idx === 2
                              ? "bg-orange-500/20 text-orange-400"
                              : "bg-zinc-100 dark:bg-zinc-800 text-zinc-600"
                      )}
                    >
                      {idx + 1}
                    </span>
                    <div className="flex-1 min-w-0">
                      <p className="text-xs text-zinc-700 dark:text-zinc-200 truncate">{user.name || user.email}</p>
                      <p className="text-[10px] text-zinc-600">Lv {user.level} · Streak {user.streak}</p>
                    </div>
                    <span className="text-sm font-bold text-primary-400">{user.completions}</span>
                  </div>
                ))}
              </div>
            )}
          </Card>

          {/* Level Distribution */}
          <Card className="p-4">
            <div className="flex items-center gap-2 mb-4">
              <BarChart3 className="w-4 h-4 text-primary-400" />
              <h2 className="text-sm font-semibold text-zinc-800 dark:text-zinc-100">Distribuicao de Niveis</h2>
            </div>
            {data.levelDistribution.every((l) => l.count === 0) ? (
              <p className="text-xs text-zinc-600 text-center py-6">Sem dados</p>
            ) : (
              <div className="space-y-3">
                {data.levelDistribution.map((range) => {
                  const maxCount = Math.max(...data.levelDistribution.map((l) => l.count), 1);
                  return (
                    <div key={range.label}>
                      <div className="flex items-center justify-between mb-1">
                        <span className="text-xs text-zinc-600 dark:text-zinc-300">Level {range.label}</span>
                        <span className="text-xs font-medium text-zinc-400">
                          {range.count} usuario{range.count !== 1 ? "s" : ""}
                        </span>
                      </div>
                      <HBar value={range.count} max={maxCount} color="bg-primary-500" />
                    </div>
                  );
                })}
              </div>
            )}
          </Card>
        </div>

        {/* ═══════════════════════════════════════════════════════════
            5. RETENTION
        ═══════════════════════════════════════════════════════════ */}
        <Card className="p-4">
          <div className="flex items-center gap-2 mb-4">
            <TrendingUp className="w-4 h-4 text-cyan-400" />
            <h2 className="text-sm font-semibold text-zinc-800 dark:text-zinc-100">Retencao</h2>
          </div>
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            {/* 7-day retention */}
            <div className="p-3 rounded-lg bg-zinc-800/40">
              <div className="flex items-center justify-between mb-2">
                <span className="text-xs text-zinc-400">Ultimos 7 dias</span>
                <span
                  className={cn(
                    "text-lg font-bold",
                    retentionPct7d >= 50 ? "text-green-400" : retentionPct7d >= 25 ? "text-amber-400" : "text-red-400"
                  )}
                >
                  {retentionPct7d}%
                </span>
              </div>
              <div className="flex items-center gap-4 text-[10px]">
                <span className="text-zinc-500">
                  Cadastros: <span className="text-zinc-600 dark:text-zinc-300">{data.retention.registered7d}</span>
                </span>
                <span className="text-zinc-500">
                  Retornaram: <span className="text-zinc-600 dark:text-zinc-300">{data.retention.returned7d}</span>
                </span>
              </div>
              <div className="mt-2">
                <HBar
                  value={data.retention.returned7d}
                  max={Math.max(data.retention.registered7d, 1)}
                  color={retentionPct7d >= 50 ? "bg-green-500" : retentionPct7d >= 25 ? "bg-amber-500" : "bg-red-500"}
                />
              </div>
            </div>

            {/* 30-day retention */}
            <div className="p-3 rounded-lg bg-zinc-800/40">
              <div className="flex items-center justify-between mb-2">
                <span className="text-xs text-zinc-400">Ultimos 30 dias</span>
                <span
                  className={cn(
                    "text-lg font-bold",
                    retentionPct30d >= 50 ? "text-green-400" : retentionPct30d >= 25 ? "text-amber-400" : "text-red-400"
                  )}
                >
                  {retentionPct30d}%
                </span>
              </div>
              <div className="flex items-center gap-4 text-[10px]">
                <span className="text-zinc-500">
                  Cadastros: <span className="text-zinc-600 dark:text-zinc-300">{data.retention.registered30d}</span>
                </span>
                <span className="text-zinc-500">
                  Retornaram: <span className="text-zinc-600 dark:text-zinc-300">{data.retention.returned30d}</span>
                </span>
              </div>
              <div className="mt-2">
                <HBar
                  value={data.retention.returned30d}
                  max={Math.max(data.retention.registered30d, 1)}
                  color={retentionPct30d >= 50 ? "bg-green-500" : retentionPct30d >= 25 ? "bg-amber-500" : "bg-red-500"}
                />
              </div>
            </div>
          </div>
        </Card>

        {/* ═══════════════════════════════════════════════════════════
            V2: CHURN RISK
        ═══════════════════════════════════════════════════════════ */}
        <Card className="p-4">
          <div className="flex items-center gap-2 mb-1">
            <AlertTriangle className="w-4 h-4 text-red-400" />
            <h2 className="text-sm font-semibold text-zinc-800 dark:text-zinc-100">Risco de Churn</h2>
          </div>
          <p className="text-[10px] text-zinc-500 mb-4">Usuarios ativos que pararam nos ultimos 7 dias</p>
          {!data.churnRisk || data.churnRisk.length === 0 ? (
            <p className="text-xs text-zinc-600 text-center py-6">Nenhum usuario em risco</p>
          ) : (
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-1.5 max-h-72 overflow-y-auto">
              {data.churnRisk.map((user) => (
                <div
                  key={user.id}
                  className="flex items-center gap-3 p-2.5 rounded-lg bg-zinc-800/30 border-l-2 border-red-500/50"
                >
                  <div className="flex-1 min-w-0">
                    <p className="text-xs text-zinc-700 dark:text-zinc-200 truncate">{user.name || user.email}</p>
                    {user.name && <p className="text-[10px] text-zinc-600 truncate">{user.email}</p>}
                  </div>
                  <div className="text-right flex-shrink-0">
                    <p className="text-[10px] text-zinc-500">Lv {user.level} · Streak {user.streak}</p>
                    <p className="text-[10px] text-red-400">{formatRelativeTime(user.lastSeenAt)} atras</p>
                  </div>
                </div>
              ))}
            </div>
          )}
        </Card>

        {/* ═══════════════════════════════════════════════════════════
            6. AI COSTS (Collapsible)
        ═══════════════════════════════════════════════════════════ */}
        <Card className="p-4">
          <button
            onClick={() => setShowAiCosts(!showAiCosts)}
            className="flex items-center gap-2 w-full text-left"
          >
            <ChevronRight
              className={cn("w-4 h-4 text-zinc-500 transition-transform", showAiCosts && "rotate-90")}
            />
            <Sparkles className="w-4 h-4 text-primary-400" />
            <h2 className="text-sm font-semibold text-zinc-800 dark:text-zinc-100">Custos de IA</h2>
            <span className="text-xs text-zinc-600 ml-2">
              {formatCost(data.monthlyTotals.costCents)} este mes · {data.monthlyTotals.count} chamadas
            </span>
          </button>

          {showAiCosts && (
            <div className="mt-4 space-y-4 animate-in slide-in-from-top-2 duration-200">
              {/* AI Summary Cards */}
              <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
                <div className="p-3 rounded-lg bg-zinc-800/40">
                  <div className="flex items-center gap-2 mb-1">
                    <Sparkles className="w-3.5 h-3.5 text-primary-400" />
                    <span className="text-[10px] text-zinc-500">Chamadas (mes)</span>
                  </div>
                  <p className="text-lg font-bold text-zinc-800 dark:text-zinc-100">{data.monthlyTotals.count}</p>
                </div>
                <div className="p-3 rounded-lg bg-zinc-800/40">
                  <div className="flex items-center gap-2 mb-1">
                    <Zap className="w-3.5 h-3.5 text-amber-400" />
                    <span className="text-[10px] text-zinc-500">Tokens (mes)</span>
                  </div>
                  <p className="text-lg font-bold text-zinc-800 dark:text-zinc-100">
                    {formatTokens(data.monthlyTotals.inputTokens + data.monthlyTotals.outputTokens)}
                  </p>
                </div>
                <div className="p-3 rounded-lg bg-zinc-800/40">
                  <div className="flex items-center gap-2 mb-1">
                    <DollarSign className="w-3.5 h-3.5 text-green-400" />
                    <span className="text-[10px] text-zinc-500">Custo (mes)</span>
                  </div>
                  <p className="text-lg font-bold text-zinc-800 dark:text-zinc-100">{formatCost(data.monthlyTotals.costCents)}</p>
                </div>
                <div className="p-3 rounded-lg bg-zinc-800/40">
                  <div className="flex items-center gap-2 mb-1">
                    <DollarSign className="w-3.5 h-3.5 text-zinc-400" />
                    <span className="text-[10px] text-zinc-500">Custo total</span>
                  </div>
                  <p className="text-lg font-bold text-zinc-800 dark:text-zinc-100">{formatCost(data.allTimeTotals.costCents)}</p>
                </div>
              </div>

              {/* AI Cost Chart */}
              {data.dailyCosts.length > 0 && (
                <div>
                  <p className="text-[10px] text-zinc-500 uppercase tracking-wider mb-2">Custo IA — 30 dias</p>
                  <LineChart
                    data={data.dailyCosts}
                    valueKey="costCents"
                    color="#8B5CF6"
                    formatValue={(v) => `$${(v / 100).toFixed(4)}`}
                    formatLabel={(v) => `$${(v / 100).toFixed(2)}`}
                  />
                </div>
              )}

              {/* Pluggy Status */}
              {(data.pluggyStats.total > 0 || Object.keys(data.pluggyStats.byStatus).length > 0) && (
                <div>
                  <div className="flex items-center gap-2 mb-2">
                    <Wifi className="w-3.5 h-3.5 text-blue-400" />
                    <p className="text-[10px] text-zinc-500 uppercase tracking-wider">Open Finance (Pluggy)</p>
                  </div>
                  <div className="grid grid-cols-2 lg:grid-cols-4 gap-2">
                    <div className="p-2.5 rounded-lg bg-zinc-800/40">
                      <p className="text-[10px] text-zinc-500 mb-0.5">Usuários</p>
                      <p className="text-sm font-bold text-zinc-700 dark:text-zinc-200">{data.pluggyStats.total}</p>
                    </div>
                    <div className={cn("p-2.5 rounded-lg", data.pluggyStats.totalItems >= 18 ? "bg-red-900/30 border border-red-800/50" : "bg-zinc-800/40")}>
                      <p className="text-[10px] text-zinc-500 mb-0.5">Contas (limite: 20)</p>
                      <p className={cn("text-sm font-bold", data.pluggyStats.totalItems >= 18 ? "text-red-400" : "text-zinc-200")}>
                        {data.pluggyStats.totalItems}/20
                      </p>
                    </div>
                    {Object.entries(data.pluggyStats.byStatus).map(([status, count]) => (
                      <div key={status} className="p-2.5 rounded-lg bg-zinc-800/40">
                        <p className="text-[10px] text-zinc-500 mb-0.5">{status}</p>
                        <p className={cn("text-sm font-bold", PLUGGY_STATUS_COLORS[status] || "text-zinc-600 dark:text-zinc-300")}>
                          {count}
                        </p>
                      </div>
                    ))}
                    {data.pluggyStats.lastSync && (
                      <div className="p-2.5 rounded-lg bg-zinc-800/40">
                        <p className="text-[10px] text-zinc-500 mb-0.5">Ultima sync</p>
                        <p className="text-xs text-zinc-600 dark:text-zinc-300">{formatDateTime(data.pluggyStats.lastSync)}</p>
                      </div>
                    )}
                  </div>
                </div>
              )}

              {/* Recent AI Logs */}
              <div>
                <div className="flex items-center gap-2 mb-2">
                  <Activity className="w-3.5 h-3.5 text-primary-400" />
                  <p className="text-[10px] text-zinc-500 uppercase tracking-wider">Logs recentes</p>
                </div>
                <div className="space-y-1 max-h-64 overflow-y-auto">
                  {data.recentLogs.map((log) => (
                    <div key={log.id} className="flex items-center gap-3 p-2 rounded-lg bg-zinc-800/30">
                      <span className="text-[10px] px-2 py-0.5 rounded-full bg-primary-500/10 text-primary-400 font-medium whitespace-nowrap">
                        {TYPE_LABELS[log.type] || log.type}
                      </span>
                      <span className="text-xs text-zinc-400 truncate flex-1">
                        {log.user.name || log.user.email}
                      </span>
                      <span className="text-[10px] text-zinc-600 whitespace-nowrap">
                        {formatTokens(log.inputTokens + log.outputTokens)} tok
                      </span>
                      <span className="text-[10px] text-green-400 whitespace-nowrap">{formatCost(log.costCents)}</span>
                      <span className="text-[10px] text-zinc-600 whitespace-nowrap">{formatDateTime(log.createdAt)}</span>
                    </div>
                  ))}
                  {data.recentLogs.length === 0 && (
                    <p className="text-xs text-zinc-600 text-center py-4">Nenhum log registrado</p>
                  )}
                </div>
              </div>
            </div>
          )}
        </Card>

        {/* ═══════════════════════════════════════════════════════════
            7. ABUSE FLAGS
        ═══════════════════════════════════════════════════════════ */}
        {data.abuseFlags.length > 0 && (
          <Card className="p-4">
            <div className="flex items-center gap-2 mb-3">
              <AlertTriangle className="w-4 h-4 text-amber-400" />
              <h2 className="text-sm font-semibold text-zinc-800 dark:text-zinc-100">Alertas</h2>
            </div>
            <div className="space-y-2">
              {data.abuseFlags.map((flag) => (
                <div
                  key={flag.userId}
                  className="flex items-center gap-3 p-3 bg-amber-500/5 border border-amber-500/20 rounded-xl"
                >
                  <span className="text-sm text-zinc-600 dark:text-zinc-300">{flag.name || flag.email}</span>
                  <div className="flex gap-1 flex-wrap">
                    {flag.flags.map((f) => (
                      <span
                        key={f}
                        className="px-2 py-0.5 text-[10px] bg-amber-500/20 text-amber-300 rounded-full font-medium"
                      >
                        {FLAG_LABELS[f] || f}
                      </span>
                    ))}
                  </div>
                </div>
              ))}
            </div>
          </Card>
        )}

        {/* ═══════════════════════════════════════════════════════════
            8. USERS TABLE (with expanded profile + modules)
        ═══════════════════════════════════════════════════════════ */}
        <Card className="p-4">
          <div className="flex items-center gap-3 mb-4">
            <Users className="w-4 h-4 text-primary-400" />
            <h2 className="text-sm font-semibold text-zinc-800 dark:text-zinc-100">Usuarios</h2>
            <span className="text-xs text-zinc-600">({data.totalUsers} total)</span>
            <div className="flex-1" />
            <div className="relative">
              <input
                type="text"
                placeholder="Buscar nome ou email..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className="w-44 lg:w-64 px-3 py-1.5 text-xs bg-zinc-800/80 border border-zinc-700 rounded-lg text-zinc-700 dark:text-zinc-200 placeholder-zinc-600 focus:outline-none focus:border-primary-500/50 transition-colors"
              />
              {searchQuery && (
                <button
                  onClick={() => setSearchQuery("")}
                  className="absolute right-2 top-1/2 -translate-y-1/2 text-zinc-600 hover:text-zinc-400"
                >
                  <X className="w-3 h-3" />
                </button>
              )}
            </div>
          </div>

          <div className="overflow-x-auto -mx-4 px-4">
            <table className="w-full text-sm min-w-[800px]">
              <thead>
                <tr className="border-b border-zinc-200 dark:border-zinc-800 text-zinc-500 text-xs">
                  <th className="text-left py-2.5 px-3">Usuario</th>
                  {(["level", "xp", "coins", "streak"] as const).map((col) => (
                    <th
                      key={col}
                      className="text-right py-2.5 px-3 cursor-pointer select-none hover:text-zinc-300 transition-colors whitespace-nowrap"
                      onClick={() => handleSort(col)}
                    >
                      {col === "level" ? "Level" : col === "xp" ? "XP" : col === "coins" ? "Coins" : "Streak"}
                      {" "}{sortCol === col ? (sortDir === "asc" ? "↑" : "↓") : <span className="opacity-25">↕</span>}
                    </th>
                  ))}
                  <th
                    className="text-right py-2.5 px-3 cursor-pointer select-none hover:text-zinc-300 transition-colors"
                    onClick={() => handleSort("calls")}
                  >
                    IA Calls {sortCol === "calls" ? (sortDir === "asc" ? "↑" : "↓") : <span className="opacity-25">↕</span>}
                  </th>
                  <th
                    className="text-right py-2.5 px-3 cursor-pointer select-none hover:text-zinc-300 transition-colors"
                    onClick={() => handleSort("cost")}
                  >
                    Custo {sortCol === "cost" ? (sortDir === "asc" ? "↑" : "↓") : <span className="opacity-25">↕</span>}
                  </th>
                  <th
                    className="text-left py-2.5 px-3 cursor-pointer select-none hover:text-zinc-300 transition-colors"
                    onClick={() => handleSort("since")}
                  >
                    Desde {sortCol === "since" ? (sortDir === "asc" ? "↑" : "↓") : <span className="opacity-25">↕</span>}
                  </th>
                  <th
                    className="text-left py-2.5 px-3 cursor-pointer select-none hover:text-zinc-300 transition-colors"
                    onClick={() => handleSort("active")}
                  >
                    Ativa {sortCol === "active" ? (sortDir === "asc" ? "↑" : "↓") : <span className="opacity-25">↕</span>}
                  </th>
                </tr>
              </thead>
              <tbody>
                {sortedUsers.map((user) => {
                  const totalCalls = getUserTotalAiCalls(user);
                  const totalCost = getUserTotalCost(user);
                  const isExpanded = expandedUser === user.id;

                  return (
                    <React.Fragment key={user.id}>
                      <tr
                        className="hover:bg-zinc-100 dark:hover:bg-zinc-800/30 transition-colors cursor-pointer"
                        onClick={() => toggleUser(user.id)}
                      >
                        <td className="text-left py-2.5 px-3">
                          <div className="flex items-center gap-2 min-w-0">
                            <ChevronDown
                              className={cn(
                                "w-3.5 h-3.5 text-zinc-600 transition-transform flex-shrink-0",
                                isExpanded && "rotate-180"
                              )}
                            />
                            <div className="min-w-0">
                              <p className="text-zinc-700 dark:text-zinc-200 truncate text-left">{user.name || "\u2014"}</p>
                              <p className="text-[10px] text-zinc-600 truncate text-left">{user.email}</p>
                            </div>
                          </div>
                        </td>
                        <td className="text-right py-2.5 px-3 text-zinc-600 dark:text-zinc-300 whitespace-nowrap">
                          {user.stats?.level ?? 1}
                        </td>
                        <td className="text-right py-2.5 px-3 text-zinc-600 dark:text-zinc-300 whitespace-nowrap">
                          {user.stats?.totalXp ?? 0}
                        </td>
                        <td className="text-right py-2.5 px-3 text-amber-400 whitespace-nowrap">
                          {user.stats?.totalCoins ?? 0}
                        </td>
                        <td className="text-right py-2.5 px-3 text-zinc-600 dark:text-zinc-300 whitespace-nowrap">
                          {user.stats?.globalStreak ?? 0}
                        </td>
                        <td className="text-right py-2.5 px-3 text-zinc-600 dark:text-zinc-300 whitespace-nowrap">{totalCalls}</td>
                        <td className="text-right py-2.5 px-3 text-green-400 whitespace-nowrap">
                          {formatCost(totalCost)}
                        </td>
                        <td className="text-left py-2.5 px-3 text-zinc-500 whitespace-nowrap">
                          {formatDate(user.createdAt)}
                        </td>
                        <td className="text-left py-2.5 px-3 whitespace-nowrap">
                          {user.lastSeenAt ? (
                            <span
                              className={cn(
                                "text-[10px] px-2 py-0.5 rounded-full font-medium",
                                isActiveToday(user.lastSeenAt)
                                  ? "bg-green-500/15 text-green-400"
                                  : isActive7d(user.lastSeenAt)
                                    ? "bg-amber-500/15 text-amber-400"
                                    : "bg-zinc-700/30 text-zinc-600"
                              )}
                            >
                              {isActiveToday(user.lastSeenAt)
                                ? "Hoje"
                                : isActive7d(user.lastSeenAt)
                                  ? formatRelativeTime(user.lastSeenAt)
                                  : "Inativo"}
                            </span>
                          ) : (
                            <span className="text-[10px] text-zinc-700">--</span>
                          )}
                        </td>
                      </tr>

                      {/* Expanded user detail: Profile + AI usage */}
                      {isExpanded && (
                        <tr>
                          <td colSpan={9} className="p-0">
                            <div className="px-10 pb-3 pt-1 space-y-4">
                              {/* Perfil section */}
                              <div>
                                <p className="text-[10px] text-zinc-500 uppercase tracking-wider mb-2">Perfil</p>
                                <div className="grid grid-cols-2 lg:grid-cols-4 gap-2 mb-3">
                                  <div className="p-2.5 rounded-lg bg-zinc-800/50 border border-zinc-700/30">
                                    <p className="text-[10px] text-zinc-500 uppercase tracking-wider mb-1">Habitos</p>
                                    <p className="text-sm font-bold text-zinc-700 dark:text-zinc-200">{user.habitCount}</p>
                                  </div>
                                  <div className="p-2.5 rounded-lg bg-zinc-800/50 border border-zinc-700/30">
                                    <p className="text-[10px] text-zinc-500 uppercase tracking-wider mb-1">Completions (mes)</p>
                                    <p className="text-sm font-bold text-zinc-700 dark:text-zinc-200">{user.completionsMonth}</p>
                                  </div>
                                  <div className="p-2.5 rounded-lg bg-zinc-800/50 border border-zinc-700/30">
                                    <p className="text-[10px] text-zinc-500 uppercase tracking-wider mb-1">Transacoes</p>
                                    <p className="text-sm font-bold text-zinc-700 dark:text-zinc-200">{user.transactionCount}</p>
                                  </div>
                                  <div className="p-2.5 rounded-lg bg-zinc-800/50 border border-zinc-700/30">
                                    <p className="text-[10px] text-zinc-500 uppercase tracking-wider mb-1">Modulos</p>
                                    <div className="flex flex-wrap gap-1 mt-0.5">
                                      {user.modules && user.modules.length > 0 ? (
                                        user.modules.map((mod) => (
                                          <span
                                            key={mod}
                                            className={cn(
                                              "text-[9px] px-1.5 py-0.5 rounded-full font-medium",
                                              MODULE_PILL_COLORS[mod] || "bg-zinc-500/15 text-zinc-400"
                                            )}
                                          >
                                            {mod}
                                          </span>
                                        ))
                                      ) : (
                                        <span className="text-[10px] text-zinc-600">--</span>
                                      )}
                                    </div>
                                  </div>
                                </div>
                              </div>

                              {/* Uso de IA section */}
                              <div>
                                <p className="text-[10px] text-zinc-500 uppercase tracking-wider mb-2">Uso de IA</p>
                                {Object.keys(user.aiUsage).length > 0 ? (
                                  <div className="grid grid-cols-2 lg:grid-cols-3 gap-2">
                                    {Object.entries(user.aiUsage).map(([type, entry]) => (
                                      <div
                                        key={type}
                                        className="p-2.5 rounded-lg bg-zinc-800/50 border border-zinc-700/30"
                                      >
                                        <p className="text-[10px] text-zinc-500 uppercase tracking-wider mb-1">
                                          {TYPE_LABELS[type] || type}
                                        </p>
                                        <div className="flex items-center justify-between">
                                          <span className="text-xs text-zinc-600 dark:text-zinc-300 font-medium">{entry.count}x</span>
                                          <span className="text-[10px] text-green-400">
                                            {formatCost(entry.costCents)}
                                          </span>
                                        </div>
                                        <p className="text-[10px] text-zinc-600 mt-0.5">
                                          {formatTokens(entry.inputTokens)} in / {formatTokens(entry.outputTokens)} out
                                        </p>
                                      </div>
                                    ))}
                                  </div>
                                ) : (
                                  <p className="text-xs text-zinc-600">Nenhum uso de IA registrado</p>
                                )}
                              </div>

                              {/* Ultimas acoes section */}
                              <div>
                                <p className="text-[10px] text-zinc-500 uppercase tracking-wider mb-2">Ultimas Acoes</p>
                                {userActivity[user.id] === "loading" ? (
                                  <p className="text-xs text-zinc-600">Carregando...</p>
                                ) : !userActivity[user.id] || (userActivity[user.id] as UserActivityEvent[]).length === 0 ? (
                                  <p className="text-xs text-zinc-600">Nenhuma acao registrada</p>
                                ) : (
                                  <div className="space-y-1 max-h-48 overflow-y-auto">
                                    {(userActivity[user.id] as UserActivityEvent[]).map((ev) => {
                                      const colorMap: Record<string, string> = {
                                        green: "bg-green-500/10 text-green-400",
                                        emerald: "bg-emerald-500/10 text-emerald-400",
                                        red: "bg-red-500/10 text-red-400",
                                        violet: "bg-violet-500/10 text-violet-400",
                                        amber: "bg-amber-500/10 text-amber-400",
                                        orange: "bg-orange-500/10 text-orange-400",
                                      };
                                      const pill = colorMap[ev.color] ?? "bg-zinc-500/10 text-zinc-400";
                                      return (
                                        <div key={ev.id} className="flex items-center gap-2 p-1.5 rounded bg-zinc-800/20">
                                          <span className={cn("text-[9px] px-1.5 py-0.5 rounded-full font-medium whitespace-nowrap", pill)}>
                                            {ev.label}
                                          </span>
                                          <span className="text-xs text-zinc-400 truncate flex-1">{ev.detail}</span>
                                          <span className="text-[9px] text-zinc-600 whitespace-nowrap flex-shrink-0">
                                            {formatDateTime(ev.createdAt)}
                                          </span>
                                        </div>
                                      );
                                    })}
                                  </div>
                                )}
                              </div>
                            </div>
                          </td>
                        </tr>
                      )}
                    </React.Fragment>
                  );
                })}
                {data.users.length === 0 && (
                  <tr>
                    <td colSpan={9} className="text-center py-8 text-xs text-zinc-600">
                      {searchQuery ? "Nenhum usuario encontrado" : "Nenhum usuario registrado"}
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>

          {/* Pagination */}
          {totalPages > 1 && (
            <div className="flex items-center justify-between mt-4 pt-3 border-t border-zinc-200 dark:border-zinc-800">
              <span className="text-xs text-zinc-600">
                {(data.page - 1) * data.perPage + 1}-{Math.min(data.page * data.perPage, data.totalUsers)} de{" "}
                {data.totalUsers}
              </span>
              <div className="flex gap-1">
                <button
                  onClick={() => setCurrentPage((p) => Math.max(1, p - 1))}
                  disabled={data.page <= 1}
                  className="px-3 py-1 text-xs rounded-lg bg-zinc-100 dark:bg-zinc-800 text-zinc-400 hover:bg-zinc-700 disabled:opacity-30 disabled:cursor-not-allowed transition-colors"
                >
                  Anterior
                </button>
                <span className="px-3 py-1 text-xs text-zinc-600">
                  {data.page}/{totalPages}
                </span>
                <button
                  onClick={() => setCurrentPage((p) => p + 1)}
                  disabled={data.page >= totalPages}
                  className="px-3 py-1 text-xs rounded-lg bg-zinc-100 dark:bg-zinc-800 text-zinc-400 hover:bg-zinc-700 disabled:opacity-30 disabled:cursor-not-allowed transition-colors"
                >
                  Proximo
                </button>
              </div>
            </div>
          )}
        </Card>
      </div>
    </div>
  );
}
