/**
 * Mensagens de interação baseadas no horário de check-in/check-out.
 *
 * TODO (futuro): Substituir mensagens estáticas por mensagens geradas via IA
 * que levem em conta a performance do dia (hábitos concluídos, tarefas feitas,
 * streak atual, etc.) para criar mensagens personalizadas e contextuais.
 * Exemplo: integrar com API de LLM no check-out, passando um resumo do dia,
 * e receber uma mensagem motivacional/bem-humorada única.
 */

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

// ─── CHECK-IN MESSAGES ────────────────────────────────────

const CHECKIN_EARLY_MESSAGES = [
  "Madrugador! O sol ainda nem acordou e você já tá no grind.",
  "Eita, acordou antes do galo! Hoje vai render, hein?",
  "Quem chega cedo, bebe a água mais limpa. Bora!",
  "Antecipou o expediente? Esse é o espírito!",
  "Tá tão adiantado que o café ainda tá dormindo.",
  "Ei, calma! Ainda nem amanheceu e você já quer dominar o dia?",
];

const CHECKIN_ON_TIME_MESSAGES = [
  "Dia iniciado! Pontual como um relógio suíço. Vamos arrasar!",
  "Check-in no horário perfeito. Disciplina é tudo!",
  "No horário certinho! Hoje o dia é seu.",
  "Pontualidade é a alma do negócio. Bora produzir!",
  "Horário batido! Missão do dia ativada.",
];

const CHECKIN_LATE_MESSAGES = [
  "Hmm, alguém dormiu um pouquinho a mais hoje, né? Tudo bem, bora recuperar!",
  "Chegou atrasado, mas chegou! Melhor tarde do que nunca.",
  "O despertador te traiu? Acontece. Agora é foco total!",
  "Um pouco atrasado hoje... Mas nada que a dedicação não compense!",
  "Ops, parece que a cama estava boa demais hoje. Vamos lá!",
  "Relaxa, Einstein também não era pontual. Agora foca!",
];

const CHECKIN_VERY_LATE_MESSAGES = [
  "Boa tarde! Ou melhor... bom dia? Tá tudo bem aí?",
  "Resolveu começar o dia no modo speedrun? Vai ter que correr!",
  "Wow, que entrada triunfal no finalzinho! Ainda dá tempo de fazer acontecer.",
  "Meio-dia e eu... acabei de acordar. Tá valendo!",
  "O dia já tá pela metade, mas sua energia tá 100%, certo? CERTO?",
];

// ─── CHECK-OUT MESSAGES ───────────────────────────────────

const CHECKOUT_EARLY_MESSAGES = [
  "Saindo cedo? Produtividade no modo turbo hoje!",
  "Terminou antes do previsto! Eficiência é o seu sobrenome?",
  "Encerrando mais cedo? Descanse bem, você merece!",
  "Dia curto, mas se rendeu, é o que importa!",
  "Já bateu o ponto? Alguma coisa me diz que foi um dia produtivo.",
];

const CHECKOUT_EARLY_INCOMPLETE_MESSAGES = [
  "Hmm, saindo cedo e com tarefas pendentes? Amanhã a gente recupera!",
  "Dia curto e metas abertas... Tudo bem, amanhã é outro dia!",
  "Encerrando antes da hora? Espero que tenha um bom motivo, hein!",
  "Saindo cedo sem terminar tudo? Descanse, mas amanhã é dia de vingança!",
];

const CHECKOUT_ON_TIME_MESSAGES = [
  "Dia encerrado no horário! Consistência é poder.",
  "Check-out pontual. Missão cumprida, soldado!",
  "Finalizando no horário perfeito. Equilíbrio é tudo!",
  "Ponto batido! Agora é hora de descansar.",
  "Expediente encerrado com sucesso!",
];

const CHECKOUT_LATE_MESSAGES = [
  "Ainda trabalhando? Cuidado pra não virar a noite!",
  "Fazendo hora extra? Seu eu de amanhã vai agradecer... ou reclamar.",
  "Tá tarde, hein! Mas a dedicação tá no nível máximo.",
  "Coruja noturna detectada! Vai descansar, vai...",
  "Encerrando tarde... Espero que tenha valido a pena!",
];

const CHECKOUT_VERY_LATE_MESSAGES = [
  "Meia-noite e você ainda tá aí? Seu travesseiro tá com saudade!",
  "Alô? É pra dormir, não pra trabalhar! Amanhã tem mais.",
  "O dia JÁ acabou faz tempo! Vai descansar, workaholic!",
  "Madrugada adentro... Isso é dedicação ou insônia? De qualquer forma, durma!",
];

function pick<T>(arr: T[]): T {
  return arr[Math.floor(Math.random() * arr.length)];
}

export function getCheckInMessage(now: Date, expectedCheckIn: string): string {
  const diff = diffMinutes(now, expectedCheckIn);

  if (diff < -60) return pick(CHECKIN_EARLY_MESSAGES);
  if (diff <= 15) return pick(CHECKIN_ON_TIME_MESSAGES);
  if (diff <= 120) return pick(CHECKIN_LATE_MESSAGES);
  return pick(CHECKIN_VERY_LATE_MESSAGES);
}

export function getCheckOutMessage(
  now: Date,
  expectedCheckOut: string,
  allCompleted: boolean
): string {
  const diff = diffMinutes(now, expectedCheckOut);

  if (diff < -60) {
    return allCompleted
      ? pick(CHECKOUT_EARLY_MESSAGES)
      : pick(CHECKOUT_EARLY_INCOMPLETE_MESSAGES);
  }
  if (diff <= 30) return pick(CHECKOUT_ON_TIME_MESSAGES);
  if (diff <= 120) return pick(CHECKOUT_LATE_MESSAGES);
  return pick(CHECKOUT_VERY_LATE_MESSAGES);
}
