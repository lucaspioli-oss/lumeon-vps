# Handoff Flutter — Confiabilidade do registro de hábitos (anti perda de streak)

**Contexto (ago/2026):** usuário nº 1 perdeu o streak duas vezes porque o cliente web
marcava o hábito na tela ANTES de confirmar com o servidor e **nunca revertia nem
avisava** quando o request falhava (rede móvel oscilando, 403, 500). O usuário via
tudo verde, fechava o app, e nada tinha sido salvo. O web já foi corrigido — este
documento lista o que o app Flutter precisa garantir no MESMO fluxo.

## Endpoint

`POST /api/completions/toggle`
Body: `{ "habitId": string, "action": "increment" | "undo", "date"?: "YYYY-MM-DD" }`

Respostas relevantes:

| Status | Body | Significado |
|--------|------|-------------|
| 200 | `{ completed, count, xp, coins, ... }` | Salvo. Só aqui a UI pode ficar marcada. |
| 403 | `{ "error": "CHECK_IN_REQUIRED" }` | Usuário não fez check-in do dia (exceto hábitos categoria `medicine`). Mostrar prompt de check-in. |
| 401 | — | Sessão expirou. Reautenticar. |
| 5xx / timeout / sem rede | — | NÃO salvo. |

## Regras obrigatórias no cliente

1. **Nunca deixar a UI marcada sem 2xx do servidor.** Update otimista é ok, mas
   em QUALQUER falha (status ≠ 2xx, timeout, exceção de rede) é obrigatório:
   - reverter o estado visual do hábito; e
   - mostrar erro visível ("Sem conexão — não foi salvo. Marque de novo.").
   Falha silenciosa é o bug que causou tudo.
2. **Tratar `CHECK_IN_REQUIRED` explicitamente** — reverter + abrir o fluxo de
   check-in. Hoje uma resposta 403 ignorada = usuário acha que registrou.
3. **Enviar `date` sempre** (o dia lógico local que o usuário está vendo). Torna
   o request idempotente por dia e seguro para retry.
4. **Fila offline (recomendado forte):** persistir toggles pendentes localmente e
   reenviar quando a conectividade voltar. Atenção à limitação abaixo.

## Limitação do servidor que o app precisa conhecer

O streak só conta completions **criadas no mesmo dia-calendário (America/Sao_Paulo)**
da data marcada (filtro anti-retroativo em `src/lib/streak.ts`). Consequência:
um retry offline que só consiga enviar **depois da meia-noite BRT** grava a
completion, mas ela **não conta para o streak** daquele dia — o gap fica coberto
apenas se o usuário tiver escudo em estoque (consumo automático, até 3 dias).
Ou seja: a fila offline deve tentar esvaziar o quanto antes (connectivity listener
+ ao abrir o app), não apenas "na próxima abertura".

## Push (contexto, não é tarefa)

Lembretes dependem de `DeviceToken` registrado pelo app (push é o canal primário;
WhatsApp proativo está bloqueado até os templates da Cloud API — fase 2). Garantir
que o registro do token FCM/APNs continue firme após login/reinstalação.

## Referência da correção web (mesma lógica a replicar)

- `src/hooks/use-dashboard.ts` → `handleToggleHabit` (rollback cirúrgico + toast de erro)
- `src/app/month/month-client.tsx` → `handleToggle` (rollback por count absoluto)
- `src/app/api/completions/toggle/route.ts` → contrato do endpoint
