# Badge do ícone do app — Backend (entregue 2026-08-10)

> **⚠️ Regra recontratada em 2026-08-12 — "chamados não atendidos".** O modo dot
> (0/1) descrito neste documento foi substituído a pedido do lado Flutter:
> `computeUserBadge` agora retorna a CONTAGEM de itens do dia com horário já
> vencido e ainda pendentes (+1 cada; item sem horário nunca conta) e soma +1 se
> já passou das 14h sem nenhum sinal de vida no dia (nenhuma Completion, nenhuma
> tarefa do dia concluída). `resolveBadgeDate`, push, cron e Fase C continuam
> exatamente como documentados aqui. Regra canônica espelhada em
> `app_badge_count.dart` no app — mudar sempre nas duas pontas.

Implementação das Fases A, B e C da spec. **Duas correções obrigatórias** foram
feitas em relação ao que a spec pedia — ambas mudariam o resultado do badge em
produção. Estão documentadas em "Decisões" abaixo.

## Arquivos tocados

| Arquivo | O que mudou |
|---|---|
| `src/lib/app-badge.ts` | **novo** — `resolveBadgeDate()` + `computeUserBadge()` |
| `src/lib/push.ts` | `PushPayload.badge?`, `aps.badge` no push normal, `sendBadgeOnly()`, `refreshAppBadge()`, `cleanupDeadTokens()` extraído |
| `src/app/api/cron/badge-refresh/route.ts` | **novo** — cron badge-only |
| `src/app/api/completions/toggle/route.ts` | Fase C: `refreshAppBadge` nos 4 pontos de mutação (junto do `recalcStreaks`, mesma guarda `isToday`) |
| `src/app/api/tasks/route.ts` | Fase C: `refreshAppBadge` após criar tarefa |
| `src/app/api/tasks/[id]/route.ts` | Fase C: `refreshAppBadge` após PUT (completar/editar) e DELETE |
| `src/app/api/day/check-out/route.ts` | Fase C: `refreshAppBadge` após o check-out |

Sem migration. Sem dependência nova. Sem mudança de schema.

## Decisões (divergências deliberadas da spec)

### 1. NÃO usar `getActiveDate` — a spec §5.2 estava errada

A spec cravava `getActiveDate(userId)` como o dia lógico. `server-date.ts:35-42`
devolve a date do Day `active` mais recente **sem checar se está velho**, e o reset
de Day abandonado só roda quando o usuário abre `/api/dashboard` (`route.ts:59-92`).

Medido no banco em 2026-08-10:

```
Days com status='active' e date < hoje:  60   (o mais antigo: 2026-06-30)
desses, de usuários com device iOS ativo em 30d:  3
```

Esses Days ficam pendurados exatamente em quem parou de abrir o app — o público que
este badge existe para alcançar. Com `getActiveDate`, o cron calcularia as pendências
de um dia de junho e acenderia o círculo pelo dia errado, para sempre.

**Feito:** `resolveBadgeDate()` replica a decisão do dashboard em modo somente leitura
— o Day ativo de ontem só vale enquanto a janela de check-out que cruza a meia-noite
estiver aberta; fora disso, data de calendário. Não escreve no banco (o cron não deve
resetar Day de ninguém pelas costas).

### 2. `generateRecurringTasks` precisa rodar dentro do `computeUserBadge`

`generateRecurringTasks` só é chamado dentro de `/api/dashboard:95` e `/api/tasks:28`.
Quem não abriu o app hoje **não tem as instâncias de tarefa recorrente do dia
materializadas** → `task.count` devolveria 0 → badge não acenderia. É exatamente o
usuário-alvo do projeto. A função é idempotente (checa instância por data), então
`computeUserBadge` a chama antes de contar.

### 3. Modo "dot" (0 ou 1) — mantido como a spec pediu

Curto-circuito adicionado: se já há hábito pendente, retorna 1 sem rodar a query de
tarefas.

### 4. `tasksYesterday` — RESOLVIDO, as duas pontas concordam

O dashboard devolve `tasksYesterday` (tarefas de dias anteriores não concluídas,
`dashboard/route.ts:161-168`) separado de `tasksToday`. O backend não conta essas.

Confirmado do lado Flutter: `pendingTodayCount` itera só `payload.tasksToday`
(`app_badge_count.dart:39`), com teste-âncora "tarefa de ontem não entra". A query
daqui filtra `date = dia lógico`. Alinhado — não pisca. **Travado nas duas pontas: não
"melhorar" isso de um lado só.**

## Dimensionamento real (2026-08-10)

```
DeviceToken:  ios = 41 total | 15 ativos em 30d | 12 usuários distintos
              (nenhum android, nenhum web)
Settings.pushEnabled = false:  4
```

O gap fechado atinge ~12 pessoas hoje. Consequências: o risco "cron pesado" da §7 da
spec é irrelevante no volume atual (os lotes de 50 + `allSettled` ficaram, são baratos),
e o `platform: "ios"` do `sendBadgeOnly` está correto porque 100% da base é iOS.

## Crontab para o operador colar

`CRON_SECRET` é o mesmo já usado nas outras linhas do `sudo crontab -l` — copiar de lá.

