# WhatsApp — Meta Cloud API (oficial)

Migração Baileys → Cloud API iniciada em 31/jul/2026, após o número ser banido em
5/jul e 24/jul (notificação em massa unidirecional via cliente não-oficial).
**Concluída em 07/ago/2026** — até essa data só a ENTRADA era Cloud: o webhook
recebia, o bot formulava a resposta e o envio morria em `WhatsApp not connected`,
porque `src/lib/whatsapp.ts` ainda era o Baileys e nenhum consumidor apontava
para o módulo novo.

## Arquitetura

- `src/lib/whatsapp-cloud.ts` — implementação real da Cloud API (Graph API).
- `src/lib/whatsapp.ts` — **fachada**: `export * from "@/lib/whatsapp-cloud"`.
  Existe para que os ~16 consumidores (engine, bot, rotas, broadcast) sigam
  importando `@/lib/whatsapp` sem alteração. Não tem lógica própria.
- `legacy/whatsapp-baileys/whatsapp.ts` — o transporte Baileys, **preservado e
  inativo**: fora de `src/`, listado no `exclude` do `tsconfig.json`, sem nenhum
  import apontando para ele. Não compila, não entra no bundle, não roda. Para
  restaurar, basta movê-lo de volta para `src/lib/`.
  A única export que ele tinha e a Cloud não tem é `assertSessionForJid`
  (sessão de criptografia do Baileys) — nenhum arquivo do projeto a usava.
- `src/instrumentation.ts` — **não** conecta WhatsApp no boot. O auto-reconnect
  que procurava `whatsapp-session/creds.json` foi removido em 07/ago: na Cloud
  API não há socket a levantar, e um `creds.json` sobrevivente num slot faria o
  Baileys tentar conectar — o caminho dos bans de julho.
- `src/app/api/whatsapp/webhook/route.ts` — inbound. Converte o payload da Meta
  para o shape `proto.IWebMessageInfo` (`mapCloudMessageToBaileys`) e chama o
  `whatsapp-bot` **sem nenhuma mudança no bot**. Media (áudio/foto) viaja como
  `url: "cloud:<media_id>"` dentro da mensagem; `downloadAudio`/`downloadImage`
  resolvem via Graph API.
- A política de outbound (`WHATSAPP_OUTBOUND_MODE` + kinds `reply` /
  `operational` / `proactive`) foi mantida — ela espelha as regras da Meta.
- Obsoletos (dormentes, não removidos): `whatsapp-pool.ts`, leader lock
  (`whatsapp-leader.ts` — o webhook chega só na instância ativa via nginx),
  warm-up ramp, QR/sessão, `whatsapp-connect.ts`.

## Env (.env na VPS)

| Var | O quê |
|---|---|
| `WHATSAPP_CLOUD_TOKEN` | Token de acesso. Dev: token temporário (24h) do API Setup. Prod: token de system user (sem expiração). |
| `WHATSAPP_PHONE_NUMBER_ID` | ID do número (teste ou produção) — tela API Setup. |
| `WHATSAPP_WEBHOOK_VERIFY_TOKEN` | String que NÓS escolhemos; usada no handshake GET do webhook. |
| `WHATSAPP_APP_SECRET` | App Secret (app Meta → Configurações → Básico). Valida assinatura dos POSTs. |
| `WHATSAPP_GRAPH_VERSION` | Opcional, default `v23.0`. |
| `WHATSAPP_OUTBOUND_MODE` | `all` \| `replies-only` (default) \| `off`. |

## Configurar o webhook no painel Meta (uma vez, após deploy)

1. App Meta → WhatsApp → **Configuration** (Configuração).
2. Callback URL: `https://lumeonapp.com/api/whatsapp/webhook`
   Verify token: o valor de `WHATSAPP_WEBHOOK_VERIFY_TOKEN`.
3. Salvar (a Meta faz o GET de handshake — precisa do deploy no ar ANTES).
4. Em **Webhook fields**, assinar **`messages`**.

## Regras da Meta que passam a valer

- **Janela de 24h**: depois que o usuário manda mensagem, 24h de texto livre e
  grátis (categoria service). É o caminho do bot Lu — nada muda.
- **Fora da janela**: só template aprovado. Texto livre falha com `131047`
  (aparece no log do webhook como delivery failed / no erro do envio).
- **Fase 2 (templates)** — pendente: criar no WhatsApp Manager e plugar:
  - `lumeon_otp` (categoria *authentication*) → verify-phone para usuário que
    nunca falou com o número.
  - `lumeon_reminder` (categoria *utility*, body com `{{1}}`) → lembretes do
    notification-engine fora da janela (usar `sendTemplateMessage`).
  - Só depois disso faz sentido `WHATSAPP_OUTBOUND_MODE=all`.

## Teste (número de teste da Meta)

1. Env com token temporário + phone number id de TESTE; deploy.
2. Seu celular precisa estar na lista de destinatários de teste do app.
3. Mande "oi" do celular pro número de teste → webhook → bot Lu responde
   (mandar primeiro também abre a janela de 24h para o OTP/testes de envio).
4. Envio manual: `POST /api/internal/wa-send` (rota interna existente).

## Produção — estado em 07/ago/2026

Número em produção: **+55 11 93212-1971** (`status: CONNECTED`, `account_mode:
LIVE`). WABA `APPROVED`, empresa `verified`, token de System User sem expiração.

| Passo | Estado |
|---|---|
| Número real registrado (API Setup) | feito |
| Token permanente de System User | feito (`whatsapp_business_messaging` + `_management`) |
| `WHATSAPP_PHONE_NUMBER_ID` do número real | feito |
| Verificação da empresa (Security Center) | feito |
| Callback URL no painel (App → WhatsApp → Configuration) | feito |
| WABA inscrita no app (`POST /{waba_id}/subscribed_apps`) | feito |
| Campo `messages` assinado (`POST /{app_id}/subscriptions`) | feito |
| Foto e descrição do perfil (`whatsapp_business_profile`) | feito |
| Nome de exibição "Lumeon" | `PENDING_REVIEW` na Meta |
| Templates da fase 2 | **pendente** |

**Atenção — dois passos separados no webhook.** Salvar a Callback URL no painel
registra o endpoint no APP, mas não entrega nada: a WABA precisa ser inscrita no
app E o campo `messages` precisa ser assinado. Diagnóstico rápido:

```
GET /{waba_id}/subscribed_apps          # vazio = a Meta não entrega nada
GET /{app_id}/subscriptions             # fields[] vazio = idem
    ?access_token={app_id}|{app_secret}
```

### Custo

Resposta dentro da janela de 24h é categoria *service* — **grátis**. O que se
paga é template. Com `WHATSAPP_OUTBOUND_MODE=replies-only` (valor atual, e
também o default do código) nenhum envio proativo sai, e `sendTemplateMessage`
hoje não tem call site algum no projeto.
