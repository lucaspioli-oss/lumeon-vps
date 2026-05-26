# IAP — Fase 2 (Handoff: problemas a resolver)

**Quem lê:** Claude Code rodando dentro de `/home/ubuntu/lumeon` na VPS.
**Objetivo:** entregar os dois endpoints HTTP que tornam o IAP funcional ponta-a-ponta — `POST /api/iap/verify-receipt` (chamado pelo app) e `POST /api/iap/notifications` (chamado pela Apple). Tudo feito de forma que o webapp atual em produção **não seja afetado** até alguém explicitamente ligar a feature flag.

> **Diferença de formato vs Fase 1:** este doc lista *problemas* com critérios de aceitação. Você decide a forma exata de resolver, contanto que respeite os critérios. Use TaskCreate/TaskUpdate pra trackear cada problema.

---

## 0. Restrições críticas (LEIA ANTES DE QUALQUER COISA)

### Não rodar
- `npm install` / `npm ci` / `pnpm` / `yarn`
- `prisma db push` / `prisma migrate` / `prisma generate`
- `pm2 restart` / `pm2 reload` / `systemctl ...`
- `git add` / `git commit` / `git push` / `git checkout` / `git reset`
- Nada que faça deploy ou que toque a porta 3001 (next-server ativo lá).

Se acreditar que precisa rodar algo, **pergunte ao operador humano antes**.

### Não tocar
- `lumeon-a/` e `lumeon-b/` — são deploys, source é `lumeon/`.
- Nenhum arquivo modificado sem ser commit (rode `git status --short` no início; aqueles que aparecem `M ...` **não** são seus, deixe quietos).
- Nenhum endpoint existente. Webhook do Stripe (`/api/stripe/webhook`) intocado. Auth, billing, finance — tudo intocado.

### Pode tocar
- `/home/ubuntu/lumeon/` apenas.
- Arquivos novos em `src/app/api/iap/...`, `src/lib/iap/...`, `src/lib/feature-flags.ts` (se já existir, edita aditivamente).
- Atualizar `package.json` adicionando `@apple/app-store-server-library` (sem rodar install — operador roda no deploy).

### Como reportar progresso
- Use TaskCreate/TaskUpdate (1 task por problema).
- Ao final, escreva `IAP_PHASE2_DONE.md` com: arquivos tocados (sha256), problemas mapeados → solução adotada, decisões/dúvidas.

---

## 1. O que a Fase 1 já entregou (use, não reinvente)

| Símbolo | Caminho | Pra que serve |
|---|---|---|
| `IAP_PRODUCT_MONTHLY`, `IAP_PRODUCT_YEARLY`, `IAP_PRODUCT_IDS`, `IAP_BUNDLE_ID`, `productIdToPlan()` | `src/lib/iap/products.ts` | Constantes e mapeamento |
| `AppleNotificationType`, `AppleSubtype`, `JWSTransactionDecodedPayload`, `JWSRenewalInfoDecodedPayload`, `ResponseBodyV2DecodedPayload` | `src/lib/iap/notification-types.ts` | Tipos do payload Apple |
| `verifyAppleJWS<T>()`, `decodeAppleJwsHeader()` | `src/lib/iap/apple-jws.ts` | Verificador JWS atual (com débito de chain — vide Problema 3) |
| `getSubscriptionStatuses()`, `getTransactionInfo()`, `signAppleApiJwt()`, `isAppleApiConfigured()` | `src/lib/iap/apple-server-api.ts` | Client App Store Server API |
| `getEffectivePlan()`, `isPlanActive()`, `EffectivePlanInput`, `EffectivePlan` | `src/lib/plan/effective-plan.ts` | Reconciliação Stripe ⊕ IAP |
| `User.iapPlan/iapPlanStatus/iapPlanExpiresAt/iapAutoRenewStatus/iapGracePeriodExpiresAt/iapOriginalTransactionId/iapTransactionId/iapEnvironment/iapProductId/iapLastNotificationAt` | `prisma/schema.prisma` | Campos pra escrever |
| `IapNotification` (model) | `prisma/schema.prisma` | Audit log + dedup |

