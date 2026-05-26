# Prompt para o Claude do backend na VPS — Fase 3 push notifications

> Colar inteiro. O Claude do backend roda em `/home/ubuntu/lumeon` com restrições da
> seção 0. Versão da VPS é a fonte de verdade (mais à frente que `C:/Lumeon-web/lumeon`).

---

## 0. Restrições invioláveis

- NUNCA tocar em `/home/ubuntu/lumeon-a/` ou `/home/ubuntu/lumeon-b/` diretamente — são slots de deploy, sincronizados pelo `build.sh`.
- NUNCA rodar sem CONFIRMAÇÃO EXPLÍCITA do operador: `npm install`, `npx prisma db push`, `prisma migrate`, `fuser -k`, `nohup npm start`, `./build.sh`, `sudo systemctl`, `sudo nginx`, `git add/commit/push/checkout/reset`, `pm2`.
- NUNCA commitar nada (regra geral da VPS).
- NUNCA rodar `npm run db:seed` (sobrescreveria dados).
- NÃO tocar nos ~50 arquivos pré-existentes em estado dirty (`middleware.ts`, várias rotas finance/onboarding/admin). Exceção AUTORIZADA AGORA: `prisma/schema.prisma` (já está `M` e vai receber as additions desta fase).
- Comandos read-only (`cat`, `grep`, `ls`, `md5sum`, `wc`) podem rodar sem cerimônia.

## 1. Contexto descoberto pelo operador (assumir como verdade)

Estado VPS hoje:

- Slot ativo: `lumeon-a` (porta 3000). `lumeon-b` é standby. `.active-port` = `3000`.
- Sem PM2, sem systemd unit dedicada — `npm start` rodando em `session-90706.scope` (sessão SSH abandonada). Restart canônico = `./build.sh` (rsync MAIN→standby, build, sobe na 3001, troca nginx, mata 3000). Zero downtime.
- `.env` é IDÊNTICO em MAIN + A + B (rsync do `build.sh` propaga; `.env` NÃO está nos excludes do rsync). MD5 atual: `007209dfd8e9d60cc29c1a93f3847cfa`, 67 linhas. Sem nenhuma var `FIREBASE_*`.
- DB é Supabase pooler transaction mode: `DATABASE_URL=postgresql://...@aws-1-sa-east-1.pooler.supabase.com:6543/postgres?pgbouncer=true&connection_limit=1&pool_timeout=10`. Cuidado: connection_limit=1 — evitar queries paralelas longas.
- Schema VPS: 2230 linhas (`bd197492fa61e9d70c8d715b149469e1`). `model InAppNotification` existe (linha 1710), `model Settings` existe (linha 268) — mas SEM `pushEnabled`, SEM `model DeviceToken`. Schema está dirty (`M prisma/schema.prisma`) há dias por mudanças de IAP autorizadas — esta fase vai adicionar mais coisas no mesmo arquivo dirty.
- `src/lib/push.ts` NÃO existe. `src/app/api/notifications/register-token/` e `revoke-token/` NÃO existem. `src/lib/in-app-notifications.ts` existe mas sem plug de push.
- `firebase-admin` NÃO está em `package.json` (Fase 3 vai adicionar).
- Service account JSON: o operador subiu via scp para `/home/ubuntu/lumeon/.secrets/firebase-admin.json`. Confirmar com `ls -la /home/ubuntu/lumeon/.secrets/firebase-admin.json`. Se não existir, PARAR e perguntar ao operador.

Por que esta fase: o app Flutter (rewrite-vertical-slice) vai mandar device tokens via `POST /api/notifications/register-token` na Fase 4. Hoje endpoint não existe e o backend não tem FCM. Tudo que segue é preparar o backend para receber esses tokens e disparar push automaticamente quando `createNotification` for chamado (5+ call sites já existentes — não vão precisar de edit).

## 2. Deep Discovery obrigatório (read-only — fazer antes de qualquer edit)

