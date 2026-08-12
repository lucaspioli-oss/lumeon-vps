/**
 * POST /api/focus/claim-daily
 *
 * Modo Foco (iOS) — "mesada da Lu": credita UMA VEZ POR DIA o ganho de um dia de
 * foco qualificado (>= 15 min). Dois eixos de recompensa, ambos autoritativos no
 * servidor e ambos sob o MESMO portão (dia qualifica => credita os dois):
 *   - COINS (carteira UserStats.totalCoins, a MESMA do /shop): recompostos do ZERO
 *     a partir de FocusSession (mesma fonte do GET /focus/summary), escalam com
 *     streak × stage. IGNORA qualquer número do cliente (anti-cheat).
 *   - XP (Lu Viva F3 — UserStats.totalXp): FIXO por dia honrado (FOCUS_DAY_XP),
 *     SEM multiplicador de stage/streak. O XP existe para subir o nível da conta;
 *     a forma da Lu (Orbe → Alma → Evoluído) vem do nível, não do tempo de foco.
 *     Acoplar XP ao stage criaria loop de feedback (stage↑→XP↑→nível↑→stage↑).
 * O app calcula um palpite local só pra UI; o crédito real é este. Desistir não
 * castiga saldo nem XP — dia que não rende só não rende.
 *
 * Body: { day: "yyyy-MM-dd" (local do device), requestId: string (== day),
 *         restWeekdays?: number[] (ISO 1=Seg..7=Dom — dias de folga, Lu Viva F4),
 *         routineCount?: number (nº de rotinas habilitadas no app, Lu Viva F5),
 *         capMinutes?: number (teto diário em min; ausente => sem teto, Lu Viva F5) }
 *   - restWeekdays: ADITIVO e OPCIONAL. Ausente/vazio => sem folga (comportamento
 *     idêntico ao atual). Quando presente, a streak terminando em `day` atravessa
 *     dias de FOLGA não-qualificados sem quebrar (pulados, sem contar como foco) —
 *     streak maior => mais coins via dayCoinReward. Sanitizado server-side
 *     (anti-cheat, NÃO confia no device): inteiros 1..7, dedup, teto de 3/semana
 *     (menores primeiro). Afeta SÓ o streak/coins — NÃO o portão de 15 min nem o XP.
 *   - routineCount/capMinutes: ADITIVOS e OPCIONAIS (Lu Viva F5). A felicidade da Lu
 *     é LOCAL (o app calcula e mostra na hora); o servidor só RECOMPÕE a intensidade
 *     do setup (mesma regra do isIntenseFocusSetup do app: >= 2 rotinas habilitadas OU
 *     teto <= 60 min) e a GRAVA em FocusDailyClaim.intense — auditoria + futuro em que
 *     a intensidade module o crédito. Sanitizados server-side (anti-cheat, NÃO confia
 *     no device): routineCount inteiro em [0,50]; capMinutes inteiro 0<n<=1440 ou null.
 *     Ausentes => intense false (nada muda). Afetam SÓ o registro — NÃO coins, NÃO XP,
 *     NÃO o portão de 15 min, NÃO a folga.
 * 200:  { coinsRemaining, coinsAwarded, xp, leveledUp, newLevel, newTitle, intense }
 *         - coinsRemaining: saldo da carteira após o crédito (ou atual, no replay)
 *         - coinsAwarded:   ganho de coins AUTORITATIVO do dia (recomposto agora; no
 *                           replay, o valor GRAVADO no claim original — nunca recomputa,
 *                           nunca 0). App usa coinsRemaining no toast e coinsAwarded no
 *                           chip "+N 🪙". Campo sempre presente.
 *         - xp:             XP creditado NESTE claim (== FOCUS_DAY_XP no crédito; no
 *                           replay, o xpAwarded GRAVADO — informativo, não dobra a conta).
 *         - leveledUp:      true SÓ quando ESTE claim cruzou uma faixa de nível.
 *                           SEMPRE false no replay (não re-dispara o modal de level-up).
 *         - newLevel/newTitle: nível/título recalculados server-side (mesma curva
 *                           calculateLevel das outras rotas de gamificação). Sempre
 *                           presentes (no replay = nível atual do UserStats).
 *         - intense:        intensidade do setup recomposta/gravada NESTE claim (Lu Viva
 *                           F5; no replay, o intense GRAVADO no original). ADITIVO — o app
 *                           atual IGNORA (a felicidade é local), mas completa o contrato.
 *         App faz parse tolerante: campos novos ausentes => xp 0 / leveledUp false /
 *         newLevel,newTitle null. Sem eles o app sobe coins mas não evolui a forma.
 *
 * Status (a outbox do app só LARGA o dia em 2xx; qualquer não-2xx mantém e reenvia):
 *   200 creditou agora OU replay já-creditado (idempotência) — resolvido pra sempre
 *   409 { code: "not_qualified_yet" } — o dia ainda não tem >= 15 min no servidor.
 *       TRANSITÓRIO: POST /focus/sessions e este claim disparam no MESMO flush
 *       (concorrentes); o claim pode chegar antes da sessão ser registrada. Um
 *       não-2xx mantém o dia na outbox — no próximo flush a sessão já estará lá e
 *       qualifica. NÃO devolver 2xx aqui (o app trataria como resolvido e queimaria
 *       a mesada sem nunca creditar).
 *   400 body inválido OU anti-backfill (dia futuro / fora da janela de 30d)
 *   401 sem sessão (o app mantém na outbox e reenvia após re-login)
 *   429 rate-limit
 *
 * Idempotência: UNIQUE(userId, day) em FocusDailyClaim — reivindicar o mesmo dia 2x
 * credita 1x. O lookup vem ANTES do anti-backfill: um dia JÁ creditado sempre resolve
 * em 200 (tira da outbox), mesmo que tenha saído da janela de 30d. P2002 no create =
 * race de dois POSTs simultâneos = replay → relê e devolve 200, NUNCA 409.
 */

