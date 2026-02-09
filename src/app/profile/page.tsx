import { redirect } from "next/navigation";
import { auth } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { calculateLevel, getLevelInfo } from "@/lib/levels";
import { UserAvatar } from "@/components/profile/user-avatar";
import { Trophy, TrendingUp, Flame, Calendar, Award, Star } from "lucide-react";

export default async function ProfilePage() {
  const session = await auth();

  if (!session?.user?.id) {
    redirect("/login");
  }

  // Busca dados do usuário
  const user = await prisma.user.findUnique({
    where: { id: session.user.id },
    include: {
      stats: true,
    },
  });

  if (!user || !user.stats) {
    redirect("/");
  }

  const levelInfo = getLevelInfo(user.stats.totalXp);

  // Mock de badges (implementar depois)
  const mockBadges = [
    { id: "1", name: "Primeira Missão", icon: "🎯", description: "Complete seu primeiro check-in", unlockedAt: new Date() },
    { id: "2", name: "Streak de Fogo", icon: "🔥", description: "7 dias consecutivos", unlockedAt: new Date() },
    { id: "3", name: "Nível 5", icon: "⭐", description: "Alcançou o nível 5", unlockedAt: new Date() },
    { id: "4", name: "100 XP", icon: "✨", description: "Acumulou 100 XP", unlockedAt: new Date() },
    { id: "5", name: "Mestre das Moedas", icon: "🪙", description: "Acumulou 50 moedas", unlockedAt: new Date() },
  ];

  // Mock de stats (implementar depois)
  const profileStats = {
    totalDays: 30,
    completedDays: 22,
    completionRate: 73,
    bestStreak: 14,
    totalHabitsCompleted: 156,
  };

  return (
    <div className="min-h-screen bg-zinc-950 pb-20">
      {/* Hero Header */}
      <div className="relative bg-gradient-to-br from-primary-500/20 via-purple-500/10 to-transparent border-b border-zinc-800">
        <div className="max-w-4xl mx-auto px-6 py-12">
          <div className="flex flex-col lg:flex-row items-center lg:items-start gap-6">
            {/* Avatar Grande */}
            <UserAvatar
              name={user.name || "Usuário"}
              level={levelInfo.level}
              xpProgress={levelInfo.progressPercentage}
              size="xl"
              showRing={true}
            />

            {/* Info */}
            <div className="flex-1 text-center lg:text-left">
              <h1 className="text-3xl lg:text-4xl font-black text-zinc-100 mb-2">
                {user.name || "Usuário"}
              </h1>
              <p className="text-lg text-zinc-400 mb-4">{levelInfo.title}</p>

              {/* Badges rápidos */}
              <div className="flex flex-wrap items-center justify-center lg:justify-start gap-2 mb-6">
                <div className="px-3 py-1.5 rounded-full bg-yellow-500/20 border border-yellow-500/30">
                  <span className="text-sm font-bold text-yellow-400">Nível {levelInfo.level}</span>
                </div>
                <div className="px-3 py-1.5 rounded-full bg-purple-500/20 border border-purple-500/30">
                  <span className="text-sm font-bold text-purple-400">{user.stats.totalXp} XP</span>
                </div>
                <div className="px-3 py-1.5 rounded-full bg-blue-500/20 border border-blue-500/30">
                  <span className="text-sm font-bold text-blue-400">{user.stats.totalCoins} moedas</span>
                </div>
                {user.stats.globalStreak > 0 && (
                  <div className="px-3 py-1.5 rounded-full bg-orange-500/20 border border-orange-500/30">
                    <span className="text-sm font-bold text-orange-400">🔥 {user.stats.globalStreak} dias</span>
                  </div>
                )}
              </div>

              {/* XP Progress */}
              <div>
                <div className="flex items-center justify-between text-sm text-zinc-400 mb-2">
                  <span>Progresso para Nível {levelInfo.level + 1}</span>
                  <span className="font-mono">{levelInfo.xpProgress}/{levelInfo.xpNeeded} XP</span>
                </div>
                <div className="h-3 bg-zinc-800 rounded-full overflow-hidden">
                  <div
                    className="h-full bg-gradient-to-r from-primary-500 to-purple-500 rounded-full transition-all"
                    style={{ width: `${levelInfo.progressPercentage}%` }}
                  />
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>

      <div className="max-w-4xl mx-auto px-6 py-8">
        {/* Grid de Stats */}
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-4 mb-8">
          <div className="bg-zinc-900 border border-zinc-800 rounded-xl p-4">
            <div className="flex items-center gap-2 mb-2">
              <Calendar className="w-4 h-4 text-blue-400" />
              <span className="text-xs text-zinc-500">Dias ativos</span>
            </div>
            <p className="text-2xl font-bold text-zinc-100">{profileStats.completedDays}</p>
            <p className="text-xs text-zinc-600">de {profileStats.totalDays} dias</p>
          </div>

          <div className="bg-zinc-900 border border-zinc-800 rounded-xl p-4">
            <div className="flex items-center gap-2 mb-2">
              <TrendingUp className="w-4 h-4 text-green-400" />
              <span className="text-xs text-zinc-500">Taxa de sucesso</span>
            </div>
            <p className="text-2xl font-bold text-zinc-100">{profileStats.completionRate}%</p>
            <p className="text-xs text-zinc-600">completude</p>
          </div>

          <div className="bg-zinc-900 border border-zinc-800 rounded-xl p-4">
            <div className="flex items-center gap-2 mb-2">
              <Flame className="w-4 h-4 text-orange-400" />
              <span className="text-xs text-zinc-500">Melhor streak</span>
            </div>
            <p className="text-2xl font-bold text-zinc-100">{profileStats.bestStreak}</p>
            <p className="text-xs text-zinc-600">dias consecutivos</p>
          </div>

          <div className="bg-zinc-900 border border-zinc-800 rounded-xl p-4">
            <div className="flex items-center gap-2 mb-2">
              <Star className="w-4 h-4 text-yellow-400" />
              <span className="text-xs text-zinc-500">Hábitos</span>
            </div>
            <p className="text-2xl font-bold text-zinc-100">{profileStats.totalHabitsCompleted}</p>
            <p className="text-xs text-zinc-600">completados</p>
          </div>
        </div>

        {/* Conquistas */}
        <div className="bg-zinc-900 border border-zinc-800 rounded-2xl p-6 mb-8">
          <div className="flex items-center gap-3 mb-6">
            <div className="p-2 rounded-lg bg-yellow-500/10">
              <Trophy className="w-5 h-5 text-yellow-500" />
            </div>
            <div>
              <h2 className="text-xl font-bold text-zinc-100">Conquistas</h2>
              <p className="text-sm text-zinc-500">{mockBadges.length} badges desbloqueados</p>
            </div>
          </div>

          <div className="grid grid-cols-3 lg:grid-cols-5 gap-4">
            {mockBadges.map((badge) => (
              <div
                key={badge.id}
                className="group relative aspect-square rounded-xl bg-zinc-800 border border-zinc-700 hover:border-primary-500/50 transition-all cursor-pointer flex flex-col items-center justify-center p-3"
              >
                <span className="text-4xl mb-2">{badge.icon}</span>
                <p className="text-xs font-medium text-zinc-400 text-center">{badge.name}</p>

                {/* Tooltip */}
                <div className="absolute bottom-full left-1/2 -translate-x-1/2 mb-2 opacity-0 group-hover:opacity-100 transition-opacity pointer-events-none z-10 w-48">
                  <div className="bg-zinc-950 border border-zinc-700 rounded-lg px-3 py-2">
                    <p className="text-xs font-medium text-zinc-100 mb-1">{badge.name}</p>
                    <p className="text-xs text-zinc-400">{badge.description}</p>
                  </div>
                </div>
              </div>
            ))}

            {/* Locked badges */}
            {Array.from({ length: 5 }).map((_, i) => (
              <div
                key={`locked-${i}`}
                className="aspect-square rounded-xl bg-zinc-800/50 border-2 border-dashed border-zinc-700 flex items-center justify-center"
              >
                <span className="text-4xl text-zinc-700">🔒</span>
              </div>
            ))}
          </div>
        </div>

        {/* Em breve */}
        <div className="bg-gradient-to-br from-primary-500/5 to-purple-500/5 border border-primary-500/20 rounded-2xl p-8 text-center">
          <Award className="w-12 h-12 text-primary-500 mx-auto mb-4" />
          <h3 className="text-lg font-bold text-zinc-100 mb-2">Mais funcionalidades em breve!</h3>
          <p className="text-sm text-zinc-400 max-w-md mx-auto">
            Histórico detalhado, rankings, perfil público compartilhável e muito mais chegando em breve.
          </p>
        </div>
      </div>
    </div>
  );
}