```
cd /home/ubuntu/lumeon
ls -la .secrets/firebase-admin.json
git status --short | head
grep -nE '^model DeviceToken|pushEnabled' prisma/schema.prisma   # confirmar AUSENTES
grep -nE '^model Settings|^model InAppNotification' prisma/schema.prisma  # confirmar PRESENTES (linhas 268 e 1710)
awk '/^model Settings /,/^}/' prisma/schema.prisma | head -80    # entender shape do Settings atual
ls src/lib/in-app-notifications.ts
cat src/lib/in-app-notifications.ts                              # base sem plug de push (confere abaixo)
ls src/app/api/notifications/                                     # confirmar AUSÊNCIA de register-token e revoke-token
grep -rln 'createNotification' src/ | head                       # call sites que ganharão push automaticamente
grep -c firebase-admin package.json                              # deve dar 0
grep -c FIREBASE .env                                             # deve dar 0 (ou só placeholder em .env.example)
node --version                                                    # esperado >= v18 (na VPS é v22.19.0)
```

Conteúdo esperado do `src/lib/in-app-notifications.ts` ATUAL na VPS (847 bytes):

```ts
import { prisma } from "@/lib/db";

const ICON_MAP: Record<string, string> = {
  friend_request: "user-plus",
  friend_accepted: "user-check",
  level_up: "trophy",
  badge_unlocked: "award",
  streak_milestone: "flame",
  perfect_day: "sparkles",
};

interface CreateNotificationParams {
  userId: string;
  actorId?: string;
  type: string;
  title: string;
  body: string;
  icon?: string;
  actionUrl?: string;
  metadata?: Record<string, unknown>;
}

export async function createNotification({
  userId,
  actorId,
  type,
  title,
  body,
  icon,
  actionUrl,
  metadata,
}: CreateNotificationParams) {
  return prisma.inAppNotification.create({
    data: {
      userId,
      actorId,
      type,
      title,
      body,
      icon: icon ?? ICON_MAP[type] ?? "bell",
      actionUrl,
      metadata: metadata ?? undefined,
    },
  });
}
```

Se o conteúdo divergir significativamente, PARAR e reportar ao operador.

## 3. Escopo desta sessão (NÃO ultrapassar)

Todas as tarefas abaixo precisam ser feitas em ordem. Operações com `[CONFIRMAR]` exigem aprovação explícita do operador antes de executar.

### 3.1 Adicionar `pushEnabled` ao `model Settings` no schema

Inserir uma única linha no bloco `model Settings { ... }` (ao final, antes do `user User @relation...`), usando este formato exato:

```prisma
  // Push notifications (FCM via firebase-admin)
  pushEnabled Boolean @default(true)
```

Default `true` é intencional — usuário desativa explicitamente nas configurações; padrão é receber. Comentário WHY já cobre o por quê do bloco.

### 3.2 Adicionar `model DeviceToken` ao schema

Adicionar ao FINAL do schema (após o último model existente), bloco integral abaixo, sem ajustes:

```prisma
model DeviceToken {
  id         String   @id @default(cuid())
  userId     String
  token      String
  platform   String
  deviceId   String
  createdAt  DateTime @default(now())
  updatedAt  DateTime @updatedAt
  lastSeenAt DateTime @default(now())

  user User @relation(fields: [userId], references: [id], onDelete: Cascade)

  @@unique([userId, deviceId])
  @@index([userId])
  @@index([token])
}
```

### 3.3 Adicionar a relação reversa em `model User`

`model User` provavelmente já tem várias linhas de `@relation`. Adicionar uma nova linha no bloco de relations:

```prisma
  deviceTokens DeviceToken[]
```

Localizar o ponto correto via `grep -n '^model User' prisma/schema.prisma` + leitura do bloco; inserir junto às outras relations 1-N do User (ex.: próximo a `settings`, `inAppNotifications`, etc — manter consistência com a ordenação local).

### 3.4 [CONFIRMAR] `prisma db push` em prod

```
cd /home/ubuntu/lumeon
npx prisma db push --skip-generate
```