`auth.ts` e `require-plan.ts` já consomem `getEffectivePlan` — não precisa mexer neles.

---

## 2. Problemas a resolver

### Problema 1 — Endpoint `POST /api/iap/verify-receipt`

**O que é:** rota chamada pelo app Flutter logo após a Apple processar uma compra. Recebe o JWS de transação, valida, vincula ao User logado, atualiza `User.iap*`.

**Por que importa:** sem isso, mesmo após pagar, o app não sabe que o usuário virou pago — fica esperando webhook da Apple chegar (que pode demorar minutos). Esse endpoint é o "warm path" que ativa o usuário em segundos.

**Body que o app envia:**
```json
{
  "productId": "lumeon.subscription.monthly",
  "transactionId": "2000000123456",
  "plan": "monthly",
  "source": "app_store",
  "verificationData": "<JWS string da Apple>"
}
```

**Critério de aceitação:**

1. Auth via NextAuth (`auth()` do `@/lib/auth`). Sem session → 401.
2. Feature flag `IAP_ENABLED=false` (default) → 503 com `{ error: "IAP disabled", code: "IAP_DISABLED" }`. Sem side-effect.
3. Validar shape do body com `zod` (já é dependência). Falha → 400.
4. Validar `productId` ∈ `IAP_PRODUCT_IDS` (rejeita produtos desconhecidos).
5. Verificar JWS via lib oficial Apple (vide Problema 3). Inválido → 401.
6. Conferir que `transaction.bundleId === IAP_BUNDLE_ID`. Falha → 401.
7. **Anti-fraude** (vide Problema 5): se `iapOriginalTransactionId` já está vinculado a outro `userId`, retornar 409 com `code: "RECEIPT_ALREADY_LINKED"`.
8. Atualizar User dentro de `prisma.$transaction`:
   - `iapOriginalTransactionId`, `iapTransactionId`, `iapProductId`, `iapPlan` (via `productIdToPlan`), `iapEnvironment`, `iapPlanStatus = "active"`, `iapPlanExpiresAt = new Date(transaction.expiresDate)`, `iapAutoRenewStatus = true` (assume true em initial buy; webhook ASN v2 corrige se off).
9. Resposta 200:
   ```json
   {
     "ok": true,
     "plan": "monthly" | "annual",
     "expiresAt": "ISO string",
     "environment": "Sandbox" | "Production"
   }
   ```
10. Logar com prefixo `[iap-verify]` (info em sucesso, error em falha estrutural).

**Dúvidas previstas:** o endpoint não precisa chamar a App Store Server API (`getSubscriptionStatuses`) — confiar no JWS já validado é suficiente porque ele é assinado pela Apple. O webhook que vem depois é a fonte de verdade canônica.

---

### Problema 2 — Endpoint `POST /api/iap/notifications`

**O que é:** webhook público chamado pela Apple pra cada evento da assinatura: compra, renovação, cancelamento, refund, expiração, falha de cobrança, mudança de plano, family sharing revoke etc.

**Por que importa:** é a fonte de verdade do estado da assinatura. Sem ele, renovações silenciosas (mês 2, 3, 4...) nunca atualizam o backend e o usuário "perde" acesso quando a JWT expira mesmo tendo pago.

**Body que a Apple envia:**
```json
{ "signedPayload": "<JWS string>" }
```

**Critério de aceitação:**

