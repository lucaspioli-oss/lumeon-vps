# Apple In-App Purchase — Environment Variables

Variáveis necessárias na VPS (`.env`) para os endpoints `/api/iap/verify-receipt` e `/api/iap/notifications` funcionarem em produção.

```env
# Liga/desliga os endpoints IAP. Default = false (endpoints retornam 503).
# Setar "true" SOMENTE após smoke test em sandbox passar.
IAP_ENABLED=false

# App Store Connect → Users and Access → Integrations → Keys
APPLE_IAP_ISSUER_ID=                 # UUID do Issuer
APPLE_IAP_KEY_ID=                    # 10 chars, ex: "ABC1234DEF"
APPLE_IAP_PRIVATE_KEY=               # PEM da .p8 multi-linha; aceita "\n" literal
APPLE_IAP_BUNDLE_ID=com.lumeonapp    # opcional (default já correto)
APPLE_IAP_ENVIRONMENT=production     # ou "sandbox" para testes

# Opcional: fallback do verifyReceipt legacy (não usado pela Fase 2; pode deixar vazio)
APPLE_IAP_SHARED_SECRET=

# Opcional: desliga OCSP/CRL online checks da lib oficial Apple. Apenas para
# debugging interno; NUNCA usar em produção (default = checks habilitados).
# APPLE_IAP_DISABLE_ONLINE_CHECKS=true

# Opcional: override do diretório dos certificados raiz Apple (default =
# `<repo>/src/lib/iap/apple-roots`). Use apenas se rodar o processo a partir
# de outro cwd.
# APPLE_IAP_ROOTS_DIR=/etc/lumeon/apple-roots
```

## Webhook URL

Cadastrar em App Store Connect → App → App Information → App Store Server Notifications:

- **Production Server URL:** `https://lumeonapp.com/api/iap/notifications`
- **Sandbox Server URL:** mesma URL (o endpoint detecta ambiente automaticamente)
- **Version:** Version 2

Após cadastrar, rodar **"Send Test Notification"** e conferir que aparece um registro em `IapNotification` com `notificationType=TEST`.

## Procedimento de ativação

1. Operador configura todas as envs acima na VPS, **com `IAP_ENABLED=false`**.
2. Build/deploy normal (`lumeon-a`). Endpoints respondem 503 — cliente Flutter nem percebe.
3. Operador roda smoke test interno: POST `/api/iap/notifications` com payload sandbox de teste → confirma 503.
4. Operador seta `IAP_ENABLED=true` e reinicia o processo. Endpoints passam a aceitar requisições.
5. Apple "Send Test Notification" em sandbox → registro `TEST` em `IapNotification`.
6. Compra real em sandbox via TestFlight → registro `SUBSCRIBED` + User.iap* atualizado.