Notas:
- SEM `--accept-data-loss`. Se Prisma detectar drift que exija data-loss, **abortar imediatamente** e reportar o output exato ao operador.
- SEM `--force-reset` (jamais).
- `--skip-generate` porque vamos regenerar manualmente em seguida (build.sh roda `npx prisma generate` no standby).
- Esperado: criar coluna `Settings.pushEnabled` (default true em rows existentes) e criar tabela `DeviceToken` com indexes.

Pós-push, validar com query read-only (script abaixo, copiar pra dentro do slot ativo porque o cwd `/tmp/` não resolve `@prisma/client`):

```js
// arquivo: /home/ubuntu/lumeon-a/__check-dt.js  (apagar depois)
const { PrismaClient } = require('@prisma/client');
const p = new PrismaClient();
(async () => {
  try {
    const exists = await p.$queryRawUnsafe("SELECT to_regclass('public.\"DeviceToken\"')::text AS exists");
    console.log('TABLE:', exists);
    const cols = await p.$queryRawUnsafe("SELECT column_name, data_type FROM information_schema.columns WHERE table_name='DeviceToken' ORDER BY ordinal_position");
    console.table(cols);
    const idx = await p.$queryRawUnsafe("SELECT indexname FROM pg_indexes WHERE tablename='DeviceToken'");
    console.table(idx);
    const set = await p.$queryRawUnsafe("SELECT column_name FROM information_schema.columns WHERE table_name='Settings' AND column_name='pushEnabled'");
    console.log('Settings.pushEnabled:', set);
  } catch (e) { console.error('ERR:', e.message); }
  finally { await p.$disconnect(); }
})();
```

Cast `::text` no `to_regclass` é obrigatório — sem ele Prisma quebra com "Failed to deserialize column of type 'regclass'".

Execução:
```
cp /home/ubuntu/lumeon-a/__check-dt.js /tmp/__bak 2>/dev/null
# (criar o arquivo via heredoc/echo) → cd /home/ubuntu/lumeon-a && node __check-dt.js
rm -f /home/ubuntu/lumeon-a/__check-dt.js
```

Verificações pós-validação:
- `TABLE` retorna `{ exists: 'DeviceToken' }` (não null).
- Colunas batem com o schema (8 colunas: id, userId, token, platform, deviceId, createdAt, updatedAt, lastSeenAt).
- Indexes incluem o PK, o unique (`DeviceToken_userId_deviceId_key`), e os `@@index` em userId e token.
- `Settings.pushEnabled` listada como `boolean`.

### 3.5 Criar `src/lib/push.ts`

Arquivo novo, conteúdo INTEGRAL abaixo (não omitir nada, sem ajustes):

```ts
import admin from "firebase-admin";
import { prisma } from "@/lib/db";

// Lazy singleton — em dev sem FIREBASE_SERVICE_ACCOUNT_JSON setado, getAdminApp()
// devolve null e sendPushToUser vira no-op (não derruba o build local).
let cachedApp: admin.app.App | null | undefined;

function getAdminApp(): admin.app.App | null {
  if (cachedApp !== undefined) return cachedApp;

  const raw = process.env.FIREBASE_SERVICE_ACCOUNT_JSON;
  if (!raw) {
    console.warn("[push] FIREBASE_SERVICE_ACCOUNT_JSON ausente — push desativado");
    cachedApp = null;
    return null;
  }

  try {
    const credentials = JSON.parse(raw);
    cachedApp = admin.apps.length
      ? admin.app()
      : admin.initializeApp({ credential: admin.credential.cert(credentials) });
    return cachedApp;
  } catch (err) {
    console.error("[push] Falha ao inicializar firebase-admin:", err);
    cachedApp = null;
    return null;
  }
}

export interface PushPayload {
  title: string;
  body: string;
  data: Record<string, string>;
}

export async function sendPushToUser(userId: string, payload: PushPayload): Promise<void> {
  const app = getAdminApp();
  if (!app) return;

  const tokens = await prisma.deviceToken.findMany({
    where: { userId },
    select: { token: true, deviceId: true },
  });
  if (tokens.length === 0) return;

  const message: admin.messaging.MulticastMessage = {
    tokens: tokens.map((t) => t.token),
    notification: { title: payload.title, body: payload.body },
    data: payload.data,
    apns: { payload: { aps: { sound: "default" } } },
    android: { priority: "high" },
  };

  const res = await admin.messaging().sendEachForMulticast(message);

  // Cleanup automático: FCM marca tokens inválidos quando o app foi desinstalado
  // ou o token rotacionou. Sem isso, a base acumula tokens mortos infinitamente
  // e cada push gasta quota em destinos que nunca recebem.
  const deadDeviceIds: string[] = [];
  res.responses.forEach((r, i) => {
    if (r.success) return;
    const code = r.error?.code;
    if (
      code === "messaging/registration-token-not-registered" ||
      code === "messaging/invalid-argument" ||
      code === "messaging/invalid-registration-token"
    ) {
      deadDeviceIds.push(tokens[i].deviceId);
    }
  });

  if (deadDeviceIds.length > 0) {
    await prisma.deviceToken.deleteMany({
      where: { userId, deviceId: { in: deadDeviceIds } },
    });
  }
}
```