1. Endpoint **público** (sem auth). Apple não consegue mandar cookie/Bearer.
2. Validar JWS via lib oficial Apple (Problema 3). Inválido → 401, **não persiste nada**.
3. Decodificar `ResponseBodyV2DecodedPayload`. Falha → 400.
4. **Idempotência** (Problema 4): inserir `IapNotification` com `notificationUUID @unique`. Se UNIQUE violation → considera já processado, responde 200 sem reprocessar.
5. Decodificar `data.signedTransactionInfo` e `data.signedRenewalInfo` (também são JWS). Falha → grava `IapNotification.processError` mas responde 200 (Apple não retenta corretamente — melhor já ter o registro e investigar manual).
6. Vincular ao User pelo `appAccountToken` (Problema 8) **OU** `iapOriginalTransactionId` se já existe na base.
7. Aplicar state machine (Problema 9) atualizando `User.iap*` dentro de `prisma.$transaction` junto com o INSERT do `IapNotification` (atomicidade — Problema 6).
8. Feature flag `IAP_ENABLED=false` → 503 sem persistir. Apple retenta automático com backoff exponencial (até 3 dias). Quando ligar a flag, eventos pendentes voltam.
9. **Sempre responder 200 dentro de 5s** se evento foi gravado (mesmo que parsing parcial falhou) — Apple só retira da fila com 2xx. 503 só se flag off; outros erros que travam (DB indisponível) → 500 e ela retenta.
10. Logar com prefixo `[iap-webhook]`. Em modo debug, logar `notificationType + subtype + originalTransactionId`.

---

### Problema 3 — Validação completa de chain x509

**O que é:** o `apple-jws.ts` da Fase 1 só verifica que o root cert no `x5c` tem fingerprint do Apple Root CA G3. **Não valida** que o leaf foi assinado pelo intermediate, nem que o intermediate foi assinado pelo root. Em teoria, atacante pode forjar `[malicious_leaf, malicious_intermediate, apple_root_real]` e a verificação atual passa.

**Por que importa:** é vetor de ataque real (baixa probabilidade, alto impacto). Production-grade exige chain validation completa.

**Critério de aceitação:**

1. Trocar `verifyAppleJWS` da Fase 1 pelo `SignedDataVerifier` da lib oficial Apple `@apple/app-store-server-library`.
2. Adicionar a dep no `package.json` (não rode `npm install`; o operador roda no deploy).
3. Wrapper `src/lib/iap/apple-jws.ts` mantém **mesma API pública** (`verifyAppleJWS<T>(jws): Promise<T>`) mas internamente delega ao `SignedDataVerifier`. Endpoints da Fase 2 e qualquer caller futuro não percebem a troca.
4. Suportar trust roots do `SignedDataVerifier`:
   - Os 4 cert roots da Apple precisam estar embedados (lib aceita Buffer[]). Se a lib oficial já fornece, perfeito; se não, baixa via WebFetch (ou pede pro operador). NÃO faça fetch externo em runtime.
5. Configurar `SignedDataVerifier` com:
   - `appAppleId = 6764142153`
   - `bundleId = "com.lumeonapp"`
   - `environment = "production"` (lib aceita também sandbox; o `verifyAppleJWS` decide pelo header ou aceita ambos via instância dupla).
6. Erros: manter `UntrustedAppleJwsError` e `MalformedAppleJwsError` da Fase 1 — re-empacotar exceptions da lib pra essas duas classes.

**Restrições:**
- Manter testes mentais: lib oficial valida chain + OCSP. Se OCSP falhar (rede instável), comportamento fallback aceitável é **rejeitar** (modo strict). Não tente cachear OCSP — deixa a lib decidir.

---

### Problema 4 — Idempotência de webhook

**O que é:** Apple manda o mesmo `notificationUUID` múltiplas vezes em casos de retry (servidor lento, 5xx, timeout). Sem deduplicar, processamos a mesma renovação 3-4x, resultando em logs duplicados e potencialmente DBs inconsistentes.

**Por que importa:** auditoria limpa, idempotência semântica, sem corrida.

**Critério de aceitação:**

