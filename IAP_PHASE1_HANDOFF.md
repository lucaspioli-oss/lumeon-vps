# IAP — Fase 1 (Handoff)

**Quem lê:** Claude Code rodando dentro de `/home/ubuntu/lumeon` na VPS.
**Objetivo:** implementar a fundação backend pra Apple In-App Purchase production-grade. Sem endpoints (Fase 2). Sem Flutter (Fase 3).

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
- Nenhum arquivo já modificado sem ser commit (rode `git status --short` no início; aqueles que aparecem `M ...` **não** são seus, deixe quietos).
- Nenhum campo existente do model `User` (Stripe, onboarding, UTM, billing — tudo permanece).

### Pode tocar
- Apenas `/home/ubuntu/lumeon/` (source git, branch `main`).
- Os 9 arquivos listados abaixo. Mais nada.

### Como reportar progresso
- Use TaskCreate/TaskUpdate pra trackear.
- Ao final, escreva um sumário em `IAP_PHASE1_DONE.md` com: arquivos tocados, linhas de teste manual sugeridas, e qualquer dúvida. Não rode testes.

---

## 1. Contexto

- **Backend Lumeon** = Next.js 16 + NextAuth 5 (JWT, Credentials provider) + Prisma 5 + Postgres + Stripe.
- **Stripe webhook** já é fonte de verdade pra plano via web. Atualiza `User.{plan, planStatus, planExpiresAt, trialEnd, stripeSubId, ...}`.
- **NextAuth JWT callback** (`src/lib/auth.ts`) faz refresh de `planStatus` do DB a cada 5min/15s e já implementa expiração lazy (`planExpiresAt < now → expired`).
- **Migration anterior `20260505_add_iap_fields`** existe num repo local (do operador) mas **não foi aplicada na VPS** — schema da VPS hoje **não tem** nenhum campo `iap*`. Esta Fase 1 consolida tudo numa única passagem.
- **Bundle ID iOS:** `com.lumeonapp`
- **Apple App ID:** `6764142153`
- **Product IDs IAP:**
  - `lumeon.subscription.monthly`
  - `lumeon.subscription.yearly`
- **`jose` v6.1.3** já está em `node_modules` (peer dep do next-auth).

---

## 2. Decisões arquiteturais (já tomadas — não revisitar)

1. **Fonte de verdade = Apple Server Notifications v2.** O endpoint `/iap/verify-receipt` (Fase 2) é só warm path; webhook ASN v2 reconcilia o ciclo de vida.
2. **Validação real via App Store Server API.** Backend não confia no `verificationData` cru do app — verifica JWS x5c chain contra `AppleRootCA-G3` e (opcional) consulta `GET /inApps/v1/subscriptions/{originalTxId}` autenticado com `.p8`.
3. **Anti-fraude:** `iapOriginalTransactionId @unique` no User. Um receipt = uma conta.
4. **Idempotência:** model `IapNotification` com `notificationUUID @unique`.
5. **Campos IAP paralelos aos Stripe.** Webhook Stripe escreve só campos Stripe; webhook IAP escreve só campos IAP. Helper `getEffectivePlan(user)` faz OR.
6. **Lazy + cron híbrido.** JWT refresh continua fazendo expiração lazy (lê os dois lados). Cron diário (Fase 2 ou posterior) só pra audit.
7. **Apple Root CA G3 hardcoded em PEM.** É cert público; vem hardcoded no código (`apple-jws.ts`). Sem fetch em runtime.

---

## 3. Schema Prisma — deltas exatos

### 3.1 Adições no model `User`

Localizar o bloco `// Stripe billing` (já existe) — fica entre os campos `financeTags FinanceTag[]` e `plan String?`. **Logo depois** do bloco Stripe billing inteiro (acaba em `canceledRenewal Boolean @default(false) ...`), e **antes** de `// Onboarding`, adicionar:

```prisma
  // Apple In-App Purchase (paralelo ao Stripe; getEffectivePlan(user) reconcilia)
  iapPlan                  String?    // "monthly" | "annual"
  iapPlanStatus            String?    // "active" | "expired" | "refunded" | "in_grace" | "in_billing_retry" | "revoked"
  iapPlanExpiresAt         DateTime?
  iapAutoRenewStatus       Boolean?   // auto-renewal habilitado pelo usuário
  iapGracePeriodExpiresAt  DateTime?
  iapOriginalTransactionId String?    @unique
  iapTransactionId         String?
  iapEnvironment           String?    // "Sandbox" | "Production"
  iapProductId             String?
  iapLastNotificationAt    DateTime?

  iapNotifications         IapNotification[]
```

