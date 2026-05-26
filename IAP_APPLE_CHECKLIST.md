# IAP — Checklist de validação no lado Apple

Itens a conferir/decidir **fora** do código (App Store Connect, Xcode, Flutter) antes de ligar `IAP_ENABLED=true` em produção.

---

## ✅ Bloqueador resolvido: `appAccountToken` ≠ `User.id` — Opção A implementada

Apple exige **UUID v4** no `PurchaseParam.appAccountToken`. `User.id` é CUID. Solução adotada:

- Schema: `User.iapAppAccountToken String? @unique` + `@@index([iapAppAccountToken])` em `prisma/schema.prisma`.
- SQL: bloco "Patch Opção A" em `prisma/sql/iap_setup.sql` adiciona a coluna + 2 indexes (idempotente).
- Endpoint: `GET /api/iap/account-token` (auth NextAuth, respeita `IAP_ENABLED`) devolve o UUID; gera lazy via `crypto.randomUUID()` na primeira call. Idempotente.
- Webhook: `findUnique({ where: { iapAppAccountToken: appAccountToken } })` (em vez de `id`).
- `verify-receipt`: dentro da transação, se `User.iapAppAccountToken` ainda é nulo, adota o `tx.appAccountToken` quando ele é UUID v4 válido; senão gera um novo via `crypto.randomUUID()` e grava. Token nunca é sobrescrito depois.

### Checklist do lado Flutter (Fase 3)

- [ ] Antes da primeira `buy()`, app chama `GET /api/iap/account-token` (sessão NextAuth ativa).
- [ ] Cacheia `token` em memória (ex: `IapStateStore`).
- [ ] Re-fetch automático em 401 (sessão expirou) e 503 (flag desligada — silenciar e tentar mais tarde).
- [ ] Em todo `buy()`, passa `applicationUserName: token` em `PurchaseParam` do `in_app_purchase`.
- [ ] (Opcional) Pre-fetch o token no boot do app pra evitar latência na primeira compra.

---

## App Store Connect

| # | Item | Onde está hardcoded no backend | Como conferir |
|---|------|-------------------------------|---------------|
| [ ] 1 | **App Apple ID** = `6764142153` | `src/lib/iap/apple-jws.ts` (const `APP_APPLE_ID`) | My Apps → Lumeon → App Information → campo numérico "Apple ID". Se diferir, toda verificação JWS falha. |
| [ ] 2 | **Bundle ID** = `com.lumeonapp` | `src/lib/iap/products.ts` (`IAP_BUNDLE_ID`) | App Information → Bundle ID. Qualquer divergência derruba 100% das compras. |
| [ ] 3 | **Product IDs** | `src/lib/iap/products.ts` | Subscriptions → conferir **case-sensitive**: `Lumeon_pro_mensal`, `Lumeon_pro_trimestral`, `Lumeon_pro_anual`. |
| [ ] 4 | **Subscription Group** | não usado no código | Os 3 produtos devem estar **no mesmo Subscription Group**. Apple só permite upgrade/downgrade (`DID_CHANGE_RENEWAL_PREF`) entre produtos do mesmo grupo. |
| [ ] 5 | **Status dos produtos** | — | Os 3 precisam estar em **"Ready to Submit"** ou **"Approved"**. Em "Missing Metadata" não compram nem em sandbox. |
| [ ] 6 | **Paid Apps Agreement** | — | Agreements, Tax, and Banking → "Paid Applications" deve estar **Active**. Sem isso, IAP falha silenciosamente em sandbox e em prod. |
| [ ] 7 | **Sandbox Tester** | — | Users and Access → Sandbox Testers → criar ao menos 1 tester (email fictício, qualquer região). É essa conta que loga no TestFlight pra comprar em sandbox. |
| [ ] 8 | **Webhook Version 2** | URL documentada em `IAP_ENV.md` | App Information → App Store Server Notifications → cadastrar **Version 2** (não V1 — payloads incompatíveis). URL: `https://lumeonapp.com/api/iap/notifications`. |
| [ ] 9 | **Test Notification** | — | Após cadastrar webhook, "Send Test Notification" → conferir que apareceu registro `notificationType=TEST` na tabela `IapNotification`. |

---

## App Store Server API Key (.p8)