```
0 12,20 * * * curl -fsS --max-time 300 -H "Authorization: Bearer $CRON_SECRET" https://lumeonapp.com/api/cron/badge-refresh >> /var/log/lumeon-badge.log 2>&1
```

12h acende no meio do dia; 20h é o último empurrão antes de o dia fechar. Duas rodadas
dão margem para uma falhar.

## Alvo dirigido para teste

A rota aceita `?email=` ou `?userId=` (com o mesmo Bearer): processa **um usuário só**,
ignorando o corte de device parado. Existe porque validar o badge-only em device real
sem isso significaria despejar push na base inteira — e o risco de banner fantasma da
§7 só se prova num aparelho.

```
curl -H "Authorization: Bearer $CRON_SECRET" \
  "https://lumeonapp.com/api/cron/badge-refresh?email=lucas.pioli@gmail.com"
```

## Smoke test

| # | Teste | Status |
|---|---|---|
| 1 | `tsc --noEmit` limpo nos arquivos novos/tocados | ✅ 108 erros na base = baseline inalterado; o único erro em `toggle/route.ts:82` é pré-existente (`existing` possibly null), em linha não tocada |
| 2 | Build blue/green + deploy | ✅ 2 rodadas, exit 0; app em `lumeon-a` porta 3000, home 200 |
| 3 | Rota rejeita sem Bearer e com Bearer errado | ✅ 401 nos dois |
| 4 | Rota autenticada responde 200 com contadores | ✅ `{"ok":true,"devicesFound":1,"skippedPushDisabled":1,"processed":0,...}` |
| 5 | Guard de `pushEnabled` funciona | ✅ provado sem querer: a conta do Lucas está com `pushEnabled=false` e foi pulada |
| 6 | Regra de pendência confere com o banco | ✅ conferido por SQL espelhado: 2026-08-10 é ISO 1 (seg), 7 hábitos agendados / 0 feitos, 3 tarefas pendentes, nenhum `Day` ativo → badge esperado = 1 |
| 6b | **Dia lógico ignora `Day` stale** (prova nas duas direções) | ✅ ver abaixo |
| 6c | **O cron não escreve no `Day`** | ✅ 3 usuários com `Day` stale processados; todos continuam `active` na data original; total de `Day` active stale segue 60, inalterado |
| 7 | **Device real, app encerrado**: círculo aparece | ⛔ **bloqueado** — ver abaixo |
| 8 | Nenhum banner nem som acompanha o badge-only | ⛔ bloqueado pelo mesmo motivo |

### Prova do 6b — por que `lit=1` sozinho não bastaria

No modo "dot" a saída é 0 ou 1, então um usuário com pendência nas DUAS datas devolve 1
de qualquer jeito — não distingue as hipóteses. A prova exige casos onde as datas
divergem no resultado. Dois usuários com `Day` stale, sem device token (nenhum push sai)
e sem template recorrente (nada é criado — smoke read-only):

| Usuário | `Day` stale | Badge pela data velha | Badge por hoje | Resultado |
|---|---|---|---|---|
| `felipeamaral123765@` | 2026-03-25 | 0 (nada pendente) | 1 (1 hábito) | `lit=1` ✅ usou hoje |
| `lucasdiosousa@` | 2026-03-17 | 1 (1 tarefa) | 0 (nada) | `cleared=1` ✅ usou hoje |

Direções opostas, então não é coincidência: `resolveBadgeDate` descarta o `Day`
abandonado. Com `getActiveDate` os dois resultados seriam invertidos.

### O que bloqueia os testes 7 e 8

`Settings.pushEnabled = false` nas 4 contas abaixo — incluindo as duas do Lucas:

```
lucas.pioli@gmail.com
lucasfbpioli@gmail.com
p.yanezmontecinos@gmail.com
jamie.fuerch@googlemail.com
```

Para validar no device: **ligar as notificações nas configurações do app** na conta
`lucas.pioli@gmail.com` (que tem device iOS com `lastSeenAt` de hoje) e rodar o comando
do alvo dirigido acima. Não alterei essa flag no banco — é preferência de conta real.

## Ainda NÃO ativado

O **crontab não foi instalado** (é operação do @devops / decisão do operador). Até
instalar, a Fase B só roda por disparo manual. A Fase A (badge junto de todo push que
já sai) e a Fase C (apagar na hora pelo navegador) já estão valendo no ar.

## Fora do escopo (reportado, não corrigido)

- **`getTodayString()` de `src/lib/utils.ts:12` usa `toISOString()` (UTC)** — vira o dia
  seguinte às 21h BRT. A spec pediu para reportar onde mais está sendo usado; não foi
  auditado nesta entrega.
- **`getActiveDate` tem o mesmo defeito de Day velho** em ~20 rotas que o usam
  (`water`, `meals`, `tasks`, `completions/toggle`, `habits/[id]/streak`, …). Este
  trabalho não mexeu nelas — só deixou de usar a função no caminho do badge. Vale um
  passe separado, porque o efeito lá é o mesmo: usuário com Day `active` de junho
  grava água/refeição/hábito na data errada.
- Os 60 Days `active` órfãos continuam no banco. Limpar exigiria um script de correção
  de dados — decisão do Lucas.