1. `IapNotification.notificationUUID @unique` já existe. Use.
2. Tente `prisma.iapNotification.create(...)` dentro da transação. Se Prisma lançar `P2002` (unique constraint), **interpreta como dedup**: log info, retorna 200 sem reprocessar User.
3. Não use lookup `findUnique` antes do `create` — race condition entre 2 requests simultâneos passa pelo find e dois createm. Deixa o DB ser árbitro.
4. Garantir que o `try/catch` do P2002 envolve **só** o `create` do `IapNotification`. Falhas em outros pontos da transação devem propagar 500.

---

### Problema 5 — Anti-fraude: receipt = uma conta

**O que é:** `iapOriginalTransactionId @unique` no User garante que cada receipt da Apple aponta pra no máximo um usuário do Lumeon. Mas o endpoint `verify-receipt` precisa **detectar** quando alguém tenta reusar o receipt de outro user e bloquear gentilmente.

**Por que importa:** sem isso, Bob captura JWS da Alice (man-in-the-middle, screenshot, etc) e ativa plano na conta dele.

**Critério de aceitação:**

1. Antes do UPDATE no User logado, verificar:
   ```ts
   const existing = await prisma.user.findUnique({
     where: { iapOriginalTransactionId },
     select: { id: true },
   });
   if (existing && existing.id !== session.user.id) {
     return 409 { error: "Receipt already linked to another account", code: "RECEIPT_ALREADY_LINKED" };
   }
   ```
2. Se `existing.id === session.user.id`: noop (mesma conta re-validando) — apenas atualiza campos, não retorna erro.
3. Se `existing == null`: prossegue com UPDATE normal.
4. No webhook (`/notifications`): se `appAccountToken` indica um User mas já existe outro User com mesmo `iapOriginalTransactionId`, **prefere o vínculo já existente** (não reescreve). Loga conflito em `processError` pra investigar.

---

### Problema 6 — Atomicidade User ⊕ IapNotification

**O que é:** o webhook precisa fazer 2 escritas: gravar a notificação (audit) e atualizar o User (estado). Se 1 falha sem rollback do outro, ficamos com `IapNotification` órfão ou User atualizado sem audit trail.

**Por que importa:** consistência entre estado vivo (User) e audit (IapNotification).

**Critério de aceitação:**

1. Toda lógica de processamento dentro de um único `prisma.$transaction(async (tx) => { ... })`.
2. `tx.iapNotification.create(...)` primeiro. Se P2002 → throw uma exception controlada que faz o transaction abortar **mas é capturada fora** (pra responder 200, não 500). Use sentinel error.
3. `tx.user.update(...)` depois.
4. Em caso de transaction error genérico → 500, Apple retenta.

---

### Problema 7 — Sandbox ↔ Production routing

**O que é:** Apple roda dois ambientes paralelos. App em TestFlight gera JWS com `environment: "Sandbox"`, App Store oficial gera com `environment: "Production"`. O backend precisa aceitar ambos sem hardcoding de ambiente.

**Por que importa:** sem suporte a sandbox, você não testa nada antes de soltar em prod (perigoso).

**Critério de aceitação:**

1. `SignedDataVerifier` instanciado para **production** por padrão.
2. Se `verifyAppleJWS` falhar com erro de ambiente, retentar instância sandbox.
3. Salvar em `User.iapEnvironment` o valor decodificado (`Sandbox` ou `Production`) — útil pra debug.
4. Em `apple-server-api.ts`, o auto-fallback prod↔sandbox já existe. Mantenha.

---

### Problema 8 — Vincular receipt ao userId via `appAccountToken`

**O que é:** o webhook chega da Apple sem cookie ou auth. Apple não sabe qual `User.id` corresponde àquele receipt. A ponte é o `appAccountToken` — UUID v4 que **o app envia** dentro do `PurchaseParam` quando dispara compra. Apple guarda e devolve em todo webhook subsequente.

