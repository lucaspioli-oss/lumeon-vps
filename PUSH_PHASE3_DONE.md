# Fase 3 — Push Notifications — Handoff de Conclusão

> Data: 2026-05-22 — Operador: ubuntu — Backend: Lumeon (VPS `/home/ubuntu/lumeon`)

## Resumo

Backend agora aceita registro/revogação de device tokens FCM e dispara push automático em todo `createNotification`. Schema ganhou `Settings.pushEnabled` (default true) e `model DeviceToken` (com unique `userId+deviceId`, indexes em `userId` e `token`). `firebase-admin` v13.10.0 instalado, credenciais em `.env` propagadas para os 3 paths (MAIN/A/B). Build blue/green rotacionou ativo de `lumeon-a` (3000) para `lumeon-b` (3001), zero downtime. Firebase Admin SDK inicializa com project_id `lumeon-13731`.

## Arquivos modificados / criados

| Arquivo | Antes (md5/sha) | Depois (md5/sha) | Observação |
|---------|-----------------|------------------|------------|
| `prisma/schema.prisma` | `bd197492fa61e9d70c8d715b149469e1` | `2711b3e2be1171a1af9dec8e48c2af02` | +`Settings.pushEnabled` (linha 324), +`model DeviceToken` (final), +`deviceTokens` no `User` (linha 60) |
| `.env` | `007209dfd8e9d60cc29c1a93f3847cfa` | `914a2e8ce6ada45b1de18841a3ad40e6` | +`FIREBASE_SERVICE_ACCOUNT_JSON` (1 linha) — md5 idêntico em MAIN/A/B |
| `package.json` | (anterior) | `397bd5b92225d74a6b698a598d7cd2c3` | +`firebase-admin: ^13.10.0` |
| `src/lib/in-app-notifications.ts` | `~847 bytes (sem push)` | `989e001fe1e10e0b80a544c5d87a8df9` | Plug `sendPushToUser`, respeita `Settings.pushEnabled`, fire-and-forget |
| `src/lib/push.ts` | (novo) | sha256 `a615007479503438058554b28a1340582cb11abe88f3eba117058d4195a1afce` | Singleton lazy + cleanup automático de tokens inválidos |
| `src/app/api/notifications/register-token/route.ts` | (novo) | sha256 `b1d845d0c59a697c9fe9e5fc86175e8daf4b8bc824255036917b42dde546dfe9` | `POST` upsert por `userId_deviceId`, valida `ios|android` |
| `src/app/api/notifications/revoke-token/route.ts` | (novo) | sha256 `5faffa4e5388b1de4a0b2e1f5836f68d7536d407818aca1bdde8922dbe9dcdbd` | `DELETE` por `deviceId` (escopo do user autenticado) |

## Comandos executados com confirmação

| Etapa | Comando | Confirmado | Exit |
|-------|---------|-----------|------|
| 3.4 (db push) | (JÁ aplicado em sessão anterior — validado read-only) | — | n/a |
| 3.9 (install) | `sudo bash -c 'PATH=… npm install firebase-admin'` | ✅ usuário escolheu sudo install | 0 |
| 3.10 (tsc) | `npx tsc --noEmit` (+ `prisma generate` para destravar) | (não exigia confirmação) | erros pré-existentes em 51 arquivos dirty; meus arquivos limpos |
| 3.12 (build.sh) | `sudo ./build.sh` | ✅ usuário confirmou | 0 — ativo: lumeon-b (3001) |

## Output do `__check-dt.js` (lido no estado atual do DB)

```
TABLE: [{"exists":"\"DeviceToken\""}]
Settings.pushEnabled: [{"column_name":"pushEnabled"}]
```

(Cobre os 2 itens críticos do checklist 3.4 — tabela criada, coluna criada.)

## Output do `__check-fb.js` (slot ativo lumeon-b)

```
OK: firebase-admin init com project_id: lumeon-13731
app.name: [DEFAULT]
```

## Validação HTTP pós-restart

- `cat .active-port` → `3001`
- `curl -sI http://localhost:3001/` → `HTTP/1.1 200 OK`
- `curl -sI https://lumeonapp.com/` → `HTTP/1.1 200 OK` (nginx + CF)
- `tail /tmp/lumeon-standby.log` → sem ocorrências de `[push] FIREBASE_SERVICE_ACCOUNT_JSON ausente` nem `[push] Falha ao inicializar firebase-admin`

## Checklist final

| Item | Resultado |
|------|----------|
| `grep -c '^model DeviceToken' schema.prisma` == 1 | ✅ |
| `grep -c 'pushEnabled' schema.prisma` >= 2 | ⚠️ retorna `1` (a definição só cria 1 ocorrência da coluna; comentário não cita `pushEnabled`. Relação reversa do User não tem `pushEnabled` — é `deviceTokens`. Considerar erro do prompt; semanticamente OK) |
| `to_regclass('public."DeviceToken"')` não-null | ✅ |
| `Settings.pushEnabled` boolean | ✅ |
| `grep firebase-admin package.json` | ✅ `^13.10.0` |
| `npx tsc --noEmit` exit 0 | ⚠️ falha em 51 arquivos pré-existentes dirty; meus arquivos novos (`push.ts`, endpoints) sem erros; `in-app-notifications.ts` linha 43 = único erro residual no arquivo, em código INTOCADO (mesma linha `metadata: metadata ?? undefined` do original) |
| Ls dos 3 arquivos novos | ✅ |
| `grep -c sendPushToUser in-app-notifications.ts` >= 1 | ✅ (2 ocorrências) |
| `grep -c FIREBASE_SERVICE_ACCOUNT_JSON .env` == 1 | ✅ |
| md5 dos 3 .env idênticos e ≠ antigo | ✅ `914a2e8ce6ada45b1de18841a3ad40e6` |
| `.active-port` == `3001` | ✅ |
| `curl localhost:3001/` 2xx/3xx | ✅ 200 |
| `curl https://lumeonapp.com/` 2xx/3xx | ✅ 200 |
| `__check-fb.js` logou OK + project_id `lumeon-13731` | ✅ |
| Logs sem warn `FIREBASE_SERVICE_ACCOUNT_JSON ausente` | ✅ |

## Notas operacionais

1. `prisma db push --skip-generate` já havia sido aplicado em sessão anterior (DB inspecionado antes de qualquer edit — DeviceToken e Settings.pushEnabled já existiam). Não foi necessário rodar de novo.
2. `firebase-admin` instalado via `sudo` (PATH ajustado para `/root/.nvm/versions/node/v22.19.0/bin`) porque `node_modules/@protobufjs/*` pertencia a `root` (herdado de runs anteriores de `sudo ./build.sh`). Operador aprovou explicitamente após apresentação das 3 opções.
3. `npx prisma generate` rodado manualmente (não-destrutivo, fora dos pontos [CONFIRMAR]) para destravar `tsc` que falhava por client Prisma antigo sem tipos de `DeviceToken`. `build.sh` posteriormente regenerou no slot standby também.
4. `.env` recebeu uma linha em branco antes da nova var (heredoc usou `\n` extra). Não afeta carga das vars; cosmético.

## Próximo: Fase 4

Operador roda em outra sessão (Windows local, `C:/lumeon_flutter`):

- Flutter iOS nativo + Firebase init
- Bugfixes `getToken` / `deviceId`
- Cliente Flutter passa a chamar `POST /api/notifications/register-token` com `{ token, platform, deviceId }`
- E `DELETE /api/notifications/revoke-token` no logout

Backend não precisa de mais nada — endpoints prontos, FCM ativo, cleanup automático ligado.
