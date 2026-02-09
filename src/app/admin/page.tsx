"use client";

import React, { useState, useEffect } from "react";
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
} from "lucide-react";
import { cn } from "@/lib/utils";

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
  stats: UserStats | null;
  aiUsage: Record<string, AiUsageEntry>;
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

interface AdminData {
  users: AdminUser[];
  monthlyTotals: { count: number; inputTokens: number; outputTokens: number; costCents: number };
  allTimeTotals: { count: number; inputTokens: number; outputTokens: number; costCents: number };
  abuseFlags: AbuseFlag[];
  recentLogs: RecentLog[];
}

const TYPE_LABELS: Record<string, string> = {
  meal_plan_generate: "Gerar Plano",
  meal_plan_adjust: "Ajustar Plano",
  meal_estimate_text: "Estimar Texto",
  meal_estimate_photo: "Estimar Foto",
  transaction_classify: "Classificar Tx",
};

const FLAG_LABELS: Record<string, string> = {
  high_ai_usage: "Uso alto de IA",
  high_cost: "Custo alto",
  suspicious_xp_rate: "XP suspeito",
};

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

export default function AdminPage() {
  const [data, setData] = useState<AdminData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [expandedUser, setExpandedUser] = useState<string | null>(null);

  useEffect(() => {
    fetch("/api/admin/stats")
      .then(async (res) => {
        if (res.status === 403) {
          setError("Acesso negado");
          return;
        }
        if (!res.ok) throw new Error("Erro ao carregar dados");
        setData(await res.json());
      })
      .catch(() => setError("Erro ao carregar dados"))
      .finally(() => setLoading(false));
  }, []);

  if (loading) {
    return (
      <div className="min-h-screen bg-[#0E0F12] p-6">
        <div className="max-w-6xl mx-auto space-y-4">
          <div className="h-8 w-48 bg-zinc-800 rounded animate-pulse" />
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
            {[1, 2, 3, 4].map((i) => (
              <div key={i} className="h-24 bg-zinc-900 rounded-xl animate-pulse" />
            ))}
          </div>
          <div className="h-96 bg-zinc-900 rounded-xl animate-pulse" />
        </div>
      </div>
    );
  }

  if (error) {
    return (
      <div className="min-h-screen bg-[#0E0F12] flex items-center justify-center">
        <Card className="p-8 text-center max-w-sm">
          <Shield className="w-12 h-12 text-red-400 mx-auto mb-4" />
          <h1 className="text-xl font-bold text-zinc-100 mb-2">{error}</h1>
          <p className="text-sm text-zinc-500">Voce nao tem permissao para acessar esta pagina.</p>
        </Card>
      </div>
    );
  }

  if (!data) return null;

  const getUserTotalAiCalls = (u: AdminUser) =>
    Object.values(u.aiUsage).reduce((sum, v) => sum + v.count, 0);
  const getUserTotalCost = (u: AdminUser) =>
    Object.values(u.aiUsage).reduce((sum, v) => sum + v.costCents, 0);

  return (
    <div className="min-h-screen bg-[#0E0F12] p-4 lg:p-6">
      <div className="max-w-6xl mx-auto space-y-6">
        {/* Header */}
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-primary-900/30 flex items-center justify-center">
            <Shield className="w-5 h-5 text-primary-400" />
          </div>
          <div>
            <h1 className="text-xl font-bold text-zinc-100">Painel Admin</h1>
            <p className="text-xs text-zinc-500">{data.users.length} usuarios registrados</p>
          </div>
        </div>

        {/* Summary Cards */}
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
          <Card className="p-4">
            <div className="flex items-center gap-2 mb-2">
              <Sparkles className="w-4 h-4 text-primary-400" />
              <span className="text-xs text-zinc-500">Chamadas IA (mes)</span>
            </div>
            <p className="text-2xl font-bold text-zinc-100">{data.monthlyTotals.count}</p>
          </Card>
          <Card className="p-4">
            <div className="flex items-center gap-2 mb-2">
              <Zap className="w-4 h-4 text-amber-400" />
              <span className="text-xs text-zinc-500">Tokens (mes)</span>
            </div>
            <p className="text-2xl font-bold text-zinc-100">
              {formatTokens(data.monthlyTotals.inputTokens + data.monthlyTotals.outputTokens)}
            </p>
          </Card>
          <Card className="p-4">
            <div className="flex items-center gap-2 mb-2">
              <DollarSign className="w-4 h-4 text-green-400" />
              <span className="text-xs text-zinc-500">Custo (mes)</span>
            </div>
            <p className="text-2xl font-bold text-zinc-100">{formatCost(data.monthlyTotals.costCents)}</p>
          </Card>
          <Card className="p-4">
            <div className="flex items-center gap-2 mb-2">
              <DollarSign className="w-4 h-4 text-zinc-400" />
              <span className="text-xs text-zinc-500">Custo total</span>
            </div>
            <p className="text-2xl font-bold text-zinc-100">{formatCost(data.allTimeTotals.costCents)}</p>
          </Card>
        </div>

        {/* Abuse Flags */}
        {data.abuseFlags.length > 0 && (
          <Card className="p-4">
            <div className="flex items-center gap-2 mb-3">
              <AlertTriangle className="w-4 h-4 text-amber-400" />
              <h2 className="text-sm font-semibold text-zinc-100">Alertas</h2>
            </div>
            <div className="space-y-2">
              {data.abuseFlags.map((flag) => (
                <div
                  key={flag.userId}
                  className="flex items-center gap-3 p-3 bg-amber-500/5 border border-amber-500/20 rounded-xl"
                >
                  <span className="text-sm text-zinc-300">{flag.name || flag.email}</span>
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

        {/* Users Table */}
        <Card className="p-4">
          <div className="flex items-center gap-2 mb-4">
            <Users className="w-4 h-4 text-primary-400" />
            <h2 className="text-sm font-semibold text-zinc-100">Usuarios</h2>
          </div>

          <div className="overflow-x-auto -mx-4 px-4">
            <table className="w-full text-sm min-w-[700px]">
              <thead>
                <tr className="border-b border-zinc-800 text-zinc-500 text-xs">
                  <th className="text-left py-2.5 px-3">Usuario</th>
                  <th className="text-right py-2.5 px-3">Level</th>
                  <th className="text-right py-2.5 px-3">XP</th>
                  <th className="text-right py-2.5 px-3">Coins</th>
                  <th className="text-right py-2.5 px-3">Streak</th>
                  <th className="text-right py-2.5 px-3">IA Calls</th>
                  <th className="text-right py-2.5 px-3">Custo</th>
                  <th className="text-left py-2.5 px-3">Desde</th>
                </tr>
              </thead>
              <tbody>
                {data.users.map((user) => {
                  const totalCalls = getUserTotalAiCalls(user);
                  const totalCost = getUserTotalCost(user);
                  const isExpanded = expandedUser === user.id;

                  return (
                    <React.Fragment key={user.id}>
                      <tr
                        className="hover:bg-zinc-800/30 transition-colors cursor-pointer"
                        onClick={() => setExpandedUser(isExpanded ? null : user.id)}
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
                              <p className="text-zinc-200 truncate text-left">{user.name || "—"}</p>
                              <p className="text-[10px] text-zinc-600 truncate text-left">{user.email}</p>
                            </div>
                          </div>
                        </td>
                        <td className="text-right py-2.5 px-3 text-zinc-300 whitespace-nowrap">
                          {user.stats?.level ?? 1}
                        </td>
                        <td className="text-right py-2.5 px-3 text-zinc-300 whitespace-nowrap">
                          {user.stats?.totalXp ?? 0}
                        </td>
                        <td className="text-right py-2.5 px-3 text-amber-400 whitespace-nowrap">
                          {user.stats?.totalCoins ?? 0}
                        </td>
                        <td className="text-right py-2.5 px-3 text-zinc-300 whitespace-nowrap">
                          {user.stats?.globalStreak ?? 0}
                        </td>
                        <td className="text-right py-2.5 px-3 text-zinc-300 whitespace-nowrap">{totalCalls}</td>
                        <td className="text-right py-2.5 px-3 text-green-400 whitespace-nowrap">
                          {formatCost(totalCost)}
                        </td>
                        <td className="text-left py-2.5 px-3 text-zinc-500 whitespace-nowrap">
                          {formatDate(user.createdAt)}
                        </td>
                      </tr>

                      {/* Expanded AI usage detail */}
                      {isExpanded && (
                        <tr>
                          <td colSpan={8} className="p-0">
                            {Object.keys(user.aiUsage).length > 0 ? (
                              <div className="px-10 pb-3 pt-1">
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
                                        <span className="text-xs text-zinc-300 font-medium">{entry.count}x</span>
                                        <span className="text-[10px] text-green-400">{formatCost(entry.costCents)}</span>
                                      </div>
                                      <p className="text-[10px] text-zinc-600 mt-0.5">
                                        {formatTokens(entry.inputTokens)} in / {formatTokens(entry.outputTokens)} out
                                      </p>
                                    </div>
                                  ))}
                                </div>
                              </div>
                            ) : (
                              <div className="px-10 pb-3 pt-1">
                                <p className="text-xs text-zinc-600">Nenhum uso de IA registrado</p>
                              </div>
                            )}
                          </td>
                        </tr>
                      )}
                    </React.Fragment>
                  );
                })}
              </tbody>
            </table>
          </div>
        </Card>

        {/* Recent AI Logs */}
        <Card className="p-4">
          <div className="flex items-center gap-2 mb-4">
            <Activity className="w-4 h-4 text-primary-400" />
            <h2 className="text-sm font-semibold text-zinc-100">Logs recentes de IA</h2>
          </div>

          <div className="space-y-1.5 max-h-80 overflow-y-auto">
            {data.recentLogs.map((log) => (
              <div
                key={log.id}
                className="flex items-center gap-3 p-2.5 rounded-lg bg-zinc-800/30"
              >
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
        </Card>
      </div>
    </div>
  );
}
