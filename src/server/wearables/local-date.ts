/**
 * Conversão instante → dia LOCAL do usuário. O ponto mais fácil de errar da
 * entrega inteira, e o mais difícil de perceber depois.
 *
 * Um sono que termina às 06h de Brasília é 09h UTC do mesmo dia — mas um que
 * termina às 06h de Brasília do dia 1º, começou 23h UTC do dia 30. Guardar o dia em
 * UTC faria a correlação comparar a noite de segunda com a segunda errada: um
 * resultado que parece perfeitamente plausível e está sistematicamente deslocado em
 * um dia.
 *
 * Por isso o dia vem SEMPRE do offset que a própria fonte manda junto do registro
 * (o Whoop entrega `timezone_offset` em cada atividade), nunca do relógio do
 * servidor e nunca de `getTodayString()` (src/lib/utils.ts:12, que devolve UTC).
 */

/** "-03:00" | "+0530" | "Z" → minutos. Offset ilegível ou ausente → null. */
export function parseOffsetMinutes(offset: string | null | undefined): number | null {
  if (!offset) return null;
  if (offset === "Z") return 0;

  const match = /^([+-])(\d{2}):?(\d{2})$/.exec(offset.trim());
  if (!match) return null;

  const [, sign, hours, minutes] = match;
  const total = Number(hours) * 60 + Number(minutes);
  return sign === "-" ? -total : total;
}

/**
 * Dia local ("YYYY-MM-DD") do instante, no offset informado.
 *
 * Sem offset utilizável, cai no fuso do servidor (America/Sao_Paulo) — é a melhor
 * aproximação disponível e continua sendo horário local de quase toda a base, mas
 * é aproximação: por isso o offset do payload tem precedência sempre que existe.
 */
export function toLocalDate(instant: Date | string, offset: string | null | undefined): string {
  const time = typeof instant === "string" ? Date.parse(instant) : instant.getTime();
  if (!Number.isFinite(time)) throw new Error(`[wearables] instante inválido: ${String(instant)}`);

  const offsetMinutes = parseOffsetMinutes(offset);
  if (offsetMinutes == null) {
    return new Intl.DateTimeFormat("en-CA", {
      timeZone: "America/Sao_Paulo",
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
    }).format(new Date(time));
  }

  return new Date(time + offsetMinutes * 60000).toISOString().slice(0, 10);
}