### 3.6 Criar `src/app/api/notifications/register-token/route.ts`

Diretório novo `src/app/api/notifications/register-token/`, arquivo `route.ts`, conteúdo INTEGRAL:

```ts
import { NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import { prisma } from "@/lib/db";

const ALLOWED_PLATFORMS = new Set(["ios", "android"]);

export async function POST(req: Request) {
  const session = await auth();
  if (!session?.user?.id) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const userId = session.user.id;

  let body: { token?: unknown; platform?: unknown; deviceId?: unknown };
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "Body inválido" }, { status: 400 });
  }

  const token = typeof body.token === "string" ? body.token.trim() : "";
  const platform = typeof body.platform === "string" ? body.platform : "";
  const deviceId = typeof body.deviceId === "string" ? body.deviceId.trim() : "";

  if (!token || !deviceId || !ALLOWED_PLATFORMS.has(platform)) {
    return NextResponse.json(
      { error: "Campos obrigatórios: token, platform (ios|android), deviceId" },
      { status: 400 }
    );
  }

  await prisma.deviceToken.upsert({
    where: { userId_deviceId: { userId, deviceId } },
    create: { userId, deviceId, token, platform },
    update: { token, platform, lastSeenAt: new Date() },
  });

  return NextResponse.json({ success: true });
}
```

### 3.7 Criar `src/app/api/notifications/revoke-token/route.ts`

Diretório novo `src/app/api/notifications/revoke-token/`, arquivo `route.ts`, conteúdo INTEGRAL:

```ts
import { NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import { prisma } from "@/lib/db";

export async function DELETE(req: Request) {
  const session = await auth();
  if (!session?.user?.id) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const userId = session.user.id;

  let body: { deviceId?: unknown };
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "Body inválido" }, { status: 400 });
  }

  const deviceId = typeof body.deviceId === "string" ? body.deviceId.trim() : "";
  if (!deviceId) {
    return NextResponse.json({ error: "Campo obrigatório: deviceId" }, { status: 400 });
  }

  await prisma.deviceToken.deleteMany({ where: { userId, deviceId } });

  return NextResponse.json({ success: true });
}
```

### 3.8 Atualizar `src/lib/in-app-notifications.ts` para disparar push

REESCREVER o arquivo (atualmente 847 bytes, sem plug de push) para o conteúdo INTEGRAL abaixo. Mantém a interface pública compatível com os call sites existentes (`createNotification` continua aceitando os mesmos params; `actionUrl` aceita `null` agora, que é superset de `string | undefined`):

