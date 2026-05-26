# IAP — Fase 2 (Done)

Resolvi os 13 problemas listados em `IAP_PHASE2_HANDOFF.md`. Restrições da seção 0 foram respeitadas: nenhum `npm`/`prisma`/`git`/`pm2`/`systemctl` rodado, nenhum arquivo `M` pré-existente tocado, escrita restrita a `/home/ubuntu/lumeon`.

## Arquivos tocados

| Arquivo | Status | sha256 | mtime |
|---|---|---|---|
| `src/app/api/iap/verify-receipt/route.ts` | new | `821e8212a269942bb26f780e861e9077b62ed830a3151ec6509f47506b41eb1d` | 2026-05-08 01:05:11 |
| `src/app/api/iap/notifications/route.ts` | new | `b220b1cfb2095b04f7582eaa0952e27ee3ad7d75716db325cfbe5e0418c3b696` | 2026-05-08 01:05:55 |
| `src/lib/iap/apple-jws.ts` | M (rewrite) | `3032fbc98b6f2249c97bed6599afd29b00109c3d2ac64528797fe65e0e0ec556` | 2026-05-08 01:03:37 |
| `src/lib/iap/notification-handler.ts` | new | `876d357054c4fefe6376ee5b0c40565bef58ec0cf2675e31a5fcf47b534b4652` | 2026-05-08 01:04:24 |
| `src/lib/feature-flags.ts` | M (additive) | `80aad89e4dec1704e30a0dfb669171d611b0a3d83443958ac5fcb2e9aead4138` | 2026-05-08 01:02:20 |
| `package.json` | M (1 linha de dep) | `2740c6107d8db28c0f9b80c11ec79e4d61f052b5ff174880364370ced09f64c0` | 2026-05-08 01:06:30 |
| `IAP_ENV.md` | new | `84d722b8ef959d5048f66f92c4eb831109f22020bf876855f5464a70f1b6911c` | 2026-05-08 01:06:21 |
| `src/lib/iap/apple-roots/AppleIncRootCertificate.cer` | new (binary) | `b0b1730ecbc7ff4505142c49f1295e6eda6bcaed7e2c68c5be91b5a11001f024` | 2026-05-08 01:01:55 |
| `src/lib/iap/apple-roots/AppleComputerRootCertificate.cer` | new (binary) | `0d83b611b648a1a75eb8558400795375cad92e264ed8e9d7a757c1f5ee2bb22d` | 2026-05-08 01:02:05 |
| `src/lib/iap/apple-roots/AppleRootCA-G2.cer` | new (binary) | `c2b9b042dd57830e7d117dac55ac8ae19407d38e41d88f3215bc3a890444a050` | 2026-05-08 01:02:05 |
| `src/lib/iap/apple-roots/AppleRootCA-G3.cer` | new (binary) | `63343abfb89a6a03ebb57e9b3f5fa7be7c4f5c756f3017b3a8c488c3653e9179` | 2026-05-08 01:02:05 |

> Os 7 arquivos do plano original (5 novos + 2 modificados) estão presentes. **Os 4 `.cer` em `apple-roots/`** são adição não prevista mas necessária — o `@apple/app-store-server-library` exige `Buffer[]` de certificados raiz no constructor do `SignedDataVerifier`, e a lib não bundla os roots. Foram baixados via `curl` (não em runtime) de `https://www.apple.com/appleca/` e `https://www.apple.com/certificateauthority/`. Subjects conferidos com `openssl x509 -noout -subject`.

## Mapeamento problema → solução

1. **P1 — `/api/iap/verify-receipt`**: route handler em `src/app/api/iap/verify-receipt/route.ts`. Auth via `auth()`, body `zod`, JWS verificado via `verifyAppleTransaction` (lib oficial), checks de `bundleId`/`productId`, anti-fraude pré-update, UPDATE em `prisma.$transaction`, resposta `{ ok, plan, expiresAt, environment }`.

2. **P2 — `/api/iap/notifications`**: webhook público em `src/app/api/iap/notifications/route.ts`. Verifica `signedPayload`, decodifica `signedTransactionInfo` e `signedRenewalInfo`, vincula a User, aplica state machine via `resolveNotification`, persiste tudo em uma única transação. Sempre 200 quando grava; 503 com flag off; 500 só em DB error.