**Por que importa:** sem isso, o webhook só consegue achar o User se o app já chamou `/verify-receipt` antes (vinculando `iapOriginalTransactionId`). Em casos como "Ask to Buy" aprovado dias depois, ou compra feita por outra pessoa que depois entra no app, o webhook chega antes do app, e perdemos o vínculo.

**Critério de aceitação:**

1. No webhook `/notifications`, ao processar `signedTransactionInfo`, ler campo `appAccountToken`.
2. Se presente: tentar `prisma.user.findUnique({ where: { id: appAccountToken } })`. Se existe → vínculo direto.
3. Se ausente ou User não existe: cair no fallback `iapOriginalTransactionId` (busca User já vinculado).
4. Se nem `appAccountToken` nem `iapOriginalTransactionId` retornam User: gravar `IapNotification` mesmo assim com `userId = null` (audit), `processError = "no_user_match"`. Responder 200 (Apple já fez seu trabalho).

> **Nota Flutter:** o app vai ser atualizado em paralelo pra enviar `appAccountToken = userId` no `PurchaseParam.applicationUserName` (ou campo equivalente do `in_app_purchase`). Pra Fase 2 do backend, basta consumir.

---

### Problema 9 — State machine de notificações

**O que é:** ASN v2 manda múltiplos `notificationType`. Cada um implica uma transição de estado diferente em `User.iap*`.

**Critério de aceitação:** mapeamento explícito (não use só `default`):

| `notificationType` | `subtype` (relevante) | Ação no User |
|---|---|---|
| `SUBSCRIBED` | `INITIAL_BUY` ou `RESUBSCRIBE` | `iapPlanStatus="active"`, `iapPlanExpiresAt`, `iapPlan`, `iapProductId`, `iapAutoRenewStatus=true`, `iapGracePeriodExpiresAt=null` |
| `DID_RENEW` | qualquer | `iapPlanStatus="active"`, `iapPlanExpiresAt` (novo `expiresDate`), `iapGracePeriodExpiresAt=null` |
| `DID_FAIL_TO_RENEW` | `GRACE_PERIOD` | `iapPlanStatus="in_grace"`, `iapGracePeriodExpiresAt` (do renewal info) |
| `DID_FAIL_TO_RENEW` | sem subtype ou outro | `iapPlanStatus="in_billing_retry"` |
| `EXPIRED` | qualquer | `iapPlanStatus="expired"`, `iapPlanExpiresAt` (já no passado) |
| `GRACE_PERIOD_EXPIRED` | — | `iapPlanStatus="expired"`, `iapGracePeriodExpiresAt=null` |
| `REFUND` | — | `iapPlanStatus="refunded"`, `iapPlanExpiresAt = now()` |
| `REFUND_DECLINED` | — | noop (apenas grava notificação) |
| `REFUND_REVERSED` | — | recalcular: se `expiresDate > now`, `iapPlanStatus="active"`; senão `expired` |
| `REVOKE` | — | `iapPlanStatus="revoked"`, `iapAutoRenewStatus=false` |
| `DID_CHANGE_RENEWAL_STATUS` | `AUTO_RENEW_ENABLED` | `iapAutoRenewStatus=true` (não muda status do plano) |
| `DID_CHANGE_RENEWAL_STATUS` | `AUTO_RENEW_DISABLED` | `iapAutoRenewStatus=false` |
| `DID_CHANGE_RENEWAL_PREF` | qualquer | `iapPlan` e `iapProductId` atualizados pra novo produto (não muda expiresAt) |
| `PRICE_INCREASE` | qualquer | noop estado (apenas grava). Loga warning. |
| `RENEWAL_EXTENDED` | — | `iapPlanExpiresAt` extendido |
| `RENEWAL_EXTENSION` | — | (versão verbose do anterior) extender |
| `OFFER_REDEEMED` | — | recarregar via `getSubscriptionStatuses` (fonte de verdade) |
| `CONSUMPTION_REQUEST` | — | noop (Apple pedindo info de consumo — só relevante pra non-renewables) |
| `TEST` | — | noop. Responder 200 (validação de URL pelo App Store Connect). |
| outros | — | gravar IapNotification + `processError = "unhandled_type"`, **responder 200**. Não falhar. |