```ts
import { prisma } from "@/lib/db";
import { sendPushToUser } from "@/lib/push";

const ICON_MAP: Record<string, string> = {
  friend_request: "user-plus",
  friend_accepted: "user-check",
  level_up: "trophy",
  badge_unlocked: "award",
  streak_milestone: "flame",
  perfect_day: "sparkles",
};

interface CreateNotificationParams {
  userId: string;
  actorId?: string;
  type: string;
  title: string;
  body: string;
  icon?: string;
  actionUrl?: string | null;
  metadata?: Record<string, unknown>;
}

export async function createNotification({
  userId,
  actorId,
  type,
  title,
  body,
  icon,
  actionUrl,
  metadata,
}: CreateNotificationParams) {
  const created = await prisma.inAppNotification.create({
    data: {
      userId,
      actorId,
      type,
      title,
      body,
      icon: icon ?? ICON_MAP[type] ?? "bell",
      actionUrl: actionUrl ?? undefined,
      metadata: metadata ?? undefined,
    },
  });

  // Dispatch de push fire-and-forget. Settings pode não existir (usuários antigos);
  // nesse caso o default é enviar — mesma semântica do default true da coluna.
  void (async () => {
    const settings = await prisma.settings.findUnique({
      where: { userId },
      select: { pushEnabled: true },
    });
    if (settings && settings.pushEnabled === false) return;

    // FCM `data` só aceita string em todos os valores — achatamos via String().
    const flatMetadata = metadata
      ? Object.fromEntries(
          Object.entries(metadata).map(([k, v]) => [k, v == null ? "" : String(v)])
        )
      : {};

    await sendPushToUser(userId, {
      title,
      body,
      data: {
        type,
        actionUrl: actionUrl ?? "",
        notifId: created.id,
        ...flatMetadata,
      },
    });
  })().catch(() => {});

  return created;
}
```

### 3.9 [CONFIRMAR] `npm install firebase-admin`

```
cd /home/ubuntu/lumeon
npm install firebase-admin
```

- Versão alvo: latest estável (~13.x; Node v22.19.0 OK).
- Adiciona ~50MB em `node_modules` (peer SDK do Google).
- Atualiza `package.json` e `package-lock.json` — os dois ficarão `M` no git status, esperado.

### 3.10 Build check TypeScript

```
cd /home/ubuntu/lumeon
npx tsc --noEmit
```

Deve passar limpo. Caso surja erro novo em arquivos NÃO tocados nesta fase, reportar ao operador antes de qualquer correção (são os ~50 arquivos pré-existentes dirty que podem ter erros próprios).

### 3.11 Setar `FIREBASE_SERVICE_ACCOUNT_JSON` no `.env`

Construir o valor one-line a partir do arquivo `.secrets/firebase-admin.json`:

```
ONELINE=$(python3 -c "import json,sys; print(json.dumps(json.load(open('/home/ubuntu/lumeon/.secrets/firebase-admin.json'))))")
```

(Se `jq` estiver disponível: `ONELINE=$(jq -c . /home/ubuntu/lumeon/.secrets/firebase-admin.json)`.)

Adicionar ao FINAL de `/home/ubuntu/lumeon/.env`, em uma única linha, COM aspas simples envolvendo o JSON (evita expansão de `$` em chaves):

```
FIREBASE_SERVICE_ACCOUNT_JSON='<ONELINE>'
```

Não substituir nenhuma var existente. Depois, copiar `.env` para os dois slots manualmente (build.sh propaga depois também, mas precisamos garantir agora):

```
cp /home/ubuntu/lumeon/.env /home/ubuntu/lumeon-a/.env
cp /home/ubuntu/lumeon/.env /home/ubuntu/lumeon-b/.env
md5sum /home/ubuntu/lumeon/.env /home/ubuntu/lumeon-a/.env /home/ubuntu/lumeon-b/.env
```

Os 3 MD5 devem ser idênticos. Confirmar que o novo MD5 difere do anterior (`007209dfd8e9d60cc29c1a93f3847cfa`).

### 3.12 [CONFIRMAR] Restart blue/green via `./build.sh`