import { NextRequest, NextResponse } from "next/server";
import { Prisma } from "@prisma/client";
import { prisma } from "@/lib/db";
import { auth } from "@/lib/auth";
import { logAudit } from "@/lib/audit";
import { rateLimit } from "@/lib/rate-limit";
import { calculateLevel } from "@/lib/levels";
import { getFocusSummary, FOCUS_DAILY_WINDOW_DAYS, type FocusStage } from "@/lib/focus-summary";
import { requireActivePlan } from "@/lib/require-plan";

const DAY_REGEX = /^\d{4}-\d{2}-\d{2}$/;

// Dia qualifica a mesada com >= 15 min de foco. Espelha FOCUS_DAY_MIN_MINUTES de
// focus_economy.dart (Flutter). Calibrável — manter em sincronia com o app, pois a
// UI mostra a previsão com a mesma regra (divergir => toast e crédito diferentes).
const FOCUS_DAY_MIN_MINUTES = 15;

// Multiplicador do estágio do Lu. Derivado do `stage` que getFocusSummary já calcula
// — os thresholds (0/120/600) vivem em focus-summary.ts (single source). Espelha
// FocusLuStage.coinMultiplier do Dart: babyOrb 1.0 / soulForm 1.2 / evolved 1.4.
const STAGE_MULTIPLIER: Record<FocusStage, number> = {
  orb: 1.0,
  soul: 1.2,
  evolved: 1.4,
};

// XP FIXO por dia honrado (Lu Viva F3). Faixa pretendida ~10–20. Propositalmente
// NÃO multiplicado por stage/streak: o XP existe para subir o nível da conta (de
// onde vem a forma da Lu), e acoplá-lo ao stage criaria loop de feedback
// (stage↑ → XP↑ → nível↑ → stage↑). A constância já é premiada pelos coins, que
// escalam com streak × stage. Mantém o XP previsível e desacoplado.
const FOCUS_DAY_XP = 15;

// Recompensa-base por streak (marcos 3/7/14). Espelha dayCoinReward do Dart:
// 1–2 -> 5 · 3–6 -> 8 · 7–13 -> 12 · 14+ -> 15.
function dayCoinReward(streak: number): number {
  if (streak >= 14) return 15;
  if (streak >= 7) return 12;
  if (streak >= 3) return 8;
  return 5;
}

