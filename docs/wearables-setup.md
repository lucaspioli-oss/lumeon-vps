# Wearables (Whoop + Polar) — setup e operação

Guia do que precisa existir **fora do código** para a integração funcionar: contas de
desenvolvedor, variáveis de ambiente, webhooks e crons.

## 1. Whoop — `developer.whoop.com`

Registro é self-service. Criar o app e anotar client id/secret.

| Campo | Valor |
|---|---|
| Redirect URI | `https://lumeonapp.com/api/whoop/callback` |
| Scopes | `offline read:profile read:recovery read:sleep read:cycles read:workout` |
| Webhook URL | `https://lumeonapp.com/api/whoop/webhook` |
| Webhook payload version | **v2** (ids em UUID) |

⚠️ O scope `offline` não é opcional: sem ele a resposta vem sem refresh token e a
conexão morre em uma hora, com o usuário achando que segue conectado.

⚠️ O Whoop **rotaciona o refresh token a cada renovação**. Isso já está tratado num
lugar só (`src/server/wearables/tokens.ts`) — não replicar renovação em outro ponto.

## 2. Polar — `admin.polaraccesslink.com`

Registro também é self-service. Criar o client e anotar id/secret.

| Campo | Valor |
|---|---|
| Redirect URI | `https://lumeonapp.com/api/polar/callback` |
| Scope | `accesslink.read_all` |

O webhook do Polar é criado **por API**, uma vez, e o segredo aparece **uma única vez**
na resposta. Guardar imediatamente em `POLAR_WEBHOOK_SECRET`:

```bash
curl -X POST https://www.polaraccesslink.com/v3/webhooks \
  -u "$POLAR_CLIENT_ID:$POLAR_CLIENT_SECRET" \
  -H "Content-Type: application/json" \
  -d '{"events":["EXERCISE","SLEEP"],"url":"https://lumeonapp.com/api/polar/webhook"}'
# → { "data": { "id": "...", "signature_secret_key": "GUARDAR ISTO" } }
```

Na criação, o Polar manda um `PING` para a URL e só cria o webhook se a resposta for
200 — a rota já responde 200 ao `PING` antes de qualquer validação de conteúdo.

## 3. Variáveis de ambiente

No `.env` da raiz (fonte única), **antes do build**, para existirem nos dois slots:

```bash
WHOOP_CLIENT_ID=
WHOOP_CLIENT_SECRET=
POLAR_CLIENT_ID=
POLAR_CLIENT_SECRET=
POLAR_WEBHOOK_SECRET=
```

O segredo de assinatura do webhook do Whoop é o próprio `WHOOP_CLIENT_SECRET`.

Se as envs faltarem, `/api/{marca}/connect` responde **503** e o card não leva o
usuário para uma URL de autorização quebrada.

## 4. Banco

As tabelas novas (`WearableIntegration`, `DailySignal`) e as colunas novas em
`CardioSession` são **aditivas**. O deploy não roda `db push` sozinho:

```bash
# 1) gerar o SQL a partir do estado real do banco
npx prisma migrate diff \
  --from-url "$DATABASE_URL" \
  --to-schema-datamodel prisma/schema.prisma \
  --script > /tmp/wearables.sql

# 2) conferir (só CREATE TABLE / ALTER TABLE ADD / CREATE INDEX)
cat /tmp/wearables.sql

# 3) aplicar em transação única
psql "$DATABASE_URL" --single-transaction -f /tmp/wearables.sql
```

Backfill único do `externalId` das sessões antigas do Strava (o campo antigo continua
populado em paralelo):

```sql
UPDATE "CardioSession"
   SET "externalId" = "stravaActivityId"
 WHERE source = 'strava' AND "externalId" IS NULL AND "stravaActivityId" IS NOT NULL;
```

## 5. Crons (crontab do root — que roda em **BRT**, não UTC)

```cron
# Camada de sinais: fecha o dia do lado Lumeon (idempotente, de hora em hora)
0 * * * * SECRET=$(grep '^CRON_SECRET=' /home/ubuntu/lumeon/.env | cut -d= -f2); curl -fsS --max-time 280 -H "Authorization: Bearer $SECRET" https://lumeonapp.com/api/cron/daily-signals >> /var/log/lumeon-signals.log 2>&1

# Wearables: reconciliação curta a cada 6h (webhook perdido acontece)
10 */6 * * * SECRET=$(grep '^CRON_SECRET=' /home/ubuntu/lumeon/.env | cut -d= -f2); curl -fsS --max-time 280 -H "Authorization: Bearer $SECRET" "https://lumeonapp.com/api/cron/wearables-reconcile?days=3" >> /var/log/lumeon-wearables.log 2>&1

# Wearables: varredura profunda 1×/dia
40 4 * * * SECRET=$(grep '^CRON_SECRET=' /home/ubuntu/lumeon/.env | cut -d= -f2); curl -fsS --max-time 280 -H "Authorization: Bearer $SECRET" "https://lumeonapp.com/api/cron/wearables-reconcile?days=14" >> /var/log/lumeon-wearables.log 2>&1
```

⚠️ `VAR=$(...) curl "$VAR"` na mesma linha manda o header **vazio** (401 calado) — daí
o `;` separando a atribuição do `curl`.

Backfill único dos ~90 dias de histórico que já existem no banco, depois do deploy:

```bash
SECRET=$(grep '^CRON_SECRET=' /home/ubuntu/lumeon/.env | cut -d= -f2)
curl -fsS --max-time 900 -H "Authorization: Bearer $SECRET" \
  "https://lumeonapp.com/api/cron/daily-signals?days=90"
```

## 6. Verificação

```bash
# Sinais aterrissando, por sinal e por fonte
psql "$DATABASE_URL" -c \
  'SELECT signal, source, count(*), min(date), max(date) FROM "DailySignal" GROUP BY 1,2 ORDER BY 1,2;'

# Correlações de um usuário (só estatística)
curl -s -b cookies.txt 'https://lumeonapp.com/api/signals/correlations?days=90' | jq

# Regressão obrigatória: conta SEM wearable tem que devolver a análise completa,
# com correlacaoDestaque = null e sem erro
curl -s -b cookies.txt -X POST 'https://lumeonapp.com/api/month/ai-insights?year=2026&month=7' | jq '.analysis.correlacaoDestaque'
```

## 7. Nota sobre o Strava

A integração nativa do Strava foi retirada (passaram a cobrar pela criação do app) e as
credenciais não existem mais no ambiente. O código segue no repo como referência de
contrato; o card só aparece na web se `STRAVA_CLIENT_ID` voltar a existir, ou para quem
já estiver conectado (para poder desconectar).