Por que `build.sh` e não restart manual:
- `package.json` mudou → `node_modules` precisa sincronizar nos slots (o `build.sh` faz isso comparando hash).
- `src/` mudou → Next.js precisa rebuildar `.next`.
- `build.sh` faz tudo zero-downtime; restart manual via `fuser -k 3000` + `nohup npm start` requer copiar manualmente `node_modules/firebase-admin` + transitivas pro slot ativo, e tem 5-10s de downtime. Não vale.

```
cd /home/ubuntu/lumeon
./build.sh
```

Comportamento esperado:
- Identifica ativo=lumeon-a (3000), standby=lumeon-b (3001).
- Rsync MAIN → lumeon-b (inclui `.env` novo, `prisma/schema.prisma` novo, sources novos).
- Detecta hash de `package.json` mudou → rsync `node_modules` MAIN → lumeon-b.
- `npx prisma generate` em lumeon-b (regenera client com `DeviceToken`).
- `nice -n 15 npx next build --webpack` em lumeon-b (~5-10min, ~6-8GB RAM).
- Sobe lumeon-b na 3001, aguarda até 60s.
- Troca nginx para 3001 (static alias também).
- Mata processo da 3000.
- Atualiza `.active-port` para `3001`.

Se o build falhar:
- Trap `_ensure_active_up` garante que o processo da 3000 (lumeon-a, slot ativo original) continue no ar.
- O operador escala via `/tmp/lumeon-standby.log`.

### 3.13 Validação pós-restart

```
cat /home/ubuntu/lumeon/.active-port   # esperado: 3001
curl -sI http://localhost:3001/        # esperado: HTTP/1.1 200 ou 3xx
curl -sI https://lumeonapp.com/        # esperado: HTTP/2 200 ou 3xx (via nginx + CF)
tail -200 /tmp/lumeon-standby.log
```

Procurar nos logs:
- NÃO deve aparecer: `[push] FIREBASE_SERVICE_ACCOUNT_JSON ausente — push desativado`.
- NÃO deve aparecer: `[push] Falha ao inicializar firebase-admin`.
- Pode aparecer: `Ready in XXXms` ou similar do Next.js start.
- A linha de warn do firebase só apareceria quando `getAdminApp()` for chamado pela primeira vez. Ele é lazy. Para forçar o init e validar agora, rodar o script abaixo (read-only, não envia push):

```js
// arquivo: /home/ubuntu/lumeon-b/__check-fb.js  (apagar depois)
// Note: rodar no slot ATUAL ativo após o restart (lumeon-b).
process.env.PATH = process.env.PATH; // noop, garante env carregado
(async () => {
  try {
    // dotenv-like: ler .env do slot
    require('dotenv').config({ path: '/home/ubuntu/lumeon-b/.env' });
  } catch (_) {
    // sem dotenv instalado — esperado, Next carrega .env por conta própria.
    // Lemos manualmente:
    const fs = require('fs');
    const env = fs.readFileSync('/home/ubuntu/lumeon-b/.env', 'utf8');
    for (const line of env.split('\n')) {
      const m = line.match(/^([A-Z_][A-Z0-9_]*)='?(.*?)'?$/);
      if (m) process.env[m[1]] = m[2];
    }
  }
  const admin = require('firebase-admin');
  const raw = process.env.FIREBASE_SERVICE_ACCOUNT_JSON;
  if (!raw) { console.error('FAIL: env ausente'); process.exit(2); }
  try {
    const creds = JSON.parse(raw);
    const app = admin.apps.length ? admin.app() : admin.initializeApp({ credential: admin.credential.cert(creds) });
    console.log('OK: firebase-admin init com project_id:', creds.project_id);
    console.log('app.name:', app.name);
  } catch (e) {
    console.error('FAIL: init throw:', e.message);
    process.exit(3);
  }
})();
```

Execução:
```
cd /home/ubuntu/lumeon-b && node __check-fb.js
rm -f /home/ubuntu/lumeon-b/__check-fb.js
```

Esperado: `OK: firebase-admin init com project_id: lumeon-13731` + `app.name: [DEFAULT]`.

### 3.14 NÃO FAZER