// Dia anterior no CALENDÁRIO via UTC — subtrai 1 dia de calendário, nunca um
// timestamp (timestamp - 86400000 pularia em transições de DST). Entra/sai
// "yyyy-MM-dd"; UTC só evita o pulo de hora, não reinterpreta o fuso do device.
function prevCalendarDay(day: string): string {
  const [y, m, d] = day.split("-").map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d));
  dt.setUTCDate(dt.getUTCDate() - 1);
  return dt.toISOString().slice(0, 10);
}

// Teto de dias de folga honrados por semana (Lu Viva F4). Anti-cheat: mesmo que o
// cliente mande a semana inteira de folga, no máximo 3 dias valem — sobram >= 4
// dias cobrados. Espelha FOCUS_REST_DAYS_MAX_PER_WEEK do app (focus_rest_days.dart).
const FOCUS_REST_DAYS_MAX_PER_WEEK = 3;

// Sanitiza o restWeekdays do cliente (NUNCA confiar no device): mantém só inteiros
// ISO 1..7, deduplica e corta no teto — descartando o excesso pelos MAIORES (mantém
// os menores, seg-primeiro) de forma determinística. Espelha decodeRestDays do app.
function sanitizeRestWeekdays(raw: unknown): Set<number> {
  if (!Array.isArray(raw)) return new Set();
  const days = new Set<number>();
  for (const v of raw) {
    const n = typeof v === "number" ? Math.trunc(v) : NaN;
    if (n >= 1 && n <= 7) days.add(n);
  }
  if (days.size <= FOCUS_REST_DAYS_MAX_PER_WEEK) return days;
  return new Set([...days].sort((a, b) => a - b).slice(0, FOCUS_REST_DAYS_MAX_PER_WEEK));
}

// ISO weekday (1=Seg .. 7=Dom) de um "yyyy-MM-dd" via UTC. Date.UTC só para derivar
// o dia da semana sem pulo de DST — NÃO reinterpreta o fuso do `day` (que é local do
// device e fica como veio). getUTCDay() dá 0=Dom..6=Sáb; normaliza Dom (0) para 7.
function isoWeekday(day: string): number {
  const [y, m, d] = day.split("-").map(Number);
  const wd = new Date(Date.UTC(y, m - 1, d)).getUTCDay();
  return wd === 0 ? 7 : wd;
}

// Streak = dias consecutivos QUALIFICADOS terminando EM `day` (inclui o próprio
// `day`, que já passou no qualifica). Anda 1 dia de calendário pra trás. Dias de
// FOLGA (restWeekdays) não-qualificados NÃO quebram a sequência: são pulados sem
// contar como dia de foco; folga COM foco qualificado conta normalmente; um dia
// COMUM não-qualificado encerra a contagem (como antes). O guard de 366 espelha o
// _kStreakMaxLookbackDays do app — a janela do daily (30d, só dias > 0) já limita na
// prática (além dela daily[cursor] é 0 e dias comuns quebram), mas o guard fecha o
// caso teórico de folga ampla varrendo indefinidamente. Espelha focusStreak do app
// (focus_economy.dart). restWeekdays vazio => idêntico ao comportamento anterior.
function streakEndingAt(
  daily: Record<string, number>,
  day: string,
  restWeekdays: Set<number>,
): number {
  let cursor = day;
  let streak = 0;
  let guard = 0;
  while (guard++ < 366) {
    if ((daily[cursor] ?? 0) >= FOCUS_DAY_MIN_MINUTES) {
      streak++;
    } else if (!restWeekdays.has(isoWeekday(cursor))) {
      break; // buraco em dia comum: encerra a sequência
    }
    // dia de folga não-qualificado: não conta, não quebra — apenas recua
    cursor = prevCalendarDay(cursor);
  }
  return streak;
}

// Intensidade do setup do dia honrado (Lu Viva F5). Espelha BIT A BIT o
// isIntenseFocusSetup do app (lib/features/focus_blocker/domain/focus_intensity.dart):
// setup intenso = >= 2 rotinas habilitadas OU teto diário <= 60 min. Cliente e servidor
// TÊM de concordar (a felicidade é local, mas o registro é autoritativo), senão diverge.
const FOCUS_INTENSE_MIN_ROUTINES = 2;
const FOCUS_INTENSE_MAX_CAP_MINUTES = 60;