Adicionar dois `@@index` no fim do bloco User (depois dos `@@index` de revenue), antes do `}` final do User:

```prisma
  @@index([iapOriginalTransactionId])
  @@index([iapPlanStatus])
```

### 3.2 Novo model `IapNotification`

Adicionar **no final do arquivo** (depois do último model existente `UserGift`):

```prisma
// ==================== APPLE IN-APP PURCHASE ====================

model IapNotification {
  id                    String    @id @default(cuid())
  notificationUUID      String    @unique          // dedup do webhook Apple
  notificationType      String                     // SUBSCRIBED, DID_RENEW, EXPIRED, REFUND, etc
  subtype               String?
  bundleId              String?
  environment           String?                    // Sandbox | Production
  appAccountToken       String?
  productId             String?
  originalTransactionId String?
  transactionId         String?
  signedPayload         String                     // JWS bruto (replay/audit)
  decodedPayload        Json
  signedDate            DateTime?
  receivedAt            DateTime  @default(now())
  processedAt           DateTime?
  processError          String?
  userId                String?
  user                  User?     @relation(fields: [userId], references: [id], onDelete: SetNull)

  @@index([originalTransactionId])
  @@index([notificationType, receivedAt])
  @@index([userId])
  @@index([processedAt])
}
```

> **Atenção:** ao usar `signedPayload String` no Postgres, Prisma gera `TEXT` por padrão — bom. Não use `@db.Text` explícito (não muda nada e adiciona ruído).

### 3.3 Após editar `schema.prisma`

**Não rode `prisma generate` nem `prisma db push`.** Só validar com `npx prisma format --check` se quiser conferir sintaxe (não modifica nada). Documente no DONE que precisa rodar `prisma generate` no próximo deploy.

---

## 4. SQL idempotente (operador roda manual no deploy)

Criar arquivo: `prisma/sql/iap_setup.sql`

```sql
-- =============================================================
-- Apple In-App Purchase — Setup completo (Fase 1)
-- Idempotente: pode rodar múltiplas vezes sem efeito colateral.
-- Aplicar em produção via:  psql $DATABASE_URL -f prisma/sql/iap_setup.sql
-- =============================================================

BEGIN;

-- ---- User: novos campos IAP ----
ALTER TABLE "User"
  ADD COLUMN IF NOT EXISTS "iapPlan"                   TEXT,
  ADD COLUMN IF NOT EXISTS "iapPlanStatus"             TEXT,
  ADD COLUMN IF NOT EXISTS "iapPlanExpiresAt"          TIMESTAMP(3),
  ADD COLUMN IF NOT EXISTS "iapAutoRenewStatus"        BOOLEAN,
  ADD COLUMN IF NOT EXISTS "iapGracePeriodExpiresAt"   TIMESTAMP(3),
  ADD COLUMN IF NOT EXISTS "iapOriginalTransactionId"  TEXT,
  ADD COLUMN IF NOT EXISTS "iapTransactionId"          TEXT,
  ADD COLUMN IF NOT EXISTS "iapEnvironment"            TEXT,
  ADD COLUMN IF NOT EXISTS "iapProductId"              TEXT,
  ADD COLUMN IF NOT EXISTS "iapLastNotificationAt"     TIMESTAMP(3);

CREATE UNIQUE INDEX IF NOT EXISTS "User_iapOriginalTransactionId_key"
  ON "User"("iapOriginalTransactionId");

CREATE INDEX IF NOT EXISTS "User_iapOriginalTransactionId_idx"
  ON "User"("iapOriginalTransactionId");

CREATE INDEX IF NOT EXISTS "User_iapPlanStatus_idx"
  ON "User"("iapPlanStatus");

-- ---- IapNotification ----
CREATE TABLE IF NOT EXISTS "IapNotification" (
  "id"                    TEXT NOT NULL,
  "notificationUUID"      TEXT NOT NULL,
  "notificationType"      TEXT NOT NULL,
  "subtype"               TEXT,
  "bundleId"              TEXT,
  "environment"           TEXT,
  "appAccountToken"       TEXT,
  "productId"             TEXT,
  "originalTransactionId" TEXT,
  "transactionId"         TEXT,
  "signedPayload"         TEXT NOT NULL,
  "decodedPayload"        JSONB NOT NULL,
  "signedDate"            TIMESTAMP(3),
  "receivedAt"            TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "processedAt"           TIMESTAMP(3),
  "processError"          TEXT,
  "userId"                TEXT,
  CONSTRAINT "IapNotification_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX IF NOT EXISTS "IapNotification_notificationUUID_key"
  ON "IapNotification"("notificationUUID");

CREATE INDEX IF NOT EXISTS "IapNotification_originalTransactionId_idx"
  ON "IapNotification"("originalTransactionId");

CREATE INDEX IF NOT EXISTS "IapNotification_notificationType_receivedAt_idx"
  ON "IapNotification"("notificationType","receivedAt");

CREATE INDEX IF NOT EXISTS "IapNotification_userId_idx"
  ON "IapNotification"("userId");

CREATE INDEX IF NOT EXISTS "IapNotification_processedAt_idx"
  ON "IapNotification"("processedAt");

-- FK condicional (Postgres não tem ADD CONSTRAINT IF NOT EXISTS)
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'IapNotification_userId_fkey'
  ) THEN
    ALTER TABLE "IapNotification"
      ADD CONSTRAINT "IapNotification_userId_fkey"
      FOREIGN KEY ("userId") REFERENCES "User"("id")
      ON DELETE SET NULL ON UPDATE CASCADE;
  END IF;
END $$;

COMMIT;
```