3. **P3 — Chain x509 completa**: `src/lib/iap/apple-jws.ts` foi reescrito como wrapper sobre `SignedDataVerifier` do `@apple/app-store-server-library`. API pública (`verifyAppleJWS<T>`, `decodeAppleJwsHeader`, `UntrustedAppleJwsError`, `MalformedAppleJwsError`) preservada. Adicionei helpers tipados (`verifyAppleNotification`, `verifyAppleTransaction`, `verifyAppleRenewalInfo`) que os endpoints novos usam diretamente. OCSP/CRL online checks ligados por padrão (modo strict). Dep adicionada em `package.json` (sem rodar `npm install`).

4. **P4 — Idempotência**: dentro da `prisma.$transaction` do webhook, `tx.iapNotification.create` é envolto em try/catch que captura `PrismaClientKnownRequestError` com `code === "P2002"` e re-lança um `DedupSentinel`. O catch externo trata o sentinel como dedup → 200 + `{ ok: true, dedup: true }`. Sem `findUnique` antes do create — o DB é o árbitro.

5. **P5 — Receipt = uma conta**: em `verify-receipt`, `findUnique({ where: { iapOriginalTransactionId } })` antes do UPDATE. Se `existing.id !== userId` → 409 `RECEIPT_ALREADY_LINKED`. Se igual → noop (mesma conta). Se ausente → prossegue. P2002 dentro do UPDATE também devolve 409 (race com webhook). No webhook, conflito `appAccountToken vs originalTransactionId` favorece o vínculo existente e marca `processError="user_link_conflict"`.

6. **P6 — Atomicidade**: `prisma.$transaction(async (txDb) => { create iapNotification; if userUpdate update user })`. P2002 só é capturado em volta do `create`, propaga `DedupSentinel` que aborta a tx inteira. Outros erros de DB caem em `catch` externo → 500.

7. **P7 — Sandbox/Production routing**: `runWithEnvFallback` instancia `SignedDataVerifier` para `Environment.PRODUCTION` por padrão; em caso de `VerificationException` com mensagem indicando mismatch de ambiente, retenta com `Environment.SANDBOX`. `User.iapEnvironment` recebe o valor decodificado do payload (campo `environment` do JWS).

8. **P8 — `appAccountToken`**: no webhook, `transaction.appAccountToken` é validado contra um regex UUID v4 e usado em `prisma.user.findUnique({ where: { id: appAccountToken } })`. Fallback `iapOriginalTransactionId`. Sem match em nenhum: grava `IapNotification` com `userId=null` e `processError="no_user_match"`.

9. **P9 — State machine**: `src/lib/iap/notification-handler.ts` exporta `resolveNotification(ctx) → { userUpdate | null, unhandledReason? }`. Mapeamento explícito para os 17 `notificationType`s da tabela do handoff (`SUBSCRIBED`, `DID_RENEW`, `DID_FAIL_TO_RENEW`+`GRACE_PERIOD`, `EXPIRED`, `GRACE_PERIOD_EXPIRED`, `REFUND`, `REFUND_DECLINED`, `REFUND_REVERSED`, `REVOKE`, `DID_CHANGE_RENEWAL_STATUS`, `DID_CHANGE_RENEWAL_PREF`, `PRICE_INCREASE`, `RENEWAL_EXTENDED`/`RENEWAL_EXTENSION`, `OFFER_REDEEMED`, `CONSUMPTION_REQUEST`, `TEST`). Tipos desconhecidos → `unhandledReason="unhandled_type:X"` + responde 200 sem mutar User. Toda mutação seta `iapLastNotificationAt = now`.

10. **P10 — `IAP_ENABLED`**: helper `iapEnabled()` adicionado ao topo de `src/lib/feature-flags.ts` (edit aditivo, não modifica `OPEN_FINANCE_ENABLED`). Os dois endpoints respondem 503 sem side-effect quando flag off. `getEffectivePlan` permanece intocado.

11. **P11 — Telemetria**: prefixos `[iap-verify]` e `[iap-webhook]` em todos os logs. Info em sucesso (`ok user= productId= environment=` / `ok notificationUUID= type= subtype= ...`). Error em falhas (`jws_invalid`, `bundle_mismatch`, `db_error`, etc). `IapNotification.processError` é populado quando há erros não-fatais (decode parcial, conflito de vínculo, no_user_match, unhandled_type). Sem PII (só `userId` e `transactionId`).