// Sanitiza routineCount do cliente (NUNCA confiar no device): inteiro, clamp [0,50]
// — descarta NaN/negativo/exagero (o limite real da Apple p/ DeviceActivity é ~20; 50
// é folga defensiva). Só importa quando >= FOCUS_INTENSE_MIN_ROUTINES.
function sanitizeRoutineCount(raw: unknown): number {
  const n = typeof raw === "number" ? Math.trunc(raw) : 0;
  if (!Number.isFinite(n) || n < 0) return 0;
  return Math.min(n, 50);
}

// Sanitiza capMinutes do cliente (NUNCA confiar no device): inteiro 0 < n <= 1440
// (um dia); fora disso ou ausente => null (sem teto). Só importa quando <= 60.
function sanitizeCapMinutes(raw: unknown): number | null {
  const n = typeof raw === "number" ? Math.trunc(raw) : NaN;
  if (!Number.isFinite(n) || n <= 0 || n > 1440) return null;
  return n;
}

// Recompõe a intensidade já com os sinais SANITIZADOS. Mesma regra do app.
function computeIntense(routineCount: number, capMinutes: number | null): boolean {
  if (routineCount >= FOCUS_INTENSE_MIN_ROUTINES) return true;
  return capMinutes != null && capMinutes <= FOCUS_INTENSE_MAX_CAP_MINUTES;
}