---

## 5. `src/lib/iap/products.ts`

Constantes de produto e helper de mapeamento. Trivial.

```ts
export const IAP_BUNDLE_ID = "com.lumeonapp";

export const IAP_PRODUCT_MONTHLY = "lumeon.subscription.monthly";
export const IAP_PRODUCT_YEARLY = "lumeon.subscription.yearly";

export const IAP_PRODUCT_IDS = [IAP_PRODUCT_MONTHLY, IAP_PRODUCT_YEARLY] as const;

export type IapPlan = "monthly" | "annual";

export function productIdToPlan(productId: string | null | undefined): IapPlan | null {
  if (productId === IAP_PRODUCT_MONTHLY) return "monthly";
  if (productId === IAP_PRODUCT_YEARLY) return "annual";
  return null;
}
```

---

## 6. `src/lib/iap/notification-types.ts`

Tipos do payload Apple ASN v2 e do JWS de transação. Cobrir só o que vamos consumir.

Inclui:
- `AppleNotificationType` — union de strings com todos os tipos relevantes (`SUBSCRIBED`, `DID_RENEW`, `DID_FAIL_TO_RENEW`, `EXPIRED`, `REFUND`, `REFUND_DECLINED`, `REFUND_REVERSED`, `GRACE_PERIOD_EXPIRED`, `DID_CHANGE_RENEWAL_PREF`, `DID_CHANGE_RENEWAL_STATUS`, `REVOKE`, `PRICE_INCREASE`, `RENEWAL_EXTENDED`, `RENEWAL_EXTENSION`, `OFFER_REDEEMED`, `CONSUMPTION_REQUEST`, `TEST`).
- `AppleSubtype` — `INITIAL_BUY`, `RESUBSCRIBE`, `UPGRADE`, `DOWNGRADE`, `AUTO_RENEW_ENABLED`, `AUTO_RENEW_DISABLED`, `VOLUNTARY`, `BILLING_RETRY`, `PRICE_INCREASE`, `GRACE_PERIOD`, `BILLING_RECOVERY`, `PENDING`, `ACCEPTED`, `PRODUCT_NOT_FOR_SALE`, `SUMMARY`, `FAILURE`.
- `JWSDecodedHeader` — `{ alg, x5c?: string[], kid?: string }`.
- `JWSTransactionDecodedPayload` — campos: `transactionId`, `originalTransactionId`, `bundleId`, `productId`, `subscriptionGroupIdentifier?`, `purchaseDate`, `originalPurchaseDate`, `expiresDate?`, `quantity`, `type` ('Auto-Renewable Subscription'), `appAccountToken?`, `inAppOwnershipType`, `signedDate`, `revocationDate?`, `revocationReason?`, `isUpgraded?`, `offerType?`, `offerIdentifier?`, `environment` ('Sandbox' | 'Production'), `transactionReason?`, `storefront`, `storefrontId`, `price?`, `currency?`.
- `JWSRenewalInfoDecodedPayload` — `originalTransactionId`, `autoRenewProductId`, `productId`, `autoRenewStatus` (0|1), `expirationIntent?`, `priceIncreaseStatus?`, `gracePeriodExpiresDate?`, `isInBillingRetryPeriod?`, `signedDate`, `recentSubscriptionStartDate?`, `renewalDate?`, `currency?`, `renewalPrice?`, `offerType?`, `offerIdentifier?`, `environment`.
- `ResponseBodyV2DecodedPayload` (envelope ASN v2) — `notificationType`, `subtype?`, `notificationUUID`, `data?: { appAppleId, bundleId, bundleVersion, environment, signedTransactionInfo, signedRenewalInfo?, status? }`, `summary?`, `version`, `signedDate`.