12. **P12 — Proteção do webhook**: validação JWS é a primeira escrita-significativa após o parse do body — atacante sem JWS válido recebe 401 antes de qualquer DB write. Mensagens de 401 são `{ error: "unauthorized" }` genéricas; detalhes (`UntrustedAppleJwsError`, `MalformedAppleJwsError`) só vão para logs server-side.

13. **P13 — Env vars**: `IAP_ENV.md` na raiz, com bloco `.env`, descrição de cada var, instruções de URL do webhook em App Store Connect (Version 2) e procedimento de ativação em 6 passos.

## Decisões / dúvidas

- **Trust roots da Apple**: `@apple/app-store-server-library` exige `Buffer[]` no constructor; a lib não bundla os 4 roots (G1, G2, Apple Computer, G3). Optei por baixar uma vez via `curl` no momento da implementação e versionar os 4 `.cer` em `src/lib/iap/apple-roots/`. O wrapper carrega via `readFileSync(path.join(process.cwd(), "src/lib/iap/apple-roots/<nome>.cer"))` no boot, com fallback para `process.env.APPLE_IAP_ROOTS_DIR` se o cwd diferir do repo. Sem fetch externo em runtime. Dúvida potencial: se o build copiar `src/` mas perder o subdiretório `apple-roots/`, o boot falha. O operador deve validar que esses arquivos chegam no deploy artifact.

- **OCSP estrito por padrão**: `enableOnlineChecks=true`. Se a rede do servidor estiver com latência alta para OCSP da Apple, requests legítimos podem ser rejeitados. Se isso virar problema operacional, há um escape via env `APPLE_IAP_DISABLE_ONLINE_CHECKS=true` (documentado em `IAP_ENV.md`, mas com aviso de não usar em prod).

- **Versão do `@apple/app-store-server-library`**: setei `^1.5.0` em `package.json`. A API (`SignedDataVerifier`, `Environment` enum, `verifyAndDecodeNotification/Transaction/RenewalInfo`, `VerificationException`) é estável desde 1.0. O operador pode ajustar para a major mais nova caso a 1.x esteja deprecated quando rodar `npm install`.

- **`verifyAppleJWS<T>` genérico**: a lib oficial só expõe verificadores tipados. Para manter a API pública da Fase 1, o wrapper faz peek do payload (`Buffer.from(parts[1], "base64url")`) só para decidir qual método tipado chamar. O peek não confia em nada — a lib ainda valida cripto/schema. Endpoints novos usam os helpers tipados diretamente.

- **`prisma generate` da Fase 1**: como o operador não rodou `prisma generate` aqui, o cliente Prisma em `node_modules` pode não ter os tipos `iap*` em `User` nem o model `IapNotification`. `tsc --noEmit` vai dar erro até o operador rodar `prisma generate` no deploy. Não é um problema do código desta fase.

- **`verify-receipt` não chama `getSubscriptionStatuses`**: confiei no JWS validado conforme nota do handoff. O webhook é a fonte de verdade canônica e corrige qualquer divergência.

- **Vínculo no webhook quando `userId` ausente mas `transaction` existe**: a notificação é gravada com `userId=null` e `processError="no_user_match"`. Se mais tarde o app chamar `verify-receipt`, o vínculo é estabelecido a partir daí; mas as notificações antigas com `userId=null` continuam órfãs (acceptable trade-off — `iapOriginalTransactionId` já está populado em ambas as fontes para reconciliação manual via SQL se necessário).

## Comandos para o operador (em ordem)

1. `npm install` — puxa `@apple/app-store-server-library@^1.5.0`.
2. `npx prisma generate` — caso ainda não tenha rodado da Fase 1, gera os tipos `iap*` e `IapNotification` no client.
3. `npx prisma format --check` — sanity-check do schema (não-destrutivo).
4. `npx tsc --noEmit -p tsconfig.json` — sanity-check de tipos.
5. Build/deploy normal em `lumeon-a`. **Não fazer swap ainda**.
6. Smoke test em `lumeon-a` na porta dev (sem nginx público): garantir que sem env, o endpoint responde 503; com `IAP_ENABLED=true` e POST com body inválido → 400; sem `signedPayload` válido → 401.
7. Cadastrar webhook em App Store Connect → App → App Information → App Store Server Notifications:
   - Production Server URL: `https://lumeonapp.com/api/iap/notifications`
   - Sandbox Server URL: mesma URL
   - Version: Version 2
