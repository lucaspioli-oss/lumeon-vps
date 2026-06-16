# Moodle — Token Manual: handoff de implementação

## Contexto

Novo endpoint **POST `/api/moodle/connections/by-token`** como fallback para Moodles que setam `forcedurlscheme` no admin (e-Disciplinas USP, p.ex.). Nesses sites o SSO Launch (`/api/moodle/discover` + `launch.php`) sempre redireciona para o app nativo do Moodle e o callback nunca chega ao Lumeon — não há como contornar via parâmetro (o admin sobrescreve `urlscheme=lumeon` em `admin/tool/mobile/launch.php`).

Fluxo manual:

1. User abre `https://<siteUrl>/admin/tool/mobile/getsitetoken.php?service=moodle_mobile_app`
2. Loga (SAML/CAFe/etc.), Moodle gera e exibe o `wstoken`
3. User cola o token no app
4. App chama o endpoint novo → backend valida via `getSiteInfo(siteUrl, token)` e persiste a connection

Sem passport / sem siteid: só o Moodle real aceita o token, então `getSiteInfo` é a prova de legitimidade. Risco extra é nulo (gerar o token já exige login).

## Arquivos tocados

| Arquivo | Status | SHA-256 |
|---|---|---|
| `src/app/api/moodle/connections/by-token/route.ts` | novo | `84e5dd4200a5c85d82495aaea361073d894f9bb20a303c72ee7f79061f7d040d` |
| `src/server/moodle/schemas.ts` | adicionado `createConnectionByTokenSchema` | `0a2d0349e5a5300d3d1f81210e7c89f20da56aa903b248e53a35f4c323b6f0ba` |
| `src/server/moodle/schemas.test.ts` | +4 testes do schema novo | `442ecc10b2b078175e46f41c93f1ecb0582146102483f43cb8fcbda8d044f500` |

**Não tocado** (intencional):
- `createConnectionSchema` e `POST /api/moodle/connections` — fluxo SSO standard segue intacto
- Nenhum dos ~50 arquivos `M` em estado dirty no working tree foi modificado
- Nenhuma migration Prisma (tabela `MoodleConnection` já existe com `encryptedPrivateToken` opcional)

## Testes

```
npx tsx --test src/server/moodle/schemas.test.ts
# tests 9 / pass 9 / fail 0
```

Os 5 originais (`createConnectionSchema`, `discoverSchema`, `importCourseSchema`) continuam passando, mais 4 novos para `createConnectionByTokenSchema`.

## Comportamento do endpoint

| Cenário | Resposta |
|---|---|
| Sem sessão | 401 `{ error: "Unauthorized" }` |
| Rate-limit (`moodle-connect-token:${userId}`, 5/60s) | 429 |
| Body inválido (token < 10 chars, siteUrl não-URL) | 400 `{ error: "Dados inválidos", issues }` |
| URL bloqueada pelo SSRF guard | 400 `{ error: "URL não permitida" }` |
| `MoodleTokenInvalidError` (token rejeitado por `getSiteInfo`) | 400 `{ error: "Token recusado pelo Moodle" }` |
| `MoodleTimeoutError` / `MoodleRedirectBlockedError` | 502 (via `mapLaunchError`) |
| `MoodleLaunchValidationError` (não deve ocorrer aqui) | 400 (via `mapLaunchError`) |
| Sucesso | 201 `{ id, siteUrl, siteName, moodleUsername, lastSyncStatus: "never" }` |

Upsert por `[userId, canonicalSiteUrl]` (mesma chave do fluxo SSO). `canonicalSiteUrl = siteInfo.siteurl`. AAD da cifragem = `tokenAad(userId, canonicalSiteUrl)`. `encryptedPrivateToken = null` (token manual não traz private). Logs/responses **nunca expõem o token**.

## Curl de teste (lumeon-b ativo na porta 3001)

> Hoje a instância ativa é a **`lumeon-b` (porta 3001)** — `ss -tlnp` mostra `LISTEN 0 511 *:3001`. Substitua `$COOKIE` pelo cookie de sessão NextAuth (`__Secure-next-auth.session-token`) de um usuário logado.

```bash
# Smoke (esperado 400, "Token recusado pelo Moodle")
curl -i -X POST http://127.0.0.1:3001/api/moodle/connections/by-token \
  -H 'Content-Type: application/json' \
  -H "Cookie: __Secure-next-auth.session-token=$COOKIE" \
  -d '{"siteUrl":"https://edisciplinas.usp.br","token":"token-falso-abc-1234567890"}'

# Body inválido (esperado 400 "Dados inválidos")
curl -i -X POST http://127.0.0.1:3001/api/moodle/connections/by-token \
  -H 'Content-Type: application/json' \
  -H "Cookie: __Secure-next-auth.session-token=$COOKIE" \
  -d '{"siteUrl":"https://edisciplinas.usp.br","token":"short"}'

# Sem auth (esperado 401)
curl -i -X POST http://127.0.0.1:3001/api/moodle/connections/by-token \
  -H 'Content-Type: application/json' \
  -d '{"siteUrl":"https://edisciplinas.usp.br","token":"abcdef1234567890"}'

# Real (esperado 201) — usar token gerado em /admin/tool/mobile/getsitetoken.php
curl -i -X POST http://127.0.0.1:3001/api/moodle/connections/by-token \
  -H 'Content-Type: application/json' \
  -H "Cookie: __Secure-next-auth.session-token=$COOKIE" \
  -d '{"siteUrl":"https://edisciplinas.usp.br","token":"<wstoken-real>"}'
```

## Deploy (operador — comandos NÃO executados)

Build blue/green padrão alterna 3000/3001:

```bash
sudo bash /home/ubuntu/lumeon/build.sh
```

(O script já detecta a porta ativa, builda na inativa e troca o nginx upstream.)

**Não rodar `prisma db push` / `prisma migrate`** — schema do Prisma não foi alterado.

**Não rodar `npm install`** — sem dependências novas.

## Limites respeitados

- ✅ Sem `npm install`, `prisma db push`, `prisma migrate`, `pm2 restart`, `git push`
- ✅ Nenhum dos arquivos pré-existentes em estado dirty foi tocado
- ✅ `createConnectionSchema` e `POST /api/moodle/connections` intactos
- ✅ `createConnectionByTokenSchema` é exclusivo do endpoint novo