Nota: campos de data vêm como ms-since-epoch (number). Tipa-os como `number` no decoded; conversão pra Date acontece no consumidor.

---

## 7. `src/lib/iap/apple-jws.ts`

Verificador de JWS x5c-chain da Apple. Lib: `jose` (v6.x já instalada).

Comportamento:
- `verifyAppleJWS<T>(jws: string): Promise<T>`
- Extrai header com `decodeProtectedHeader`. Lê `x5c` (array base64-DER de certs: leaf, intermediate, root).
- Valida que o root cert (último do x5c, base64-decoded) **bate byte-a-byte** com `AppleRootCA-G3` hardcoded (DER → base64 → comparação). Se diferente, throw `Error("Untrusted Apple JWS root cert")`.
- Importa o leaf via `importX509(pemFromDer(x5c[0]), 'ES256')`.
- `compactVerify(jws, leafKey)` retorna `{ payload }`. Decodifica `JSON.parse(new TextDecoder().decode(payload))` e cast pra `T`.
- Exporta também helper `decodeAppleJwsHeader(jws)` (retorna header decodificado sem verificar — útil pra logs).

PEM do Apple Root CA G3 fica em const `APPLE_ROOT_CA_G3_PEM` no topo do arquivo. **Source oficial:** https://www.apple.com/certificateauthority/AppleRootCA-G3.cer (DER). Como o operador não tem permissão pra fazer fetch externo automaticamente, pegar o cert via:
- A própria Apple publica em https://www.apple.com/appleca/ → cole o conteúdo DER → base64 → embrulhe em `-----BEGIN CERTIFICATE-----` ... `-----END CERTIFICATE-----`.
- Alternativa: comparar root via fingerprint SHA-256 hardcoded (`63343F3061D9CC...`) e validar dinamicamente o cert recebido. **Use esta abordagem** — mais simples e menos sujeito a typo:
  - Constante `APPLE_ROOT_CA_G3_SHA256 = "63 34 3F 30 61 D9 CC 9F 03 84 8C 70 8B 00 11 25 00 50 56 30 9D B5 D3 28 0E 28 4F 90 E0 D5 BB 6F"` (espaços removidos no código). Fonte: https://www.apple.com/certificateauthority/ ("Apple Root CA - G3").
  - Calcula SHA-256 do DER recebido em `x5c[2]` (3º cert) e compara case-insensitive sem espaços.
- Se ainda preferir embedar o PEM, deixe num arquivo separado `apple-root-ca-g3.pem.ts` exportando string e referencie nessa lib. Não é obrigatório.

Helpers internos:
- `pemFromDer(b64der: string): string` — quebra em linhas de 64 chars + headers PEM.
- `derFromB64(b64: string): Uint8Array`.
- `sha256Hex(buf: Uint8Array): Promise<string>` usando `crypto.subtle.digest`.

Erros: lance Error com mensagem clara — caller decide o status HTTP.

---

## 8. `src/lib/iap/apple-server-api.ts`

Client autenticado da App Store Server API.

Env vars (declarar em `.env.example` se quiser; **não criar/editar `.env`** real):
- `APPLE_IAP_ISSUER_ID` — UUID
- `APPLE_IAP_KEY_ID` — string (10 chars)
- `APPLE_IAP_PRIVATE_KEY` — PEM da `.p8` (multi-linha; aceitar com `\n` literal e converter)
- `APPLE_IAP_BUNDLE_ID` — fallback `com.lumeonapp` se não setada
- `APPLE_IAP_ENVIRONMENT` — `production` | `sandbox` (default `production`)