Em todos os casos com mudança de estado, atualizar `iapLastNotificationAt = now()`.

---

### Problema 10 — Feature flag `IAP_ENABLED`

**O que é:** mecanismo pra ativar/desativar IAP em runtime sem deploy.

**Por que importa:** o operador só vai ligar quando confirmar em sandbox que tudo funciona. Antes disso, código está no ar mas inerte.

**Critério de aceitação:**

1. Helper `iapEnabled(): boolean` em `src/lib/feature-flags.ts` (cria se não existir; se existir, edita aditivo).
   ```ts
   export function iapEnabled(): boolean {
     return process.env.IAP_ENABLED === "true";
   }
   ```
2. Em `/verify-receipt`: se `!iapEnabled()` → 503 `{ error: "IAP disabled", code: "IAP_DISABLED" }`.
3. Em `/notifications`: se `!iapEnabled()` → 503 sem persistir. Apple retentará.
4. **Não** deslige `getEffectivePlan` baseado na flag — ele continua sendo seguro porque usuários sem IAP têm campos `iap* = null` e cai no fallback Stripe.

---

### Problema 11 — Telemetria/logs estruturados

**O que é:** webhook silencioso é o pior bug de IAP. Quando algo falhar (assinatura, parsing, DB), precisa ficar evidente.

**Critério de aceitação:**

1. Em `/verify-receipt`: log info com `userId`, `productId`, `transactionId`, `environment` em sucesso. Log error em qualquer falha com motivo claro.
2. Em `/notifications`: log info por evento (`notificationUUID`, `notificationType`, `subtype`, `originalTransactionId`). Log error em parse fail, JWS untrusted, DB error.
3. `IapNotification.processError` populado em qualquer falha **não-fatal** (não bloqueia 200).
4. Prefixo de log consistente: `[iap-verify]` e `[iap-webhook]`.
5. Sem console.log de PII (não logue email, nome). `userId` e `transactionId` são OK.

---

### Problema 12 — Rate limiting / proteção do `/notifications`

**O que é:** endpoint público; qualquer um pode POST nele.

**Critério de aceitação:**

1. **Validação JWS antes de qualquer DB write** (já está no fluxo). Atacante sem JWS válido recebe 401 sem custo no DB.
2. Body limit pequeno (`request.text()` com timeout natural do Next).
3. Sem rate limit explícito por IP — Apple não tem range fixo, e atacante sem JWS já é bloqueado em ~5ms de CPU.
4. Não exponha mensagens de erro detalhadas pra atacantes:
   - 401 → `{ error: "unauthorized" }` (sem dizer "JWS root mismatch" etc).
   - Detalhes vão pro log server-side, não pro response body.

---

### Problema 13 — Documentar env vars necessárias

**O que é:** as 6 variáveis de ambiente que o operador precisa setar no `.env` da VPS pra IAP funcionar de fato.

**Critério de aceitação:**

1. Adicionar comentários no `.env.example` (se existir) ou criar arquivo `IAP_ENV.md` na raiz do repo:
   ```
   IAP_ENABLED=false                  # liga/desliga endpoints IAP
   APPLE_IAP_ISSUER_ID=               # UUID (App Store Connect → Users and Access → Integrations)
   APPLE_IAP_KEY_ID=                  # 10 chars
   APPLE_IAP_PRIVATE_KEY=             # PEM da .p8 multi-linha; aceita "\n" literal
   APPLE_IAP_BUNDLE_ID=com.lumeonapp  # opcional, default certo
   APPLE_IAP_ENVIRONMENT=production   # ou sandbox
   APPLE_IAP_SHARED_SECRET=           # opcional, fallback verifyReceipt legacy (pode deixar vazio)
   ```
