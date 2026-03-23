import { openai } from "@/lib/openai";



function parseTime(timeStr: string): { hours: number; minutes: number } {
  const [h, m] = timeStr.split(":").map(Number);
  return { hours: h, minutes: m };
}

function diffMinutes(now: Date, expectedTime: string): number {
  const { hours, minutes } = parseTime(expectedTime);
  const expectedMinutes = hours * 60 + minutes;
  const nowMinutes = now.getHours() * 60 + now.getMinutes();
  return nowMinutes - expectedMinutes;
}

function formatDiff(diff: number): string {
  const abs = Math.abs(diff);
  if (abs < 60) return `${abs} minutos`;
  const h = Math.floor(abs / 60);
  const m = abs % 60;
  return m > 0 ? `${h}h${m}min` : `${h}h`;
}

function formatHour(now: Date): string {
  return `${String(now.getHours()).padStart(2, "0")}:${String(now.getMinutes()).padStart(2, "0")}`;
}

export interface TimeMessageContext {
  streak?: number;
  level?: number;
  title?: string;
  userName?: string;
  // Check-out specific
  habitsCompleted?: number;
  habitsTotal?: number;
  tasksCompleted?: number;
  tasksTotal?: number;
  bonusXp?: number;
}

export async function getCheckInMessage(
  now: Date,
  expectedCheckIn: string,
  ctx: TimeMessageContext = {}
): Promise<string> {
  const diff = diffMinutes(now, expectedCheckIn);

  let timing: string;
  if (diff < -60) timing = `adiantado (${formatDiff(diff)} antes do horário configurado de ${expectedCheckIn})`;
  else if (diff <= 15) timing = `no horário (configurado: ${expectedCheckIn})`;
  else if (diff <= 120) timing = `atrasado (${formatDiff(diff)} depois do horário configurado de ${expectedCheckIn})`;
  else timing = `muito atrasado (${formatDiff(diff)} depois do horário configurado de ${expectedCheckIn})`;

  const contextLines = [
    `CHECK-IN às ${formatHour(now)} — ${timing}`,
    ctx.streak ? `Streak atual: ${ctx.streak} dias seguidos` : null,
    ctx.level ? `Nível: ${ctx.level} ("${ctx.title || "Iniciante"}")` : null,
  ].filter(Boolean).join("\n");

  try {
    const completion = await openai.chat.completions.create({
      model: "gpt-4.1-nano",
      messages: [
        {
          role: "system",
          content: `Você é o Lumeon, assistente pessoal. Gere UMA frase curta e criativa em pt-BR informal para quando o usuário faz check-in no app.

Regras:
- Máximo 1-2 frases curtas
- Sem emojis
- Tom: amigável, bem-humorado, motivador (como um coach que brinca mas incentiva)
- Se tiver streak alta, mencione/valorize
- Se adiantado: elogie a proatividade
- Se no horário: elogie a disciplina/pontualidade
- Se atrasado: brinque mas motive
- Se muito atrasado: humor mais ousado mas sem ser rude
- NUNCA repita as mesmas frases — seja criativo e único
- Responda SOMENTE com a frase, sem aspas, sem nada mais`,
        },
        { role: "user", content: contextLines },
      ],
      temperature: 0.9,
      max_tokens: 80,
    });

    const msg = completion.choices[0]?.message?.content?.trim();
    if (msg && msg.length > 5) return msg;
  } catch {
    // Fall through to fallback
  }

  return getFallbackCheckInMessage(diff);
}