- Não criar endpoint admin de teste (`/api/admin/push-test` é polimento opcional, fora desta fase).
- Não disparar push de teste end-to-end (cliente Flutter ainda não envia token — Fase 4).
- Não rodar `npm run db:seed`.
- Não editar nenhum dos ~50 arquivos pré-existentes dirty (exceção autorizada apenas: `prisma/schema.prisma`).
- Não commitar nada.
- Não tocar no Flutter (este Claude é só backend).

## 4. Checklist final (todos OBRIGATÓRIOS antes de marcar concluído)

- [ ] `grep -c '^model DeviceToken' /home/ubuntu/lumeon/prisma/schema.prisma` retorna `1`
- [ ] `grep -c 'pushEnabled' /home/ubuntu/lumeon/prisma/schema.prisma` retorna `>= 2` (linha da coluna + linha da relação reversa do User não conta — só a coluna)
- [ ] `to_regclass('public."DeviceToken"')` retorna não-null no Supabase
- [ ] `information_schema.columns` lista `Settings.pushEnabled` como `boolean`
- [ ] `grep firebase-admin /home/ubuntu/lumeon/package.json` retorna match
- [ ] `npx tsc --noEmit` saiu com exit 0
- [ ] `ls src/lib/push.ts src/app/api/notifications/register-token/route.ts src/app/api/notifications/revoke-token/route.ts` lista os 3
- [ ] `grep -c sendPushToUser src/lib/in-app-notifications.ts` retorna `>= 1`
- [ ] `grep -c FIREBASE_SERVICE_ACCOUNT_JSON /home/ubuntu/lumeon/.env` retorna `1`
- [ ] `md5sum` dos 3 `.env` (MAIN, A, B) é idêntico e DIFERENTE de `007209dfd8e9d60cc29c1a93f3847cfa`
- [ ] `cat /home/ubuntu/lumeon/.active-port` retorna `3001` (rotação ocorreu)
- [ ] `curl -sI http://localhost:3001/` retorna 2xx ou 3xx
- [ ] `curl -sI https://lumeonapp.com/` retorna 2xx ou 3xx
- [ ] Script `__check-fb.js` rodado no slot ativo pós-restart logou `OK: firebase-admin init com project_id: lumeon-13731`
- [ ] Logs do server pós-restart NÃO contêm `[push] FIREBASE_SERVICE_ACCOUNT_JSON ausente`

## 5. Saída esperada

Criar `/home/ubuntu/lumeon/PUSH_PHASE3_DONE.md` (padrão da casa) com:

- Resumo das mudanças (1 parágrafo)
- Tabela: arquivo / antes / depois (md5 ou hash curto):
  - `prisma/schema.prisma` (antes `bd197492fa61e9d70c8d715b149469e1` / depois `<novo>`)
  - `.env` (antes `007209dfd8e9d60cc29c1a93f3847cfa` / depois `<novo>`)
  - `package.json` (antes / depois)
  - `src/lib/push.ts` (novo, sha256)
  - `src/app/api/notifications/register-token/route.ts` (novo, sha256)
  - `src/app/api/notifications/revoke-token/route.ts` (novo, sha256)
  - `src/lib/in-app-notifications.ts` (antes / depois)
- Lista de comandos efetivamente executados com confirmação do operador (timestamp + exit code)
- Output do `__check-dt.js` e `__check-fb.js`
- Resultado de cada item do checklist (✅/❌)
- Próximo: Fase 4 — Flutter iOS nativo + Firebase init + bugfixes `getToken`/`deviceId`. Operador roda em outra sessão no Windows local (`C:/lumeon_flutter`).

## 6. Resumo dos pontos de confirmação obrigatórios

1. Antes de `npx prisma db push --skip-generate` (cria tabela em prod).
2. Antes de `npm install firebase-admin` (modifica package.json + lock + node_modules).
3. Antes de `./build.sh` (rebuild + restart blue/green, ~10min, consome CPU/RAM).

Pause sempre nesses 3 pontos. Se qualquer um falhar, abortar e reportar — não tentar correções autônomas em prod.