Comportamento:
- `signAppleApiJwt(): Promise<string>` — assina JWT ES256 com claims:
  - `iss` = ISSUER_ID
  - `iat` = now (s)
  - `exp` = now + 30min (Apple aceita até 60min)
  - `aud` = `appstoreconnect-v1`
  - header: `{ alg: 'ES256', kid: KEY_ID, typ: 'JWT' }`
  - body claim adicional: `bid` = BUNDLE_ID
  - usa `SignJWT` do `jose` + `importPKCS8(privateKey, 'ES256')`
- `getSubscriptionStatuses(originalTransactionId: string)` — `GET ${baseUrl}/inApps/v1/subscriptions/${originalTransactionId}` com `Authorization: Bearer <jwt>`. Retorna `StatusResponse` parseado.
- `getTransactionInfo(transactionId: string)` — `GET ${baseUrl}/inApps/v1/transactions/${transactionId}`.
- `baseUrl` = `https://api.storekit.itunes.apple.com` (prod) ou `https://api.storekit-sandbox.itunes.apple.com` (sandbox).
- Auto-fallback de ambiente: se prod retorna 4xx específico de "transaction not found", retentar em sandbox uma vez. Documentar mas implementação simples; pode deixar como TODO se preferir.

Falha graceful: se env vars ausentes, exporta funções que **lançam erro tipado `IapApiNotConfiguredError`** mas a importação não quebra build. Caller (Fase 2) detecta e retorna 503 ou degrada.

JWT cache em memória (TTL 25min) pra evitar reassinatura por request.

---

## 9. `src/lib/plan/effective-plan.ts`

Helper que computa estado efetivo Stripe ⊕ IAP.

Tipo de entrada (compatível com `User` do Prisma — picks):
```ts
type EffectivePlanInput = {
  // Stripe
  plan: string | null;
  planStatus: string | null;
  planExpiresAt: Date | null;
  // IAP
  iapPlan: string | null;
  iapPlanStatus: string | null;
  iapPlanExpiresAt: Date | null;
  iapGracePeriodExpiresAt: Date | null;
};

type EffectivePlan = {
  status: "active" | "trialing" | "expired" | "canceled" | "refunded" | "past_due" | "disputed" | null;
  plan: "monthly" | "quarterly" | "annual" | null;
  expiresAt: Date | null;
  source: "stripe" | "iap" | "none";
};
```

Lógica:
1. **Stripe ativo** = `planStatus in ['active','trialing']` AND (`planExpiresAt == null` OR `planExpiresAt > now`).
2. **IAP ativo** = `iapPlanStatus in ['active','in_grace','in_billing_retry']` AND (
     (`iapPlanStatus === 'active'` AND `iapPlanExpiresAt > now`) OR
     (`iapPlanStatus === 'in_grace'` AND `iapGracePeriodExpiresAt && iapGracePeriodExpiresAt > now`) OR
     (`iapPlanStatus === 'in_billing_retry'` AND ((`iapGracePeriodExpiresAt && iapGracePeriodExpiresAt > now`) OR (`iapPlanExpiresAt && iapPlanExpiresAt > now`)))
   ).
3. Se **ambos ativos**: pega o que vence mais tarde (max de `planExpiresAt` vs `iapPlanExpiresAt`/`iapGracePeriodExpiresAt`); `source` = vencedor.
4. Se **só Stripe ativo**: `{ status: planStatus, plan, expiresAt: planExpiresAt, source: 'stripe' }`.
5. Se **só IAP ativo**: `{ status: 'active' (mapeia in_grace/in_billing_retry → 'active' externo), plan: iapPlan === 'monthly' ? 'monthly' : 'annual', expiresAt: iapGracePeriodExpiresAt ?? iapPlanExpiresAt, source: 'iap' }`.
6. Se **nenhum ativo mas algum não-null**:
   - Se Stripe tem `planExpiresAt < now` → `status: 'expired'`, `source: 'stripe'`.
   - Else se IAP tem `iapPlanExpiresAt < now` ou `iapPlanStatus in ['expired','revoked']` → `status: 'expired'` ou `'refunded'` ou `'canceled'` (mapeia: `revoked → 'canceled'`, `refunded → 'refunded'`, resto → `'expired'`), `source: 'iap'`.
7. Se **nenhuma assinatura (tudo null)**: `{ status: null, plan: null, expiresAt: null, source: 'none' }`.

Função pura, sem efeitos. Exporta também `isPlanActive(effective)` que retorna `true` se `status in ['active','trialing']`.

---

## 10. Edits em `src/lib/auth.ts`

**Não reescrever o arquivo.** Apenas dois edits cirúrgicos.