export async function getCheckOutMessage(
  now: Date,
  expectedCheckOut: string,
  allCompleted: boolean,
  ctx: TimeMessageContext = {}
): Promise<string> {
  const diff = diffMinutes(now, expectedCheckOut);

  let timing: string;
  if (diff < -60) timing = `adiantado (${formatDiff(diff)} antes do horário configurado de ${expectedCheckOut})`;
  else if (diff <= 30) timing = `no horário (configurado: ${expectedCheckOut})`;
  else if (diff <= 120) timing = `tarde (${formatDiff(diff)} depois do horário configurado de ${expectedCheckOut})`;
  else timing = `muito tarde (${formatDiff(diff)} depois do horário configurado de ${expectedCheckOut})`;

  const contextLines = [
    `CHECK-OUT às ${formatHour(now)} — ${timing}`,
    `Hábitos: ${ctx.habitsCompleted ?? 0}/${ctx.habitsTotal ?? 0} completos (${allCompleted ? "TODOS COMPLETOS!" : "incompleto"})`,
    ctx.tasksTotal ? `Tarefas: ${ctx.tasksCompleted ?? 0}/${ctx.tasksTotal} feitas` : null,
    ctx.streak ? `Streak: ${ctx.streak} dias seguidos` : null,
    ctx.level ? `Nível: ${ctx.level} ("${ctx.title || "Iniciante"}")` : null,
    ctx.bonusXp ? `Bônus ganho: +${ctx.bonusXp} XP` : null,
  ].filter(Boolean).join("\n");

  try {
    const completion = await openai.chat.completions.create({
      model: "gpt-4.1-nano",
      messages: [
        {
          role: "system",
          content: `Você é o Lumeon, assistente pessoal. Gere UMA frase curta e criativa em pt-BR informal para quando o usuário faz check-out (encerra o dia) no app.

Regras:
- Máximo 1-2 frases curtas
- Sem emojis
- Tom: amigável, bem-humorado, motivador
- Se completou TODOS os hábitos: celebre bastante, valorize a conquista
- Se não completou todos: motive sem ser chato, incentive pra amanhã
- Se saiu cedo: comente sobre eficiência ou questione com humor
- Se saiu tarde: brinque sobre virar a noite/ir dormir
- Se tem streak alta: mencione/valorize
- NUNCA repita as mesmas frases — seja criativo e único
- Responda SOMENTE com a frase, sem aspas, sem nada mais`,
        },
        { role: "user", content: contextLines },
      ],
      temperature: 0.9,
      max_tokens: 80,
    });

    const msg = completion.choices[0]?.message?.content?.trim();
    if (msg && msg.length > 5) return msg;
  } catch {
    // Fall through to fallback
  }

  return getFallbackCheckOutMessage(diff, allCompleted);
}

// ─── FALLBACK (hardcoded) ─────────────────────────────────

function pick<T>(arr: T[]): T {
  return arr[Math.floor(Math.random() * arr.length)];
}

function getFallbackCheckInMessage(diff: number): string {
  if (diff < -60) return pick(["Madrugador! Bora dominar o dia!", "Acordou cedo, hein? Esse é o espírito!"]);
  if (diff <= 15) return pick(["Dia iniciado! Pontual como um relógio. Vamos arrasar!", "No horário certinho! Bora produzir!"]);
  if (diff <= 120) return pick(["Chegou atrasado, mas chegou! Bora recuperar!", "O despertador te traiu? Agora é foco total!"]);
  return pick(["Boa tarde! Resolveu começar o dia agora? Bora!", "O dia já tá pela metade, mas ainda dá tempo!"]);
}

function getFallbackCheckOutMessage(diff: number, allCompleted: boolean): string {
  if (diff < -60) {
    return allCompleted
      ? pick(["Saiu cedo e completou tudo! Eficiência máxima!", "Terminou antes do previsto! Descanse bem!"])
      : pick(["Saindo cedo com tarefas pendentes? Amanhã a gente recupera!", "Dia curto e metas abertas... Amanhã é outro dia!"]);
  }
  if (diff <= 30) return pick(["Dia encerrado no horário! Consistência é poder.", "Check-out pontual. Missão cumprida!"]);
  if (diff <= 120) return pick(["Tá tarde, hein! Mas a dedicação tá no máximo.", "Fazendo hora extra? Vai descansar!"]);
  return pick(["Meia-noite e você ainda tá aí? Vai dormir!", "O dia já acabou faz tempo! Descanse, workaholic!"]);
}