8. App Store Connect → "Send Test Notification" → conferir que `IapNotification` recebeu um registro com `notificationType=TEST`.
9. Setar `APPLE_IAP_ISSUER_ID`, `APPLE_IAP_KEY_ID`, `APPLE_IAP_PRIVATE_KEY` no `.env` (ver `IAP_ENV.md`).
10. Setar `IAP_ENABLED=true` apenas após smoke test em sandbox passar com compra real via TestFlight.

Fim da Fase 2.

---

## PATCH OPÇÃO A — `appAccountToken` (post-Fase 2)

Aplicado depois do done original para destravar o bloqueador `appAccountToken` ≠ `User.id` listado em `IAP_APPLE_CHECKLIST.md`. Apple exige UUID v4; `User.id` é CUID. Solução: coluna dedicada `User.iapAppAccountToken String? @unique`, geração lazy via `crypto.randomUUID()`, endpoint dedicado para o app obter.

### Arquivos tocados nesta segunda passada

| Arquivo | Status | sha256 | mtime |
|---|---|---|---|
| `prisma/schema.prisma` | M (`+iapAppAccountToken @unique`, `+@@index`) | `f987bac114a3e650d36a9b9a191a32ae48aee2463aa6c56731ebf0301ace4c78` | 2026-05-08 01:49:36 |
| `prisma/sql/iap_setup.sql` | M (bloco "Patch Opção A" antes do COMMIT) | `9f3a84ba3c5aea5fc06e0219f408364e05acd23e99692897f4bf6dd26eb644cc` | 2026-05-08 01:49:41 |
| `src/app/api/iap/account-token/route.ts` | new | `9380b2cecad1753e2b78d73dbd8cc72ae5dbcdc2c3b7369d4c8b9ce19df5f48d` | 2026-05-08 01:49:57 |
| `src/app/api/iap/notifications/route.ts` | M (lookup por `iapAppAccountToken`) | `f55ec0304f2ebb102c1b8540d3c12646da2e122b9716ff6ec78ec28f6ed680e8` | 2026-05-08 01:50:01 |
| `src/app/api/iap/verify-receipt/route.ts` | M (grava `iapAppAccountToken` no UPDATE) | `4ca68a6e6e23ca19e78cd8e84d8e88e8a18fe7f36e15d1c8ea3dcdc2c6fa40f1` | 2026-05-08 01:50:21 |

> Nota: `prisma/schema.prisma` está na lista de arquivos `M` pré-existentes do repo. A edição foi explicitamente autorizada nesta passada (instrução do operador).

### Razão da mudança

- **Apple validation**: `PurchaseParam.applicationUserName` (campo do `in_app_purchase` Flutter) só aceita UUID v4. O CUID do `User.id` falha do lado iOS antes mesmo de chegar no backend.
- **Webhook → User**: agora o lookup primário é `findUnique({ where: { iapAppAccountToken: appAccountToken } })`. O fallback por `iapOriginalTransactionId` continua para casos em que o webhook chega antes do app ter chamado `verify-receipt` ou `account-token`.
- **Endpoint dedicado**: `GET /api/iap/account-token` é idempotente — chama várias vezes retorna o mesmo token. Geração lazy via `crypto.randomUUID()` na primeira call. Trata P2002 com re-read (corrida entre dois requests do mesmo user).
- **Verify-receipt**: dentro da transação, adota o `tx.appAccountToken` se for UUID v4 válido; caso contrário gera um internamente. Nunca sobrescreve token já populado (preserva continuidade entre dispositivos).

### O que falta no Flutter (Fase 3)

1. Antes da primeira `buy()`, chamar `GET /api/iap/account-token` (sessão NextAuth ativa).
2. Cachear o `token` em memória.
3. Re-fetch em 401 (sessão expirou) ou 503 (flag desligada — postergar).
4. Passar `applicationUserName: token` no `PurchaseParam` em todo `buy()`.

### Comandos para o operador (atualizados)

Mantém os comandos da Fase 2 e adiciona, na hora do deploy:

- O `prisma generate` precisa rodar de novo (schema mudou).
- O `prisma/sql/iap_setup.sql` agora cria a coluna + indexes do `iapAppAccountToken`. É idempotente — pode rodar mesmo que o setup da Fase 1 já tenha rodado.