export async function POST(request: NextRequest) {
  try {
    // 1. Auth
    const planCheck = await requireActivePlan();
    if (planCheck.blocked) return planCheck.response;
    const session = planCheck.session;
    const userId = session.user.id;

    // 2. Rate-limit. A outbox pode drenar vários dias num flush; 30/min é folgado
    //    pro volume real (1 mesada/dia + retries).
    const rl = rateLimit(`focus-claim:${userId}`, 30, 60_000);
    if (!rl.success) {
      return NextResponse.json({ error: "Muitas tentativas. Aguarde um instante." }, { status: 429 });
    }

    // 3. Body + formato. 400 só pra body genuinamente quebrado (app bugado).
    let body: {
      day?: unknown;
      requestId?: unknown;
      restWeekdays?: unknown;
      routineCount?: unknown;
      capMinutes?: unknown;
    };
    try {
      body = await request.json();
    } catch {
      return NextResponse.json({ error: "Requisição inválida" }, { status: 400 });
    }
    const { day, requestId } = body;
    if (typeof day !== "string" || !DAY_REGEX.test(day)) {
      return NextResponse.json({ error: "Requisição inválida" }, { status: 400 });
    }
    // Leniente (string não-vazia <=64): o app manda requestId == day. Um 400 aqui
    // prenderia o dia na outbox sem motivo.
    if (typeof requestId !== "string" || requestId.length === 0 || requestId.length > 64) {
      return NextResponse.json({ error: "Requisição inválida" }, { status: 400 });
    }

    // Intensidade do setup (Lu Viva F5), recomposta server-side a partir dos sinais do
    // body, SANITIZADOS (anti-cheat — nunca confia no device). É só registro: NÃO afeta
    // coins, XP, folga, nem o portão de 15 min. Calculada agora para o crédito normal;
    // no replay devolvemos o valor JÁ GRAVADO (abaixo), nunca este recomputado.
    const intense = computeIntense(
      sanitizeRoutineCount(body.routineCount),
      sanitizeCapMinutes(body.capMinutes),
    );

    // 4. Idempotência ANTES do anti-backfill. Um dia JÁ creditado sempre resolve em
    //    200 (tira da outbox), mesmo que já tenha saído da janela de 30d — o crédito
    //    é fato consumado. coinsAwarded = o ganho GRAVADO (não recomputa, não 0).
    const existing = await prisma.focusDailyClaim.findUnique({
      where: { userId_day: { userId, day } },
      select: { coinsAwarded: true, xpAwarded: true, intense: true },
    });
    if (existing) {
      const stats = await prisma.userStats.findUnique({
        where: { userId },
        select: { totalCoins: true, level: true, title: true },
      });
      // Replay: NÃO re-credita coins nem XP. Devolve o GRAVADO + o nível ATUAL do
      // UserStats. leveledUp SEMPRE false — o app não pode re-disparar o modal de
      // level-up para um dia já contabilizado (e o refresh() do app reconcilia o XP).
      return NextResponse.json({
        coinsRemaining: stats?.totalCoins ?? 0,
        coinsAwarded: existing.coinsAwarded,
        xp: existing.xpAwarded,
        leveledUp: false,
        newLevel: stats?.level ?? 1,
        newTitle: stats?.title ?? "Iniciante",
        intense: existing.intense, // replay devolve o GRAVADO (não recomputa)
      });
    }

    // 5. Anti-backfill: rejeita futuro (> hoje + 1 dia de folga p/ fuso) e antigo
    //    demais (fora da janela do daily, que é o que dá pra verificar). A janela
    //    reusa FOCUS_DAILY_WINDOW_DAYS de focus-summary.ts — tem que casar com a
    //    janela do `daily`, senão um dia "válido aqui mas fora do daily" cairia em
    //    409 eterno. Comparação lexicográfica de strings yyyy-MM-dd == cronológica.
    //    Na prática o app só manda "hoje", então isto quase nunca dispara.
    const now = new Date();
    const maxDate = new Date(now);
    maxDate.setUTCDate(maxDate.getUTCDate() + 1);
    const maxDay = maxDate.toISOString().slice(0, 10);
    const minDate = new Date(now);
    minDate.setUTCDate(minDate.getUTCDate() - FOCUS_DAILY_WINDOW_DAYS);
    const minDay = minDate.toISOString().slice(0, 10);
    if (day > maxDay || day < minDay) {
      return NextResponse.json({ error: "Requisição inválida" }, { status: 400 });
    }

    // 6. Recompõe o ganho do servidor (ignora o cliente) a partir de FocusSession.
    const summary = await getFocusSummary(userId);

    // Qualifica no servidor? (>= 15 min naquele dia)
    if ((summary.daily[day] ?? 0) < FOCUS_DAY_MIN_MINUTES) {
      // NÃO credita e NÃO grava o claim. 409 transitório: a sessão daquele dia ainda
      // não chegou (race do mesmo flush). Mantém na outbox; reenvia no próximo flush.
      return NextResponse.json(
        { error: "Dia ainda não qualificou", code: "not_qualified_yet" },
        { status: 409 }
      );
    }

    // Folga (Lu Viva F4): restWeekdays do body, sanitizado (anti-cheat). Entra SÓ no
    // cálculo do streak -> dayCoinReward -> coins. NÃO mexe no portão de 15 min (passo
    // 6, acima) nem no XP (FOCUS_DAY_XP, fixo). Ausente/vazio => streak como antes.
    const restWeekdays = sanitizeRestWeekdays(body.restWeekdays);
    const base = dayCoinReward(streakEndingAt(summary.daily, day, restWeekdays));
    const mult = STAGE_MULTIPLIER[summary.stage];
    const gain = Math.round(base * mult); // round half-up; sempre > 0
    const xpGain = FOCUS_DAY_XP; // XP fixo do dia honrado (sem multiplicador)

    // 7. Credita coins + XP + grava o claim na MESMA transação. create-claim-PRIMEIRO:
    //    se P2002 (race/replay), a tx inteira reverte e NÃO credita nada. O upsert usa
    //    increment ATÔMICO em ambos os saldos — claims de dias diferentes correndo em
    //    paralelo não perdem coins nem XP. O nível é recalculado server-side a partir
    //    do totalXp pós-incremento (mesma curva calculateLevel das outras rotas).
    try {
      const result = await prisma.$transaction(async (tx) => {
        await tx.focusDailyClaim.create({
          // requestId == day por contrato; gravamos `day` literal (anti-cheat:
          // ignoramos o valor do cliente) para o invariante "requestId == day"
          // ser verdadeiro por construção, independente do que o body envie.
          // xpAwarded grava o XP creditado para o replay devolver o MESMO valor.
          // intense grava a intensidade recomposta deste dia (Lu Viva F5) — só registro.
          data: { userId, day, coinsAwarded: gain, xpAwarded: xpGain, intense, requestId: day },
        });
        // create defensivo se UserStats não existir; o nível inicial já vem da curva.
        const createInfo = calculateLevel(xpGain);
        const updated = await tx.userStats.upsert({
          where: { userId },
          create: {
            userId,
            totalCoins: gain,
            totalXp: xpGain,
            globalStreak: 0,
            level: createInfo.level,
            title: createInfo.title,
          },
          // increment = atômico; o update NÃO toca level/title aqui de propósito,
          // então o `level` selecionado abaixo é o nível ANTES desta chamada.
          update: { totalCoins: { increment: gain }, totalXp: { increment: xpGain } },
          select: { totalCoins: true, totalXp: true, level: true },
        });
        // Recalcula com o totalXp já incrementado. `updated.level` = nível gravado
        // ANTES (o update não o tocou), logo info.level > updated.level detecta o
        // cruzamento de faixa com segurança contra corrida. Só regrava se subiu.
        const info = calculateLevel(updated.totalXp);
        const leveledUp = info.level > updated.level;
        if (leveledUp) {
          await tx.userStats.update({
            where: { userId },
            data: { level: info.level, title: info.title },
          });
        }
        return {
          coinsRemaining: updated.totalCoins,
          totalXp: updated.totalXp,
          leveledUp,
          newLevel: info.level,
          newTitle: info.title,
        };
      });

      logAudit({
        userId,
        action: "focus_daily_claim",
        amount: +gain,
        field: "totalCoins",
        before: result.coinsRemaining - gain,
        after: result.coinsRemaining,
        source: "focus",
        detail: `Mesada da Lu: dia ${day} (base ${base} x${mult} = ${gain})`,
      }).catch(() => {});

      logAudit({
        userId,
        action: "focus_daily_xp",
        amount: +xpGain,
        field: "totalXp",
        before: result.totalXp - xpGain,
        after: result.totalXp,
        source: "focus",
        detail: `Mesada da Lu: XP do dia ${day} (+${xpGain})${result.leveledUp ? ` — level up ${result.newLevel} (${result.newTitle})` : ""}`,
      }).catch(() => {});

      return NextResponse.json({
        coinsRemaining: result.coinsRemaining,
        coinsAwarded: gain,
        xp: xpGain,
        leveledUp: result.leveledUp,
        newLevel: result.newLevel,
        newTitle: result.newTitle,
        intense, // intensidade recomposta/gravada neste crédito (Lu Viva F5)
      });
    } catch (error) {
      // Race de dois POSTs simultâneos pro mesmo dia: o unique (userId, day) segurou
      // o segundo — é replay confirmado. Relê o claim original + UserStats e devolve
      // 200 (idempotência), NUNCA 409. NÃO re-credita: coinsAwarded/xp = o GRAVADO no
      // original; leveledUp SEMPRE false (não re-dispara o modal de level-up).
      if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002") {
        const [original, stats] = await Promise.all([
          prisma.focusDailyClaim.findUnique({
            where: { userId_day: { userId, day } },
            select: { coinsAwarded: true, xpAwarded: true, intense: true },
          }),
          prisma.userStats.findUnique({
            where: { userId },
            select: { totalCoins: true, level: true, title: true },
          }),
        ]);
        return NextResponse.json({
          coinsRemaining: stats?.totalCoins ?? 0,
          coinsAwarded: original?.coinsAwarded ?? gain,
          xp: original?.xpAwarded ?? xpGain,
          leveledUp: false,
          newLevel: stats?.level ?? 1,
          newTitle: stats?.title ?? "Iniciante",
          intense: original?.intense ?? intense, // o GRAVADO no original (fallback: recomposto)
        });
      }
      throw error;
    }
  } catch (error) {
    console.error("Error claiming focus daily:", error);
    return NextResponse.json({ error: "Failed to claim focus daily" }, { status: 500 });
  }
}