### Edit 1 — adicionar import no topo (depois das imports existentes)

```ts
import { getEffectivePlan } from "./plan/effective-plan"
```

### Edit 2 — substituir bloco de refresh do plano no JWT callback

Localizar o trecho:
```ts
      if (!token.planRefreshedAt || now - (token.planRefreshedAt as number) > refreshInterval) {
        try {
          const dbUser = await prisma.user.findUnique({
            where: { id: token.id as string },
            select: { planStatus: true, planExpiresAt: true, onboardingCompleted: true },
          })
          const isExpired = dbUser?.planExpiresAt && new Date(dbUser.planExpiresAt) < new Date()
          token.planStatus = isExpired ? "expired" : (dbUser?.planStatus || null)
          token.onboardingCompleted = dbUser?.onboardingCompleted ?? false
          token.planRefreshedAt = now
        } catch (err) {
```

Substituir o `select` e a derivação por:

```ts
          const dbUser = await prisma.user.findUnique({
            where: { id: token.id as string },
            select: {
              plan: true,
              planStatus: true,
              planExpiresAt: true,
              iapPlan: true,
              iapPlanStatus: true,
              iapPlanExpiresAt: true,
              iapGracePeriodExpiresAt: true,
              onboardingCompleted: true,
            },
          })
          const effective = getEffectivePlan(dbUser ?? {
            plan: null, planStatus: null, planExpiresAt: null,
            iapPlan: null, iapPlanStatus: null, iapPlanExpiresAt: null, iapGracePeriodExpiresAt: null,
          })
          token.planStatus = effective.status
          token.onboardingCompleted = dbUser?.onboardingCompleted ?? false
          token.planRefreshedAt = now
```

Resto do callback inalterado.

---

## 11. Edits em `src/lib/require-plan.ts`

Substituir o `findUnique` e a derivação de status:

```ts
  const user = await prisma.user.findUnique({
    where: { id: session.user.id },
    select: {
      plan: true,
      planStatus: true,
      planExpiresAt: true,
      iapPlan: true,
      iapPlanStatus: true,
      iapPlanExpiresAt: true,
      iapGracePeriodExpiresAt: true,
    },
  });

  const effective = getEffectivePlan(user ?? {
    plan: null, planStatus: null, planExpiresAt: null,
    iapPlan: null, iapPlanStatus: null, iapPlanExpiresAt: null, iapGracePeriodExpiresAt: null,
  });

  if (effective.status !== "active" && effective.status !== "trialing") {
    return {
      blocked: true as const,
      response: NextResponse.json(
        { error: "Seu plano está inativo. Atualize em /assinatura", code: "PLAN_INACTIVE" },
        { status: 403 }
      ),
    };
  }
```

E adicionar import:
```ts
import { getEffectivePlan } from "./plan/effective-plan";
```

---

## 12. Verificação final (sem rodar)

Antes de fechar, confirme:

- [ ] `git status --short` — devem aparecer **apenas** os 9 arquivos abaixo como novos/modificados, mais os ~16 que **já estavam** dirty antes (não toque neles):
  - M `prisma/schema.prisma`
  - ?? `prisma/sql/iap_setup.sql`
  - ?? `src/lib/iap/products.ts`
  - ?? `src/lib/iap/notification-types.ts`
  - ?? `src/lib/iap/apple-jws.ts`
  - ?? `src/lib/iap/apple-server-api.ts`
  - ?? `src/lib/plan/effective-plan.ts`
  - M `src/lib/auth.ts`
  - M `src/lib/require-plan.ts`
- [ ] `prisma format` (sem flags destrutivas) — apenas validar sintaxe. Se reformatar, OK.
- [ ] `tsc --noEmit -p tsconfig.json` — opcional; se rodar, garanta que não toca nada além de checagem.
- [ ] Não rodou nenhum comando proibido (seção 0).

---

## 13. Saída esperada

Cria `IAP_PHASE1_DONE.md` na raiz com:
- Lista dos arquivos tocados
- Hash/timestamp de cada um
- Comandos que o operador precisa rodar pra ativar (em ordem):
  1. `npx prisma format` (formata schema)
  2. `npx prisma generate` (atualiza client)
  3. `psql $DATABASE_URL -f prisma/sql/iap_setup.sql` (aplica DDL)
  4. Re-build/deploy Next.js (próximo blue/green swap)
- Dúvidas/decisões que precisaram de julgamento

Pronto. Fim da Fase 1.