2. **Não escrever** no `.env` real. Apenas documentar.

---

## 3. Decisões já tomadas (não revisitar)

1. **Lib oficial Apple `@apple/app-store-server-library`** — substitui o JWS verifier da Fase 1. Adiciona dep, elimina débito de chain validation.
2. **Stripe + IAP coexistência aberta** — não bloqueia se usuário tem ambos. `getEffectivePlan` reconcilia. Webhook Stripe escreve só `plan*`/`stripe*`; webhook IAP escreve só `iap*`. Sem cross-write.
3. **Anti-fraude** por `iapOriginalTransactionId @unique`. Receipt = uma conta.
4. **Idempotência** por `IapNotification.notificationUUID @unique` + try/catch P2002.
5. **Atomicidade** via `prisma.$transaction`.
6. **Auth no `/verify-receipt`** via `auth()` do NextAuth (cookie `__Secure-authjs.session-token` que o app já injeta).
7. **`/notifications` é público**; segurança vem da assinatura JWS.
8. **Feature flag `IAP_ENABLED=false` por default**.
9. **`appAccountToken` = `userId`** — ponte webhook→User. Backend consome; Flutter envia (responsabilidade da Fase 3+, não desta).
10. **Sandbox ↔ Production** auto-detect via header do JWS, sem fork de endpoints.

---

## 4. Arquivos esperados

| Arquivo | Status |
|---|---|
| `src/app/api/iap/verify-receipt/route.ts` | new |
| `src/app/api/iap/notifications/route.ts` | new |
| `src/lib/iap/apple-jws.ts` | M (substitui implementação interna pela lib oficial; mantém API pública) |
| `src/lib/iap/notification-handler.ts` | new (state machine do Problema 9) |
| `src/lib/feature-flags.ts` | new ou M (helper `iapEnabled()`) |
| `package.json` | M (adiciona `@apple/app-store-server-library` em dependencies) |
| `IAP_ENV.md` (raiz) | new (documentação das envs) |

Total esperado: 5 novos + 2 modificados = 7 arquivos. Mais nada.

---

## 5. Validação final (sem rodar comandos)

Antes de fechar, confira:

- [ ] `git status --short` — apenas os 7 arquivos novos/modificados acima, mais os ~50 dirty pré-existentes que **não foram tocados**.
- [ ] `npx prisma format --check` (não-destrutivo) confirma schema OK.
- [ ] `tsc --noEmit` (opcional, só se Fase 1 já tiver rodado `prisma generate` no `node_modules`). Se rodar e der erro de tipo dos campos `iap*`, é porque o operador ainda não rodou `prisma generate` da Fase 1 — não é problema seu.
- [ ] Imports relativos consistentes com o resto do repo (ex: `@/lib/...`).
- [ ] Sem console.log de PII.
- [ ] Endpoints respeitam `IAP_ENABLED`.
- [ ] Não rodou nenhum comando proibido.

---

## 6. Saída esperada

Cria `IAP_PHASE2_DONE.md` na raiz com:
- Lista dos 7 arquivos tocados (sha256, mtime).
- Mapeamento problema → solução adotada (1 frase por problema).
- Comandos pro operador rodar (em ordem):
  1. `npm install` — pra puxar `@apple/app-store-server-library`.
  2. `npx tsc --noEmit -p tsconfig.json` — sanity-check.
  3. Build/deploy normal (lumeon-a). **Não swap ainda.**
  4. Smoke test interno em `lumeon-a` na porta dev (sem nginx público).
  5. Operador cadastra webhook em App Store Connect (`https://lumeonapp.com/api/iap/notifications`) e roda "Send Test Notification" — confere `IapNotification` com `notificationType=TEST` no DB.
  6. Setar env vars Apple + `IAP_ENABLED=true` apenas após smoke test passar.
- Decisões/dúvidas registradas.

Fim da Fase 2.
