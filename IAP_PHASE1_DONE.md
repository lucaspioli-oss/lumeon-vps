# IAP — Fase 1 (Done)

Fundação backend Apple In-App Purchase implementada conforme `IAP_PHASE1_HANDOFF.md`.
Nenhum endpoint exposto ainda (Fase 2). Nenhum impacto em rotas existentes além de `/lib/auth.ts` e `/lib/require-plan.ts`, que agora consideram IAP via `getEffectivePlan(...)`.

---

## 1. Arquivos tocados

| Arquivo | Status | sha256 (12) | Mtime (-03) |
|---|---|---|---|
| `prisma/schema.prisma` | M | `06e243b9aa0d` | 2026-05-08 00:22:10 |
| `prisma/sql/iap_setup.sql` | new | `dabdd4abb3ab` | 2026-05-08 00:22:34 |
| `src/lib/iap/products.ts` | new | `0153e7f1a052` | 2026-05-08 00:22:43 |
| `src/lib/iap/notification-types.ts` | new | `119019da7e03` | 2026-05-08 00:23:17 |
| `src/lib/iap/apple-jws.ts` | new | `ed506ec6ff16` | 2026-05-08 00:23:55 |
| `src/lib/iap/apple-server-api.ts` | new | `e873163425fc` | 2026-05-08 00:24:42 |
| `src/lib/plan/effective-plan.ts` | new | `816c74e800ed` | 2026-05-08 00:25:18 |
| `src/lib/auth.ts` | M | `c486ebd6c08b` | 2026-05-08 00:25:36 |
| `src/lib/require-plan.ts` | M | `23cad2384024` | 2026-05-08 00:25:50 |

`git status --short` filtrado pelos arquivos da Fase 1 mostra exatamente os 9 esperados (3 modificados, 6 novos via `prisma/sql/` e `src/lib/iap/` + `src/lib/plan/`). Os ~50 arquivos pré-existentes em estado dirty antes do início desta task **não foram tocados**.

---

## 2. O que cada arquivo faz

### `prisma/schema.prisma`
- Bloco `// Apple In-App Purchase` no `User` (10 colunas + relação `iapNotifications`), inserido entre `// Stripe billing` e `// Onboarding`. `iapOriginalTransactionId @unique`.
- 2 novos `@@index` no User: `iapOriginalTransactionId`, `iapPlanStatus`.
- Novo model `IapNotification` no fim do arquivo (após `UserGift`), com `notificationUUID @unique`, FK opcional para User com `onDelete: SetNull`, índices em `originalTransactionId`, `(notificationType, receivedAt)`, `userId`, `processedAt`.

### `prisma/sql/iap_setup.sql`
- DDL idempotente: `ADD COLUMN IF NOT EXISTS`, `CREATE INDEX IF NOT EXISTS`, `CREATE TABLE IF NOT EXISTS`, `pg_constraint` lookup para FK condicional.
- Roda dentro de uma transação (`BEGIN / COMMIT`).

### `src/lib/iap/products.ts`
- Constantes `IAP_BUNDLE_ID = "com.lumeonapp"`, `IAP_PRODUCT_MONTHLY`, `IAP_PRODUCT_YEARLY`, `IAP_PRODUCT_IDS`, type `IapPlan`, helper `productIdToPlan`.

### `src/lib/iap/notification-types.ts`
- Tipos puros (sem efeitos): `AppleNotificationType`, `AppleSubtype`, `AppleEnvironment`, `JWSDecodedHeader`, `JWSTransactionDecodedPayload`, `JWSRenewalInfoDecodedPayload`, `ResponseBodyV2DecodedPayload`. Datas em ms-since-epoch (`number`); conversão fica com o consumidor.

### `src/lib/iap/apple-jws.ts`
- `verifyAppleJWS<T>(jws)` lê header → valida que o último cert do `x5c` bate via SHA-256 com Apple Root CA G3 (`63343F30…D5BB6F`) → importa leaf como ES256 → `compactVerify`.
- `decodeAppleJwsHeader(jws)` para logs.
- Erros tipados: `UntrustedAppleJwsError`, `MalformedAppleJwsError`.
- WebCrypto preferencial; fallback `node:crypto` via dynamic import.

### `src/lib/iap/apple-server-api.ts`
- `signAppleApiJwt()` — JWT ES256 (issuer/audience/bid) com cache em memória (TTL 25min, JWT vida 30min).
- `getSubscriptionStatuses(originalTxId)` e `getTransactionInfo(txId)` — `GET` autenticado contra prod ou sandbox; auto-fallback prod↔sandbox em 404 com `errorCode` 4040010/4040005.
- Erros: `IapApiNotConfiguredError` (lazy, só lança quando função é chamada sem envs), `IapApiRequestError` (status + body).
- `isAppleApiConfigured()` para health checks.

### `src/lib/plan/effective-plan.ts`
- `getEffectivePlan(input, nowOverride?)` reconcilia Stripe ⊕ IAP.
- Stripe ativo: `planStatus ∈ {active,trialing}` ∧ (`planExpiresAt` nulo ou futuro).
- IAP ativo: `iapPlanStatus ∈ {active,in_grace,in_billing_retry}` com a janela correspondente válida (`iapPlanExpiresAt` para `active`, `iapGracePeriodExpiresAt` para `in_grace`, qualquer das duas para `in_billing_retry`).
- Empate em ambos ativos → vence quem expira mais tarde; `source` indica vencedor.
- Status terminais IAP: `revoked → canceled`, `refunded → refunded`, resto → `expired`.
- `isPlanActive(effective)` → `status ∈ {active,trialing}`.

