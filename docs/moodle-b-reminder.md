# Moodle B-Reminder — `CourseActivity` → `Reminder` (PR próprio)

Migra a **fonte canônica** dos lembretes de prazo Moodle de "evento de calendário"
(`moodle_event:*`) para **`CourseActivity`** (`moodle_activity:*`), criada no B1. Independente
do B2. **Sem migration** (reusa `Reminder.sourceType/sourceId/sourceUrl/dueDate`).

Status: **implementado + testado** (unit + dry-run sobre dados reais). **Não deployado**.

---

## 1. O que muda

Antes: `core_calendar_get_action_events_by_timesort` → `Reminder` com
`sourceType="moodle_event:{assign|quiz}"`.

Agora, para **cursos importados**:
- `CourseActivity` (assign/quiz com `dueDate`) → `Reminder` com
  `sourceType="moodle_activity:{assignment|quiz}"`,
  `sourceId="{connectionId}:{moodleInstanceId}"` (mesmo `instance` do `moodle_event`),
  `sourceUrl=moodleUrl` (deeplink), `dueDate=activity.dueDate` (**ISO 8601 UTC**).
- Só materializa **prazos futuros** (`dueDate > now`) — igual ao calendário, que só traz
  `timesort >= agora`.
- Respeita `@@unique([userId, sourceType, sourceId])` → **upsert**, nunca duplica.

Cursos **não importados** continuam vindo do calendário (`moodle_event:*`) — o calendário
ainda roda, mas **pula** os eventos cujo `instance` já é coberto por uma `CourseActivity`.

### Cleanup (sem duplicar na "Hoje")
No passo do calendário, eventos de cursos importados (instance ∈ `coveredInstances`) **não
entram em `seenSourceIds`** → o cleanup existente do B1 (soft-delete de `moodle_event` não
vistos) remove o `moodle_event:*` órfão correspondente. Resultado: o mesmo prazo aparece
**uma vez só** (como `moodle_activity:*`). Lembretes manuais e `moodle_event` de cursos não
importados **não são tocados** (soft-delete, nunca hard delete; preserva histórico).

> O `instance` é a chave que casa os dois mundos: `moodle_event:assign` e
> `moodle_activity:assignment` do mesmo assignment compartilham `sourceId="{conn}:{instance}"`.

---

## 2. Onde roda

No **mesmo ponto** do pipeline de sync (`runSyncConnection`, `src/server/moodle/sync-core.ts`):
- novo passo **b2** (após sincronizar `CourseMaterial`/`CourseActivity`): materializa
  `moodle_activity:*` e coleta `coveredInstances`;
- passo **c** (calendário) modificado: pula eventos cobertos.

O resync diário (`cron moodle-sync 0 */6`) cobre o incremental. O **push agrupado**
(`kind:moodle_sync`, 1 por run, só se houve prazo novo) é mantido — `remindersCreated`
agora inclui os `moodle_activity:*` novos.

Arquivos: `sync-core.ts` (`buildActivityReminder`, `eventInstance`, `listActivitiesForReminders`
na interface `SyncDb`, passo b2 + skip no calendário) e `sync.ts` (impl real de
`listActivitiesForReminders`).

---

## 3. Contrato do app (inalterado)

`GET /api/reminders` continua devolvendo um **array nu** de `Reminder`. O Flutter:
- parseia `dueDate` (ISO datetime **ou** date-only) — `moodle_activity:*` manda datetime ISO UTC;
- badge "Moodle" via `sourceType.startsWith("moodle")` → **intacto** (`moodle_activity` também começa com `moodle`).

Nada muda no shape; só a origem/`sourceType` dos prazos de cursos importados.

---

## 4. Backfill

Script idempotente: `scripts/backfill-moodle-activity-reminders.ts`.
- **DRY-RUN por padrão** (não escreve):
  `node --env-file=.env --import tsx scripts/backfill-moodle-activity-reminders.ts`
- Aplicar:
  `... scripts/backfill-moodle-activity-reminders.ts --apply`

Faz o mesmo que o sync (cria `moodle_activity:*` futuros + soft-delete dos `moodle_event:*`
superados), mas **sem** chamar a API do Moodle (lê `CourseActivity` já no banco). Idempotente:
rodar de novo não duplica. **Não foi rodado com `--apply`** (aguardando OK).

> Alternativa: após o deploy, o próprio cron `moodle-sync` faz o backfill incrementalmente.

---

## 5. Validação

- **Testes** (`sync-core.test.ts`, 22 verdes): `buildActivityReminder` (assignment/quiz,
  futuro/passado/sem prazo), `eventInstance`, e e2e: cria `moodle_activity` a partir de
  `CourseActivity`, cleanup remove só o `moodle_event` coberto da disciplina (mantém não
  importado + manual), e re-sync não duplica (upsert).
- **Dry-run sobre dados reais** (PMI3340/3339): as 6 `CourseActivity` reais geram
  `moodle_activity:assignment` corretos (título com curso, `sourceId={conn}:{instance}`,
  `dueDate` ISO); os 8 `moodle_event` ativos (de **outros** cursos não importados) **não**
  seriam tocados.
- ⚠️ **Datas**: hoje (jun/2026) **todos** os prazos de PMI3340 (2025) e PMI3339 (mar-abr/2026)
  já passaram → 0 `moodle_activity` materializados agora (correto: só prazos futuros). O
  mecanismo está provado; o efeito visível aparece quando houver prazo futuro num curso
  importado.

---

## 6. Pendências

- **Deploy** (junto com/independente do B2).
- Rodar o backfill `--apply` (ou deixar o cron migrar) — quando houver prazos futuros.
