# Moodle Integration — Spec SSOT (Fase 0)

> Status: **spec, não implementado.** Este documento é a fonte única de verdade da integração Moodle multi-tenant no backend Lumeon (Next.js BFF, NextAuth v5, Prisma/PostgreSQL). Decisões já fechadas com o user estão na última seção e não devem ser reabertas. Nenhuma migration, route handler ou dependência foi criada nesta fase.

---

## Visão geral

Lumeon vai conectar-se a instâncias Moodle dos usuários para puxar a vida acadêmica deles para dentro do módulo de Estudos: **disciplinas matriculadas, conteúdo (tópicos/semanas), prazos (calendário) e notas**. O objetivo é que um estudante universitário não precise re-digitar matérias e prazos — ele importa do Moodle da faculdade.

**O que faz:**
- Conecta N contas Moodle por usuário (faculdade + curso de extensão noutra universidade), via SSO oficial do app mobile do Moodle (sem guardar senha).
- Lê 4 escopos por conta via Moodle Web Services REST.
- Importa, **sob escolha explícita do user** (opt-in), uma disciplina Moodle como `StudySubject` dentro de um `StudyPlan` existente.
- Mantém disciplinas importadas atualizadas (tópicos e prazos) via sync periódico + on-demand.

**O que NÃO faz:** ver seção [Out of scope](#out-of-scope-desta-integração).

**4 escopos sincronizados** (via `/webservice/rest/server.php?wstoken=...&wsfunction=...&moodlewsrestformat=json`):

| Dado | wsfunction Moodle | Uso no Lumeon |
|------|-------------------|---------------|
| Disciplinas matriculadas | `core_enrol_get_users_courses` | Lista de cursos disponíveis para importar → `MoodleCourse` |
| Conteúdo (seções/módulos) | `core_course_get_contents` | Seções viram `StudyTopic` na importação |
| Prazos próximos | `core_calendar_get_action_events_by_timesort` | Geram lembrete de prazo (ver seção [Prazos](#prazos-moodle--lembrete-de-estudo)) |
| Notas | `gradereport_user_get_grade_items` | Exibição/insight (sem model dedicado na v1 — ver surpresas) |

Identidade da conta e validação do token: `core_webservice_get_site_info` (retorna `userid`, `username`, `sitename`, versão).

---

## Fluxo de auth (Moodle Mobile SSO Launch) — detalhado

Reaproveita o protocolo oficial que o app Moodle Mobile usa. Zero senha guardada pelo Lumeon. O token é emitido pelo próprio Moodle e tem o mesmo escopo do `moodle_mobile_app` web service.

### Passos

1. **App gera passport.** Número aleatório `passport ∈ [0, 1000)` (float) — ou string aleatória; segue a convenção do app Moodle de um número. App guarda esse passport localmente (memória/secure storage), associado à tentativa de launch.
2. **App abre URL de launch no browser externo** do celular (não webview embutido — requisito de segurança do fluxo):
   ```
   https://{site}/admin/tool/mobile/launch.php?service=moodle_mobile_app&passport={passport}&urlscheme=lumeon
   ```
   O `{site}` é o `siteUrl` validado previamente em `/api/moodle/discover`.
3. **User loga no Moodle dele** (incluindo SSO institucional/Shibboleth/Google da faculdade — o Lumeon nunca vê essas credenciais).
4. **Moodle redireciona** para o custom scheme do app com o token assinado:
   ```
   lumeon://token={base64}
   ```
   onde, conforme o código-fonte oficial (`public/admin/tool/mobile/launch.php`, branch main):
   ```php
   $siteid   = md5($CFG->wwwroot . $passport);          // MD5, sem separador no input
   $apptoken = $siteid . ':::' . $token->token;
   $apptoken .= ':::' . $privatetoken;                  // privatetoken pode vir vazio
   $apptoken = base64_encode($apptoken);
   ```
   - O **primeiro campo do base64 É o `siteid`** — uma única hash MD5. **Não existe** hash de assinatura separado.
   - `siteid = MD5(wwwroot + passport)`, onde `wwwroot` é o canônico configurado no Moodle (com/sem trailing slash, `www.`, subdir, porta).
   - Estrutura do base64 decodificado, split em `":::"`: `[receivedSiteid, token, privateToken?]`.
5. **App captura o redirect, decodifica o base64 e valida o `siteid`** recomputando o MD5 com o passport que ele gerou. Se não bate → descarta (proteção contra resposta forjada/injetada). O `privatetoken` só vem se o site habilita auto-login; pode ser ignorado na v1.
6. **App envia o token bruto para o backend**: `POST /api/moodle/connections { siteUrl, encodedToken, passport }`. O backend **re-valida server-side** (defesa em profundidade) via `validateLaunchHash`.
7. **Backend cifra e persiste** o token (`MoodleConnection`), nunca devolvendo-o na response.

> **Validação server-side (`validateLaunchHash`) — por que `getSiteInfo` vem ANTES da validação:**
> O `wwwroot` que o Moodle usou no MD5 é o canônico dele, não necessariamente o que o usuário digitou. Palpitar a normalização (trailing slash, `www.`, porta, subdir) e errar = **nenhuma conexão funciona**. Por isso o fluxo é:
> 1. `base64decode(encodedToken).split(":::")` → `[receivedSiteid, token, privateToken?]`
> 2. `getSiteInfo(siteUrlDigitado, token)` usando o token recém-recebido como `wstoken` — confirma o token E devolve `siteinfo.siteurl` (o `wwwroot` canônico). Custo: 1 chamada extra.
> 3. `expectedSiteid = MD5(siteinfo.siteurl + passport)`
> 4. `crypto.timingSafeEqual(hex(receivedSiteid), hex(expectedSiteid))` — comparação constant-time, obrigatória contra timing attack.
> 5. Retorna `{ token, privateToken, siteInfo }` (de onde a rota tira `siteUrl` canônico, `moodleUserId`, `moodleUsername`, `siteName`).

### Ciclo de vida do token

- **Não expira por padrão.** Tokens de web service Moodle não têm TTL a menos que o admin do site configure expiração. Não há refresh token nem fluxo de renovação no protocolo de launch.
- **Pode ser revogado** pelo user no painel Moodle dele (Preferências → Segurança → Chaves de segurança) ou pelo admin do site.
- **Detecção de invalidação:** qualquer chamada REST devolve `{ "exception": "...", "errorcode": "invalidtoken" }` (HTTP 200 com payload de erro — Moodle não usa 401 para isso). O sync deve tratar `errorcode: "invalidtoken"` / `accessexception` como sinal de revogação → marca `lastSyncStatus = "invalid_token"` na connection e para de tentar até o user reconectar.
- **Re-conexão:** refazer o fluxo de launch gera um token novo; o backend faz upsert na mesma `MoodleConnection` (unique `[userId, siteUrl]`).

> **Importante (corrige a premissa do prompt):** Moodle sinaliza token inválido via *payload de erro com HTTP 200*, **não** via HTTP 401. A camada de cliente REST precisa inspecionar o corpo da resposta, não o status code.

---

## Modelos Prisma (proposta exata, campo a campo)

Convenções confirmadas do schema atual (`prisma/schema.prisma`): IDs `String @id @default(cuid())`; texto longo `@db.Text`; relações owned com `onDelete: Cascade`; refs opcionais com `onDelete: SetNull`; `@@index` em FKs; `@@unique` para chaves naturais; `createdAt`/`updatedAt` com `@default(now())`/`@updatedAt`.

### MoodleConnection

```prisma
model MoodleConnection {
  id     String @id @default(cuid())
  userId String
  user   User   @relation(fields: [userId], references: [id], onDelete: Cascade)

  siteUrl         String   // normalizado: https, sem trailing slash
  siteName        String?  // do site_info
  moodleUserId    Int      // userid do site_info
  moodleUsername  String?

  encryptedToken        String  @db.Text // AES-256-GCM, ver Segurança
  encryptedPrivateToken String? @db.Text // opcional, normalmente null na v1

  lastSyncAt     DateTime?
  lastSyncStatus String    @default("never") // "never" | "ok" | "error" | "invalid_token" | "running"
  lastSyncError  String?   @db.Text

  courses MoodleCourse[]

  createdAt DateTime @default(now())
  updatedAt DateTime @updatedAt

  @@unique([userId, siteUrl])
  @@index([userId])
  @@index([lastSyncStatus])
}
```

### MoodleCourse

```prisma
model MoodleCourse {
  id           String           @id @default(cuid())
  connectionId String
  connection   MoodleConnection @relation(fields: [connectionId], references: [id], onDelete: Cascade)

  moodleCourseId Int
  shortName      String
  fullName       String
  category       String?

  // Link opt-in para Estudos. SetNull: apagar a matéria não apaga o vínculo Moodle bruto.
  studySubjectId String?       @unique
  studySubject   StudySubject? @relation(fields: [studySubjectId], references: [id], onDelete: SetNull)

  lastSyncedAt DateTime?

  createdAt DateTime @default(now())
  updatedAt DateTime @updatedAt

  @@unique([connectionId, moodleCourseId])
  @@index([connectionId])
  @@index([studySubjectId])
}
```

### Decisão: assignments inline vs. model dedicado

**Decisão: NÃO criar `MoodleAssignment`.** Justificativa: o volume de prazos por curso é baixo (dezenas, não milhares), eles são voláteis (somem do calendário ao passar a data) e o único uso é "criar um lembrete de prazo se ainda não existe". Persistir um model relacional para isso adiciona um eixo de idempotência sem ganho. A idempotência de "não duplicar lembrete" é resolvida por chave natural no lembrete em si (ver [Prazos](#prazos-moodle--lembrete-de-estudo)).

Os prazos vivos são lidos a cada sync direto do Moodle; não precisamos de cópia local. Se a v2 quiser histórico de prazos cumpridos, aí sim entra um model — fica fora do escopo.

### MoodleSyncLog (debug, sem PII)

```prisma
model MoodleSyncLog {
  id           String @id @default(cuid())
  connectionId String
  connection   MoodleConnection @relation(fields: [connectionId], references: [id], onDelete: Cascade)

  trigger      String   // "cron" | "manual"
  status       String   // "ok" | "error" | "invalid_token"
  coursesSeen  Int      @default(0)
  reviewsCreated Int    @default(0)
  errorMessage String?  @db.Text
  durationMs   Int      @default(0)

  createdAt DateTime @default(now())

  @@index([connectionId])
  @@index([createdAt])
}
```

> Requer adicionar `logs MoodleSyncLog[]` em `MoodleConnection`. Sem token, sem nome de usuário, sem conteúdo de curso nos logs — só contadores e mensagem de erro técnica.

### Alterações em models existentes

| Model | Adição | Motivo |
|-------|--------|--------|
| `User` | `moodleConnections MoodleConnection[]` | back-relation |
| `StudySubject` | `moodleCourse MoodleCourse?` | back-relation do link opt-in |
| `StudyTopic` | `moodleModuleId String?` + `@@index([moodleModuleId])` | idempotência do sync de tópicos: re-sync de um curso atualiza/insere tópicos por `moodleModuleId` sem duplicar. Tópicos criados manualmente ficam com `null`. |

---

## Endpoints REST

Padrão do projeto confirmado (ex. `src/app/api/estudos/sessions/route.ts`, `reviews/[id]/route.ts`):
- `const session = await auth()` de `@/lib/auth`; `if (!session?.user?.id) return 401 { error: "Unauthorized" }`.
- `prisma` de `@/lib/db`.
- Validação manual no handler (zod disponível e usado em ~14 rotas; usar zod aqui para os bodies).
- Sucesso: objeto de domínio ou `{ ok: true, ... }`. Erro: `{ error: "mensagem pt-BR" }` + status.
- Token Moodle **nunca** aparece em nenhuma response.

### `POST /api/moodle/discover`
Valida que `siteUrl` é uma instância Moodle real com mobile services ativos. **Antes de qualquer fetch, passa pela validação anti-SSRF** (ver Segurança).

- Body: `{ siteUrl: string }`
- Ação: normaliza URL → fetch `GET {site}/lib/ajax/service.php` ou `GET {site}/webservice/rest/server.php` (probe leve) e confirma que `{site}/admin/tool/mobile/launch.php` não devolve 404; opcionalmente lê `{site}/lib/ajax/getsiteinfo` público se disponível. Critério mínimo: launch endpoint existe e o host passou anti-SSRF.
- Response 200: `{ ok: true, siteName?: string, launchUrlTemplate: string }` onde `launchUrlTemplate = "{site}/admin/tool/mobile/launch.php?service=moodle_mobile_app&passport={passport}&urlscheme=lumeon"`.
- Erros: `400` (URL inválida / não-https / host bloqueado), `404` (`{ error: "Não parece ser um Moodle com app habilitado" }`), `429` (rate limit).

### `POST /api/moodle/connections`
Conclui o SSO launch: valida hash, valida token, cria a connection cifrada.

- Body: `{ siteUrl: string, encodedToken: string, passport: number | string }`
- Ação: (1) anti-SSRF no `siteUrl`; (2) `validateLaunchHash(encodedToken, passport, siteUrl)` — decodifica `[receivedSiteid, token, privatetoken?]`, chama `core_webservice_get_site_info` com o token, recomputa `expectedSiteid = MD5(siteinfo.siteurl + passport)` e compara em constant-time; rejeita se não bate (`400 { error: "Validação de segurança falhou" }`); (3) cifra `token`; (4) upsert `MoodleConnection` por `[userId, siteUrl canônico de siteinfo.siteurl]`, gravando `moodleUserId`/`moodleUsername`/`siteName` do `site_info`; (5) dispara um sync inicial de cursos (`core_enrol_get_users_courses`).
- Response 200: `{ connection: { id, siteUrl, siteName, moodleUsername, lastSyncStatus, createdAt }, courses: MoodleCourseDTO[] }` — **sem token**.
- Erros: `400` (hash inválido / token rejeitado pelo Moodle), `429`.

### `GET /api/moodle/connections`
Lista connections do user atual.
- Response 200: `{ connections: Array<{ id, siteUrl, siteName, moodleUsername, lastSyncAt, lastSyncStatus, courseCount, importedCount }> }` — sem token.

### `DELETE /api/moodle/connections/[id]`
Remove connection (valida ownership: `where: { id, userId }`).
- Cascade apaga `MoodleCourse` e `MoodleSyncLog`. **Não apaga** `StudySubject` já importado (o `studySubjectId` apenas perde a ponte via `SetNull`) — a matéria do user permanece, só deixa de sincronizar.
- Response 200: `{ ok: true }`. `404` se não pertence ao user.

### `POST /api/moodle/connections/[id]/sync`
Sync on-demand de uma connection (valida ownership).
- Ação: roda o pipeline de sync (mesma função usada pelo cron). Rate-limitada (ex. 1/min por connection).
- Response 200: `{ ok: true, coursesSeen, reviewsCreated, lastSyncStatus }`. `409 { error: "Sync já em andamento" }` se `lastSyncStatus === "running"`.

### `GET /api/moodle/connections/[id]/courses`
Lista cursos da connection, marcando importados.
- Response 200: `{ courses: Array<{ moodleCourseId, shortName, fullName, category, imported: boolean, studySubjectId: string | null }> }`.

### `POST /api/moodle/connections/[id]/courses/[moodleCourseId]/import`
Importa um curso Moodle como `StudySubject` num plano do user (opt-in).
- Body: `{ planId: string }`
- Ação: valida ownership de connection e plano (`StudyPlan where { id: planId, userId }`); busca o curso (`MoodleCourse where { connectionId, moodleCourseId }`); chama `core_course_get_contents`; cria `StudySubject` (nested) espelhando o padrão de `plan/generate` (`subjects.create` com `position`, `color` de paleta, `topics.create` com `position` e `moodleModuleId`); seta `MoodleCourse.studySubjectId`.
  - Seções/módulos Moodle → `StudyTopic` (ver [Mapeamento](#mapeamento-moodle--estudos)).
  - Idempotente: se `MoodleCourse.studySubjectId` já existe, retorna `409 { error: "Disciplina já importada" }`.
- Response 200: `{ subject: StudySubjectDTO }` (formato de `serializeSubject` em `src/server/estudos/serialize.ts`).

---

## Segurança

### Anti-SSRF (`/discover` e `/connections`)
Toda URL fornecida pelo user é atacante-controlada. Antes de qualquer fetch:
1. **Protocolo:** apenas `https:`. Rejeita `http:`, `file:`, etc.
2. **Resolução de DNS + bloqueio de IPs privados/reservados:** resolver o host e rejeitar se resolver para qualquer faixa privada/reservada — `10.0.0.0/8`, `172.16.0.0/12`, `192.168.0.0/16`, `127.0.0.0/8`, `169.254.0.0/16` (link-local/metadata cloud), `::1`, `fc00::/7`, `fe80::/10`, `0.0.0.0`. Revalidar no momento do fetch (proteção contra DNS rebinding) ou usar agente HTTP que fixa o IP resolvido.
3. **Sem redirects para destino não-validado:** desabilitar follow de redirect cross-host ou re-validar cada hop.
4. **Allowlist opcional de TLD:** preferir `.edu`, `.edu.br`, `.ac.*` e domínios institucionais; tratar como *soft signal* (aviso), não bloqueio rígido — instituições usam domínios variados (`.org`, `.com.br`). Decisão: **não** bloquear por TLD na v1, só logar.
5. **Timeout curto** (ex. 5s) e limite de tamanho de resposta no probe.

### Encryption at rest
> **Surpresa confirmada: o projeto NÃO tem helper de encryption.** Grep por `createCipheriv`/`encrypt`/`aes` em `src/lib` não retorna nenhuma implementação real. A Fase seguinte precisa **criar** `src/lib/crypto/moodle-token.ts`.

- **Scheme:** AES-256-GCM, nonce (IV) de 12 bytes aleatório por registro, tag de autenticação de 16 bytes. Usar o módulo `crypto` nativo do Node (sem dep nova).
- **Formato armazenado:** string `base64(iv).base64(authTag).base64(ciphertext)` (ou um JSON compacto equivalente) em `encryptedToken @db.Text`.
- **Chave:** `MOODLE_TOKEN_ENC_KEY` na env — 32 bytes em base64 ou hex. O helper valida o tamanho no boot e falha cedo se ausente/curta.
- **Naming de env:** segue a convenção SCREAMING_SNAKE já usada (`STRIPE_WEBHOOK_SECRET`, `CRON_SECRET`, `FIREBASE_SERVICE_ACCOUNT_JSON`).
- Decifrar só na borda que faz a chamada REST ao Moodle; nunca manter token decifrado em log, response ou cache.

### Higiene geral
- `siteUrl` obrigatoriamente https e normalizado (lowercase host, sem trailing slash, sem query) antes de salvar — também garante a unicidade `[userId, siteUrl]`.
- Token e `encodedToken` removidos de qualquer log (sanitizar; nunca `console.log(body)`). `MoodleSyncLog` guarda só contadores e mensagem técnica.
- Ownership checada em todo endpoint com `where: { ..., userId }` (padrão já usado em estudos).

### Rate limiting
Reusar `rateLimit(key, limit, windowMs)` + `getClientIp(request)` de `@/lib/rate-limit` (in-memory, sliding window — adequado para VPS single-instance, confirmado no header do arquivo).

| Endpoint | Chave | Limite sugerido |
|----------|-------|-----------------|
| `/discover` | `moodle-discover:{ip}` | 10 / 5min |
| `/connections` (POST) | `moodle-connect:{userId}` | 5 / 5min |
| `/connections/[id]/sync` | `moodle-sync:{connectionId}` | 1 / 1min |

---

## Sync worker

> **Surpresa confirmada — corrige a premissa do prompt.** O projeto **não usa** node-cron, BullMQ, Trigger.dev nem Vercel Cron. O padrão real é: **crontab do sistema na VPS** dispara `curl -X POST -H "Authorization: Bearer $CRON_SECRET" https://lumeonapp.com/api/cron/<nome>`. Confirmado em `crontab -l` (ex. `sync-meta-ads` roda `0 7 * * *`) e em `src/app/api/cron/reconcile-balances/route.ts` (handler valida `authorization === "Bearer " + process.env.CRON_SECRET`, exporta `GET` e `POST` para o mesmo `handle`).

### Mecanismo
- **Novo endpoint:** `src/app/api/cron/moodle-sync/route.ts`, mesmo padrão dos crons existentes (valida `Bearer CRON_SECRET`, exporta `GET`/`POST`).
- **Lógica em service layer:** `src/server/moodle/sync.ts` exporta `syncAllConnections()` (usado pelo cron) e `syncConnection(connectionId)` (usado pelo endpoint on-demand). Espelha o estilo de `src/server/estudos/` (funções puras de I/O, persistência via `@/lib/db`).
- **Agendamento:** linha nova no crontab do sistema da VPS (operação de @devops, fora desta fase). Sugestão: a cada 6h — `0 */6 * * *`.

### Frequência e rate limits do Moodle
- **6h é o default razoável.** Prazos acadêmicos mudam em escala de dias; 6h dá folga sem martelar os servidores das instituições.
- Cada run percorre connections com `lastSyncStatus != "invalid_token"`. Para cada uma: até 4 chamadas REST (1 por escopo) + 1 `core_course_get_contents` por curso *importado* (não por todos). Isso mantém o volume baixo.
- **Throttle entre instituições:** pequeno delay entre connections de sites diferentes para não concentrar carga; agrupar por `siteUrl`.

### Idempotência
- `MoodleCourse`: upsert por `@@unique([connectionId, moodleCourseId])`.
- `StudyTopic` em re-sync de curso importado: upsert por `moodleModuleId` (não duplica; atualiza nome se mudou; insere novos módulos no fim por `position`).
- `StudyReview` de prazo: ver chave de deduplicação em [Prazos](#prazos-moodle--lembrete-de-estudo).

### Retry e invalidação
- Erro de rede/5xx do Moodle: marca `lastSyncStatus = "error"`, registra em `MoodleSyncLog`, **backoff** — próxima tentativa só no próximo ciclo de cron (sem retry agressivo no mesmo run). Considerar pular connections com erro recente.
- Payload `errorcode: "invalidtoken"`/`accessexception` (HTTP 200, ver Auth): marca `lastSyncStatus = "invalid_token"` e **para de sincronizar** essa connection até o user reconectar. O front mostra "reconectar" para connections nesse estado.

### Push
- Quando o sync cria um `StudyReview`/lembrete novo de prazo, enfileira push via `sendPushToUser(userId, { title, body, data })` de `@/lib/push` (infra confirmada: firebase-admin, `DeviceToken`, no-op se `FIREBASE_SERVICE_ACCOUNT_JSON` ausente). `data` carrega `{ type: "moodle_deadline", subjectId, ... }` (todos strings, conforme a interface `PushPayload`).
- Agrupar: um push por connection-run resumindo N prazos novos, em vez de 1 push por prazo.

---

## Mapeamento Moodle → Estudos

| Origem Moodle | Destino Lumeon | Cardinalidade | Regra |
|---------------|----------------|---------------|-------|
| Curso (`core_enrol_get_users_courses`) | `StudySubject` | 1:1, **opt-in** | Só na importação explícita. `MoodleCourse.studySubjectId` é a ponte. |
| Seção/módulo (`core_course_get_contents`) | `StudyTopic` | 1:N | Cada seção do curso → um tópico; `name` = nome da seção, `position` = ordem, `moodleModuleId` = id da seção/módulo para idempotência. Seções vazias ("General"/intro sem conteúdo) podem ser puladas. |
| Categoria do curso | `StudySubject.color` | — | Heurística **opcional**: hash da categoria → cor da paleta (`SUBJECT_COLORS`). Decisão v1: usar a mesma rotação por posição de `plan/generate`; categoria→cor fica como melhoria futura. |
| Prazo de atividade (calendário) | lembrete de prazo | 1:N | Ver abaixo. |

### Prazos Moodle → lembrete de estudo

> **Surpresa estrutural importante — exige decisão de design.** O model `StudyReview` atual é **puramente revisão espaçada**: campos `topicId` (obrigatório), `intervalDays`, `stage`, `scheduledFor`, `status`. Ele **não tem** título, descrição, nem campo de origem. A função `scheduleReviewsForTopic` (`src/server/estudos/reviews.ts`) usa `REVIEW_INTERVALS = [1, 7, 30, 90]` e a noção de "stage" da curva de esquecimento. Um *prazo de entrega* ("Trabalho de Cálculo, entrega 12/06") **não é** uma revisão espaçada — não tem estágio, não tem intervalo, e precisa de um título.

Forçar prazos dentro de `StudyReview` poluiria a semântica (que `intervalDays`/`stage` teria um deadline?) e quebraria a lógica de `completeReview` (que agenda o próximo estágio). **DECISÃO FECHADA: Opção A — prazos Moodle viram `Reminder`, não `StudyReview`.** (User confirmou após conferir os dois models no schema local; `StudyReview.topicId` é obrigatório com cascade, inviável reutilizar.)

**Extensão do `Reminder` (Fase 1, aditiva, zero impacto em reminders existentes):**

| Campo | Tipo | Uso |
|-------|------|-----|
| `sourceType` | `String?` | `"moodle_assignment"` \| `"moodle_event"` (null em reminders manuais) |
| `sourceId` | `String?` | `"{connectionId}:{moodleAssignmentId}"` |
| `sourceUrl` | `String?` | deeplink pro item original no Moodle |
| `@@unique([userId, sourceType, sourceId])` | — | idempotência do sync via upsert natural (NULLs são distintos no Postgres → não colide com reminders manuais existentes) |

**Convenções do `Reminder` para prazos Moodle (campos legados, NÃO alterar tipo):**
- `title` (obrigatório) = `"Entrega: {assignment.name} ({course.shortName})"` — montado pelo mapper na Fase 2.
- `dueDate` é `String?` (tipo legado) — gravar **ISO 8601 string** (ex. `"2026-06-15T23:59:00.000Z"`). Não converter para `DateTime` nem criar campo paralelo.
- `note` pode carregar contexto extra do prazo.

**X (antecedência) = 3 dias** antes do prazo, para o push/lembrete (sugestão do user; configurável numa v2). O `Reminder` em si guarda o `dueDate` real do prazo.

**Deduplicação (idempotência):** upsert por `@@unique([userId, sourceType, sourceId])`. `sourceId` = `"{connectionId}:{moodleAssignmentId}"`. Re-sync atualiza o mesmo reminder em vez de duplicar — mesmo princípio "não duplica" já usado em `scheduleReviewsForTopic`.

### Notas (`gradereport_user_get_grade_items`)
v1 **não persiste** notas em model dedicado. São lidas no sync e podem alimentar um insight/exibição efêmera (ex. média atual da disciplina importada na tela de Estudos). Persistência de notas (histórico, gráficos) fica para v2 e exigiria um model `MoodleGrade` — fora do escopo atual.

---

## Out of scope desta integração

- Submeter trabalho/atividade via Lumeon.
- Postar em fórum Moodle ou ler discussões.
- Mensagens privadas Moodle.
- Histórico/gráfico de notas (só leitura efêmera na v1).
- Outros LMS (Canvas, Blackboard, Google Classroom) — integrações separadas.
- Refresh automático de token (protocolo Moodle não suporta; re-conexão manual).

---

## Limitações conscientes do MVP

Decisões deliberadas de não-fazer agora, com o trade-off registrado:

| Limitação | Razão / risco aceito | Como fechar depois |
|-----------|----------------------|--------------------|
| **Sem rotação automática de `MOODLE_TOKEN_ENC_KEY`** | Rotação exige re-cifrar todos os tokens. Raro o suficiente para ser manual. | Re-encrypt all + bump do prefixo de versão (`v1` → `v2`); `decryptToken` mantém capacidade de ler versões antigas. |
| **Sem mitigação a DNS rebinding** (TTL=0 com IP diferente entre o lookup do ssrf-guard e o do fetch) | O atacante precisaria controlar o DNS de uma URL que o **próprio usuário** digitou. Risco baixo no contexto. | Pinning: resolver o IP no guard e conectar a esse IP fixo (não ao hostname). |
| **`wstoken` viaja na query string do GET** | As wsfunctions são todas de leitura; o token só aparece no log do servidor Moodle da própria instituição, nunca nos nossos logs (redigido). | Migrar para POST com token no corpo se uma instituição reclamar de token em access log. |

---

## Decisões com user (registradas)

| # | Decisão |
|---|---------|
| 1 | **Backend primeiro.** App Flutter consome depois. |
| 2 | **Multi-tenant desde o dia 1.** Qualquer Moodle 3.5+ com mobile services; N connections por user. |
| 3 | **Auth = SSO Mobile Launch** oficial. Zero senha guardada. Não usar credentials grant. |
| 4 | **Mapeamento opt-in.** Curso só vira `StudySubject` quando o user clica importar. Sync só atualiza disciplinas já importadas. |
| 5 | **Token cifrado at rest** (AES-256-GCM, chave em `MOODLE_TOKEN_ENC_KEY`), nunca exposto em response/log. |
| 6 | **Sync periódico ~6h** + on-demand via endpoint POST. |

---

## Surpresas encontradas na leitura que mudam o plano

1. **Não existe scheduler de aplicação.** Cron real = crontab do sistema da VPS → `curl` com `Authorization: Bearer $CRON_SECRET` para rota `/api/cron/*`. O sync Moodle deve ser uma rota `/api/cron/moodle-sync` nesse padrão (não node-cron/BullMQ/Trigger.dev/Vercel). Confirmado em `crontab -l` e `src/app/api/cron/reconcile-balances/route.ts`.
2. **Não existe helper de encryption no projeto.** Precisa ser criado (`src/lib/crypto/moodle-token.ts`) com `crypto` nativo do Node. Nada a reusar.
3. **Moodle sinaliza token inválido com HTTP 200 + payload de erro** (`errorcode: "invalidtoken"`), não 401. O cliente REST tem que inspecionar o corpo, não o status.
4. **`StudyReview` é estritamente revisão espaçada** (`intervalDays`/`stage`, `topicId` obrigatório, sem título). Prazos Moodle **não cabem** nesse model — decisão recomendada: usar `Reminder` (Opção A) em vez de poluir `StudyReview`. Isso é a maior mudança de plano vs. o prompt original, que assumia "assignment → StudyReview".
5. **Route handlers não usam um framework de validação único** — validação é manual, mas zod está disponível e usado em ~14 rotas. Adotar zod para os bodies dos novos endpoints mantém consistência com a parte mais nova do código.
6. **`StudySubject` não tem campo de descrição**; tópicos têm só `name/status/position/notes`. O mapeamento de seções Moodle se encaixa direto em `name`+`position`; metadados extras do Moodle (resumo da seção) caberiam em `StudyTopic.notes @db.Text` se desejado.
7. **Persistência de subjects/topics tem padrão estabelecido** (nested `create` com `position` incremental e paleta `SUBJECT_COLORS`, ver `plan/generate/route.ts`). O endpoint de import deve segui-lo, não inventar.
8. **`.env.example` é placeholder** (só `DATABASE_URL="file:./dev.db"`) — não reflete a env real. A convenção verdadeira está no `.env` (SCREAMING_SNAKE). `MOODLE_TOKEN_ENC_KEY` segue esse padrão.
9. **O projeto NÃO usa Prisma Migrations.** Não existe `prisma/migrations/`; o fluxo é `prisma db push` (script `db:push`; `build.sh` roda só `prisma generate`). Rodar `prisma migrate dev` criaria baseline contra o Supabase de produção e dispararia drift → reset destrutivo. **Aplicar mudanças de schema = `prisma db push` (aditivo é não-destrutivo), nunca `migrate dev`/`migrate reset`/`--force-reset`.**

---

## Status das fases

- **Fase 0 — spec SSOT:** ✅ concluída (este documento).
- **Fase 1 — schema Prisma:** ✅ concluída. 3 models novos (`MoodleConnection`, `MoodleCourse`, `MoodleSyncLog`), back-relations (`User.moodleConnections`, `StudySubject.moodleCourse`), `StudyTopic.moodleModuleId`, e extensão do `Reminder` (`sourceType`/`sourceId`/`sourceUrl` + `@@unique`). Schema válido (`prisma validate`), client gerado (`prisma generate`). **Mudança aditiva, +90 linhas.** ⚠️ Ainda **não aplicada ao banco** — aplicação é via `prisma db push` (não migrate), decisão de quando rodar é do user/@devops.
- **Fase 2 — crypto helper + cliente REST Moodle:** ✅ concluída. Criados `src/lib/crypto/moodle-token.ts` (AES-256-GCM, validação no module-load, base64-only, AAD-ready, prefixo de versão `v1`), `src/lib/security/ssrf-guard.ts` (ranges IPv4/IPv6 completos incl. `::ffff:0:0/96`, `assertSafeUrl` com DNS) e `src/server/moodle/client.ts` (timeout via `AbortSignal`, `redirect: "manual"`, retry GET-only com backoff, parser de `errorcode`, erros tipados, wrappers, `validateLaunchHash` com `timingSafeEqual`). **25 testes passando** (`node:test` via `tsx --test`). Envs `MOODLE_TOKEN_ENC_KEY` + `MOODLE_REQUEST_TIMEOUT_MS` adicionadas. Zero toque no banco.
- **Fase 3 — route handlers `/api/moodle/*` + sync worker `/api/cron/moodle-sync`:** ✅ concluída. Criados `src/server/moodle/sync-core.ts` (lógica pura + orquestrador com injeção de dependências), `sync.ts` (wrapper das deps reais — prisma/push/decrypt/client), helpers `@/`-free `schemas.ts`/`launch-errors.ts`/`cron-auth.ts`/`import-core.ts`, e os 7 route handlers + cron. **62 testes passando** (`tsx --test --test-force-exit`). Só mudança de CÓDIGO — schema da Fase 1 já aplicado, nada de `db push`, e a linha de crontab é operação de @devops (documentada, não adicionada). **Refinos sobre este spec:** prazo de módulo usa `sourceType="moodle_event:{modulename}"` + `sourceId="{connectionId}:{instance}"` (instance estável, não event.id); status do run = `success|partial|failed|invalid_token`; AAD do token cifrado = `moodle-token:{userId}:{siteUrl}`; `MoodleSyncLog` persiste no subconjunto de colunas existente (contadores extras só no `SyncResult` retornado). **BACKEND COMPLETO** — próxima fase = cliente Flutter (outro repo).

## Prompt da Fase 3 (route handlers + sync worker) — pronto para colar

> Cole no Claude do backend (VPS). Auto-encadeia a partir deste spec. Esta fase **toca o banco** (cria connections/cursos) e adiciona uma linha no crontab — revisar antes de aplicar.

```
Backend Lumeon (Next.js BFF, NextAuth v5, Prisma/PostgreSQL) na VPS.

Tarefa: Fase 3 da integração Moodle — implementar os route handlers /api/moodle/* e o
sync worker, conforme docs/moodle-integration-spec.md (seções "Endpoints REST",
"Sync worker", "Mapeamento Moodle → Estudos"). Reusar TUDO que a Fase 2 criou.

Pré-leitura obrigatória (Deep Discovery, confirmar lendo arquivo):
- docs/moodle-integration-spec.md (Endpoints REST, Sync worker, Mapeamento, Limitações MVP)
- src/lib/crypto/moodle-token.ts, src/lib/security/ssrf-guard.ts, src/server/moodle/client.ts
  (assinaturas exatas — NÃO reimplementar nada)
- src/app/api/estudos/sessions/route.ts e reviews/[id]/route.ts (padrão: auth(), prisma,
  validação manual/zod, shape de erro { error } + status, ownership where { userId })
- src/app/api/cron/reconcile-balances/route.ts (padrão de cron: Bearer CRON_SECRET, GET=POST=handle)
- src/app/api/estudos/plan/generate/route.ts (nested create de subjects/topics com position)
- src/server/estudos/serialize.ts (formato de DTO de StudySubject)
- src/lib/push.ts (sendPushToUser) e src/lib/rate-limit.ts (rateLimit, getClientIp)
- prisma/schema.prisma: MoodleConnection, MoodleCourse, MoodleSyncLog, Reminder (campos source*)

Implementar:
1. src/server/moodle/sync.ts — syncConnection(connectionId) e syncAllConnections():
   - decifra token (decryptToken), chama wrappers do client, faz upsert idempotente de
     MoodleCourse, atualiza StudyTopic por moodleModuleId em cursos importados, cria/atualiza
     Reminder de prazo por @@unique([userId,sourceType,sourceId]) (sourceType "moodle_assignment",
     sourceId "{connectionId}:{moodleEventId}", title "Entrega: {name} ({shortName})",
     dueDate ISO 8601 string), enfileira 1 push agrupado via sendPushToUser por run
   - trata MoodleTokenInvalidError → lastSyncStatus "invalid_token" e para; grava MoodleSyncLog
   - idempotência total: re-rodar não duplica nada
2. Route handlers (todos com auth() + ownership where { userId } + erro { error } + status):
   - POST /api/moodle/discover (assertSafeUrl antes de qualquer fetch; rate limit por IP)
   - POST /api/moodle/connections (validateLaunchHash + getSiteInfo + encryptToken + upsert; rate limit por user)
   - GET  /api/moodle/connections
   - DELETE /api/moodle/connections/[id]
   - POST /api/moodle/connections/[id]/sync (rate limit 1/min; 409 se "running")
   - GET  /api/moodle/connections/[id]/courses
   - POST /api/moodle/connections/[id]/courses/[moodleCourseId]/import { planId }
     (nested create espelhando plan/generate; 409 se já importado)
3. src/app/api/cron/moodle-sync/route.ts — padrão Bearer CRON_SECRET, GET=POST=handle,
   chama syncAllConnections(); resposta com contadores (sem PII).
4. Testes: sync idempotente (rodar 2x não duplica Reminder/MoodleCourse), import cria
   StudySubject+topics, dedup de Reminder por sourceId.

Aplicação ao banco/cron: a mudança é só de CÓDIGO. Não rodar db push (schema da Fase 1 já
aplicado). A linha de crontab (`0 */6 * * * curl -H "Bearer $CRON_SECRET" .../api/cron/moodle-sync`)
é operação de @devops — NÃO adicionar sozinho; só documentar o comando exato no final.

Regras: token decifrado nunca em log/response. Reusar Fase 2 sem reimplementar. zod nos bodies.
Ao final, mostrar arquivos criados, saída dos testes, e o comando de crontab pronto pro @devops.
```