### `src/lib/auth.ts`
- 1 import (`getEffectivePlan`).
- JWT callback agora seleciona campos Stripe + IAP e calcula `token.planStatus` via `getEffectivePlan`. Resto do callback inalterado (intervalo de refresh, branch de `onboardingCompleted`, `session` callback).

### `src/lib/require-plan.ts`
- 1 import (`getEffectivePlan`).
- `findUnique` agora seleciona campos Stripe + IAP e checa `effective.status` em vez de `planStatus` cru. Mensagem de erro e shape do response idênticos.

---

## 3. Comandos para o operador rodar (em ordem, na VPS)

> Importante: Claude Code **não rodou** nenhum desses. Todos exigem ambiente real (DATABASE_URL, deps instaladas, possível restart de processo).

```bash
# 1. (opcional) Confirmar formatação do schema. Não muta lógica.
npx prisma format

# 2. Atualiza o Prisma Client em node_modules para conhecer User.iap*
#    e o model IapNotification. Sem isso, o build TypeScript do auth.ts e
#    require-plan.ts vai falhar na hora do tsc.
npx prisma generate

# 3. Aplica DDL em Postgres (idempotente, seguro reexecutar).
psql "$DATABASE_URL" -f prisma/sql/iap_setup.sql

# 4. Próximo blue/green swap do Next.js (lumeon-a / lumeon-b).
#    Sem reiniciar o next-server atual, os novos campos não são visíveis,
#    mas isso é esperado — Fase 1 é só fundação.
```

Se o operador quiser sanity-check de tipo sem deploy:
```bash
npx tsc --noEmit -p tsconfig.json
```
(precisa do `prisma generate` primeiro, senão pega erros falsos em `findUnique({ select: { iap... } })`).

---

## 4. Teste manual sugerido (depois do deploy)

| Cenário | Setup | Espera-se |
|---|---|---|
| User só Stripe ativo (estado atual da prod) | nada | `getEffectivePlan` retorna `source: 'stripe'`, comportamento de `auth`/`require-plan` idêntico a hoje |
| User só Stripe expirado | `UPDATE "User" SET planStatus='active', planExpiresAt=now() - interval '1 day' WHERE id=…` | `effective.status = 'expired'`, `require-plan` retorna 403 |
| User só IAP ativo (manual) | `UPDATE "User" SET iapPlan='monthly', iapPlanStatus='active', iapPlanExpiresAt=now()+interval '7 days' WHERE id=…` | `effective.status = 'active'`, `source: 'iap'`, JWT refresh propaga |
| User Stripe ativo + IAP em grace mais longo | combinar os dois UPDATEs | vence o que expira mais tarde, status fica `active` |
| `IapNotification.notificationUUID` duplicado | `INSERT ... ON CONFLICT DO NOTHING` | unique constraint segura dedup |

---

## 5. Decisões / dúvidas

1. **Apple Root CA G3 via SHA-256 fingerprint** (não PEM hardcoded). Handoff ofereceu as duas opções; escolhi a do fingerprint por ser menos ruidosa e imune a typo de quebra de linha em PEM. Constante `APPLE_ROOT_CA_G3_SHA256` em `apple-jws.ts`.
2. **Auto-fallback prod↔sandbox** em `getSubscriptionStatuses`/`getTransactionInfo` foi implementado de fato (handoff permitia deixar como TODO). Detecção via `errorCode` 4040010/4040005 no body do 404. Re-tenta uma vez no ambiente oposto.
3. **`SubscriptionStatusResponse` e `TransactionInfoResponse`** ficaram tipados em `apple-server-api.ts` (não em `notification-types.ts`) porque são response shapes da API, não payloads de notification. Mantém o split semântico claro.
4. **`session` callback de `auth.ts` inalterado.** O handoff só mandou alterar o trecho de refresh do `jwt`. `session.user.planStatus` continua vindo de `token.planStatus`, que agora já é o `effective.status`.
5. **`require-plan.ts` retém `isAdmin` bypass** antes de qualquer query. Comportamento original preservado.
6. **`iapEnvironment`/`iapTransactionId`/`iapProductId`** foram adicionados ao schema mas ainda não populados em lugar algum nesta fase — são alvos da Fase 2 (verify-receipt + webhook).
7. **Nenhum dado existente foi migrado.** O DDL só adiciona colunas anuláveis; usuários atuais ficam com `iapPlan = NULL`, `iapPlanStatus = NULL`, e `getEffectivePlan` corretamente classifica como `source: 'stripe'` ou `source: 'none'`.
8. **`.env.example` não foi tocado** porque o handoff disse "não criar/editar `.env` real". As envs novas a documentar são: `APPLE_IAP_ISSUER_ID`, `APPLE_IAP_KEY_ID`, `APPLE_IAP_PRIVATE_KEY`, `APPLE_IAP_BUNDLE_ID` (default `com.lumeonapp`), `APPLE_IAP_ENVIRONMENT` (`production`|`sandbox`, default `production`).
9. **`fetch` global** em `apple-server-api.ts` — Node 20+ tem nativo; ambiente Next.js 16 também. Não importei `node-fetch`.
10. **JWT cache é process-local.** Se o backend escalar para múltiplos workers, cada um assina seu próprio JWT — Apple aceita. Não há risco de race.

Sem dúvidas pendentes pra Fase 2. Para um modelo mental: `IapNotification` é log/audit-trail; o estado-fonte continua sendo o User (campos `iap*`). O webhook da Fase 2 vai inserir em `IapNotification` (idempotente via `notificationUUID`) e atualizar `User.iap*` num único `prisma.$transaction`.

Fim da Fase 1.