Para o backend chamar `getSubscriptionStatuses` / `getTransactionInfo` (não usado nos endpoints da Fase 2, mas Fase 1 deixou o cliente pronto).

| # | Item | Env var |
|---|------|---------|
| [ ] 10 | Criar key em Users and Access → Integrations → Keys → App Store Connect API com role **"App Manager"** ou **"Developer"** e acesso ao app Lumeon | — |
| [ ] 11 | Copiar **Issuer ID** (UUID exibido no topo da página de Keys) | `APPLE_IAP_ISSUER_ID` |
| [ ] 12 | Copiar **Key ID** (10 chars, ex: `ABC1234DEF`) | `APPLE_IAP_KEY_ID` |
| [ ] 13 | Baixar o arquivo **.p8** (uma vez só! Apple não deixa baixar de novo) e colar o conteúdo PEM | `APPLE_IAP_PRIVATE_KEY` |
| [ ] 14 | Setar `APPLE_IAP_ENVIRONMENT=production` (ou `sandbox` para testes) | `APPLE_IAP_ENVIRONMENT` |

---

## Xcode / Flutter / TestFlight

| # | Item | Como conferir |
|---|------|---------------|
| [ ] 15 | **Capability "In-App Purchase"** ativa | Xcode → target Lumeon → Signing & Capabilities → confirma que `In-App Purchase` está listado. |
| [ ] 16 | Provisioning profile com entitlement `com.apple.developer.in-app-purchase` | Apple Developer → Certificates, Identifiers & Profiles → o profile usado pelo TestFlight precisa ter o entitlement. |
| [ ] 17 | Build de TestFlight com plugin `in_app_purchase` (Flutter) integrado | App tem que conseguir chamar `InAppPurchase.instance.queryProductDetails({...3 IDs})` e receber os 3 sem `notFoundIDs`. |
| [ ] 18 | App envia `appAccountToken` no `PurchaseParam.applicationUserName` (ou equivalente) | Coordenar com o time Flutter conforme decisão Opção A/B acima. |

---

## Smoke test antes de ligar `IAP_ENABLED=true`

Em ordem:

1. [ ] Build/deploy do `lumeon-a` com o código da Fase 2.
2. [ ] Sem env Apple e com `IAP_ENABLED=false` → POST `/api/iap/verify-receipt` retorna 503. POST `/api/iap/notifications` retorna 503.
3. [ ] Setar todas as envs Apple (issuer, key, .p8) **mantendo `IAP_ENABLED=false`** → ainda 503.
4. [ ] Ligar `IAP_ENABLED=true` → reiniciar processo.
5. [ ] App Store Connect → "Send Test Notification" → conferir registro `TEST` em `IapNotification` (sem `userId`, com `processError=null`).
6. [ ] Compra real em sandbox via TestFlight com Sandbox Tester:
    - [ ] App chama `/api/iap/verify-receipt` → resposta 200 com `plan` e `expiresAt`.
    - [ ] User no DB tem `iapPlan`, `iapPlanStatus="active"`, `iapPlanExpiresAt`, `iapEnvironment="Sandbox"`.
    - [ ] Webhook recebe `SUBSCRIBED` (`subtype=INITIAL_BUY`) → `IapNotification` gravado com `userId` populado.
7. [ ] Cancelar a renovação no Sandbox → conferir `DID_CHANGE_RENEWAL_STATUS` (`subtype=AUTO_RENEW_DISABLED`) → User com `iapAutoRenewStatus=false`.
8. [ ] Esperar a expiração (1h em sandbox) → conferir `EXPIRED` → User com `iapPlanStatus="expired"`.

---

## Resumo do que precisa ser obtido externamente

Essencial para ligar a flag:
- App Apple ID numérico (verificar `6764142153`)
- Issuer ID (UUID)
- Key ID (10 chars)
- Arquivo .p8 (chave privada PEM)
- Decisão Opção A vs B do `appAccountToken`
- Confirmação de que os 3 Product IDs estão "Ready to Submit" no mesmo Subscription Group
- Paid Apps Agreement ativo
- Pelo menos 1 Sandbox Tester criado

Opcional (já tenho ou não bloqueia):
- Root certs Apple (já baixados em `src/lib/iap/apple-roots/`)
- Storefront / preços por região (Apple gerencia, não precisa no backend)
