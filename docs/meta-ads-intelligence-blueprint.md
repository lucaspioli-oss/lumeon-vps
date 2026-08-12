# Blueprint — Inteligência de Ads do Lumeon (Meta Ads Intelligence)

> Documento de execução. Consolida discovery técnico + 5 lentes de design. Pensado para o Lucas ler, decidir e dar o go. Português-BR, denso e específico.

> **PIVÔ DE ESCOPO (24 jun 2026):** O diagnóstico de hook/corpo/CTA é feito **a partir das métricas de funil** (hook rate, curva de retenção de vídeo p25→p100, CTR, conversão pós-clique) — **NÃO** por análise visual/computer-vision do criativo. Decisão do Lucas: "ver através das métricas, não ver o criativo". Isso remove GPT-4o-visão, ffmpeg e frame sampling do plano; a IA fica só como camada de **texto** que interpreta os números em linguagem natural + sugestões. Mais barato, mais robusto, funciona para vídeo e estático.

> **STATUS DE IMPLEMENTAÇÃO (24 jun 2026):** Fase 0 + Fase 1 + diagnóstico por métricas **CODADOS** (typecheck limpo, working tree). Arquivos: `src/lib/fx.ts`, `meta-ads.ts` (throws de moeda removidos), `meta-ads-graph.ts`, `meta-intelligence.ts`, `creative-metrics-diagnosis.ts`, `meta-intelligence-service.ts`, `ad-alerts-engine.ts`; rotas `api/admin/meta-intelligence`, crons `sync-fx` / `sync-meta-intelligence` / `ad-alerts-digest`; página `admin/meta-intelligence/page.tsx` + link no `/admin`; 10 models novos + enum no schema. **PENDENTE (não executado, exige aprovação):** `prisma db push` aditivo na prod, crontab dos 3 crons (@devops), deploy `build.sh`. Opcional não-feito: IA de texto `ai-ad-analysis.ts` (verbalização — o diagnóstico já é determinístico sem ela) e Fases 2-avançada/3.

---

## 1. Visão

Hoje o Lucas abre o Gerenciador de Anúncios todo dia no olho. Este sistema **substitui o olhar manual por um motor automático dentro do `/admin`**: puxa as métricas de campanha → conjunto → anúncio → criativo da Meta, calcula o CAC **real** (cruzando com os pagantes do nosso Postgres, não o CPA inflado do pixel), avalia automaticamente quais anúncios **escalar / manter / cortar**, diagnostica cada anúncio por **hook / corpo / CTA lendo as métricas de funil** (sem olhar o criativo), e dispara **alertas + um resumo diário no WhatsApp**. Fazemos isso **agora** porque a expansão para **espanhol e inglês** exige escalar com inteligência — e a integração Meta atual só puxa o spend agregado e **quebra com qualquer moeda ≠ BRL**, o que travaria a internacionalização no dia 1.

**Princípio-guia (não esquecer):** aquisição já está afinada (CAC ~R$30, trial→pago 91%). O gargalo do negócio é **retenção/ativação no trial** (churn lifetime 72%, 74% param antes da 1ª cobrança). Logo, esta ferramenta serve para **escalar com inteligência** — nunca para inflar um funil que ainda vaza.

---

## 2. Arquitetura em camadas

Estende a integração atual (`meta-ads.ts` + `AdSpend` + `MetaBalanceSnapshot`), **não recria**. O `AdSpend` continua sendo a fonte do `/admin/revenue` (financeiro/CAC/sociedade) e fica **intacto**.

```
                        META GRAPH API v21.0                       POSTGRES INTERNO
                 (campanhas/adsets/ads/criativos/insights)      (User, PlanChangeLog, LpEvent)
                                  │                                        │
        ┌─────────────────────────┴────────────────────────┐             │
        │ 1. INGESTÃO                                        │             │
        │   meta-ads.ts (spend agregado → AdSpend, hoje)     │             │
        │   + meta-ads-graph.ts (fetch puro: cursor/async)   │             │
        │   + meta-intelligence.ts (orquestra upserts)       │             │
        │   + fx.ts (USD/EUR → BRL, cacheado)                │             │
        └─────────────────────────┬────────────────────────┘             │
                                  ▼                                        │
        ┌──────────────────────────────────────────────────┐             │
        │ 2. ARMAZENAMENTO (Prisma, aditivo)                 │             │
        │   MetaCampaign→MetaAdSet→MetaAd→MetaCreative        │             │
        │   MetaInsightDaily (time-series, 1 linha/ent+dia+país)           │
        │   FxRate · MetaCreativeAnalysis · MetaAiInsight · AdAlert        │
        └─────────────────────────┬────────────────────────┘             │
                                  ▼                                        ▼
        ┌──────────────────────────────────────────────────────────────────────┐
        │ 3. ANÁLISE / IA                                                         │
        │   meta-intelligence-service.ts → KPIs, funil, tendência 7d vs 7d        │
        │   ad-alerts-engine.ts → regras determinísticas (escalar/fadiga/CAC/...) │
        │   creative-metrics-diagnosis.ts → hook/corpo/CTA por MÉTRICAS de funil  │
        │     (hook rate, hold/dropout p25-p100, CTR, conv pós-clique) — sem visão │
        │   ai-ad-analysis.ts (GPT-4o-mini TEXTO: interpreta números → ajustes)    │
        │   bridge CAC-REAL: nome campanha/ad ↔ User.attrCampaign/attrContent     │
        └─────────────────────────┬───────────────────────────┬────────────────┘
                                  ▼                            ▼
        ┌──────────────────────────────────┐   ┌──────────────────────────────────┐
        │ 4. DASHBOARD /admin/meta-intelligence │ 5. ALERTAS                       │
        │   KPIs · tabela campanhas/ads ·       │   sendAdminAlert() → WhatsApp     │
        │   Creative Lens · funil · 3 eixos     │   notification-engine → push      │
        │   (idioma / A-B / período)            │   digest diário 08:30 BRT         │
        └──────────────────────────────────┘   └──────────────────────────────────┘
                          ▲
            cache 2-tier admin-revenue-cache (AdminConfig: global 10min / period 1min)

  CRONS (Bearer CRON_SECRET):
   • sync-meta-ads (existe)        — spend agregado → AdSpend
   • sync-meta-intelligence  4/4h  — entidades + insights 7d incremental + snapshot criativo + runAdAlerts()
   • sync-meta-historical    1x/dia — async job 90d (≤2 dos 10 jobs/dia)
   • analyze-meta-ads        1x/dia — jobs de IA (gate dataHash + teto de custo)
   • ad-alerts-digest      08:30    — resumo no WhatsApp do dono
   • sync-fx               1x/dia   — taxas de câmbio (piggyback possível)
```

---

## 3. Modelo de dados

Todos os models são **aditivos** (`prisma db push` aditivo — **nunca** migrate reset/force-reset; regra crítica do projeto). Convenção do projeto: `cuid` id, `createdAt @default(now())` + `updatedAt @updatedAt`, `@@index/@@unique` compostos, `Float` com `Math.round(x*100)/100` no app.

| Model | Papel | Chave / idempotência | Relação com o atual |
|---|---|---|---|
| **MetaCampaign** | Campanha (id = `campaign_id` nativo) | `id` nativo | nova hierarquia |
| **MetaAdSet** | Conjunto (orçamento, targeting JSON) | `id` nativo, `@@index([campaignId])` | filha de Campaign |
| **MetaAd** | Anúncio (mapeia `creative_id`) | `id` nativo | filha de AdSet |
| **MetaCreative** | Criativo: title/body/cta/imageUrl/videoId/thumbnail + `locale` + `contentHash` | `id` nativo, `@@index([locale])` | base da IA |
| **MetaInsightDaily** | Série temporal **única** por `level+entityId+date+country`: spend, spendBrl, impressões, ctr, cpm, conversões (purchase/IC/lead/content_view), funil de vídeo (3s→p25→p50→p75→p100→thruplay), `raw` Json | `@@unique([level,entityId,date,country])` | `level='account',country='ALL'` **bate com** `AdSpend.amountBrl` do mesmo dia |
| **MetaCreativeAnalysis** | Veredito da IA por criativo: scoreHook/Body/Cta, verdict, adjustments, `calibrationNote`, `perfSnapshot`, tokens | `@@index([creativeId,createdAt])`, `analyzedHash` | consumido pelo Creative Lens |
| **MetaCreativeVariation** | Variações cirúrgicas + ideias novas (visualBrief p/ fábrica de criativos) | `@@index([parentCreativeId])`, `status` | v2 |
| **MetaAiInsight** | Cache de análise por entidade: `analysisJson`, `dataHash`, `expiresAt`, custo | `@@unique([scope,entityId])` | só re-roda se `dataHash` mudou |
| **FxRate** | Taxa diária base→BRL | `@@unique([base,quote,date])` | normaliza moeda |
| **AdAlert** | Feed de alertas persistente: ruleId, severity, suggestedAction, evidence Json, status (open/ack/dismissed/auto_resolved), `dismissedUntil` | `@@unique([ruleId,entityId])` | alimenta dashboard + digest |
| **AdSpyAdvertiser / AdSpyAd / AdSpyAdSnapshot / AdSpyAngle** | Espionagem de concorrência (v3, isolado) | `pageId`/`metaAdArchiveId` unique | não toca conta própria |

Enum `AiUsageType`: adicionar `META_ADS_ANALYSIS`, `creative_analysis`, `creative_variation`, `creative_ideas` (o `/admin/costs` já agrega `AiUsageLog`). DDL delegada ao **@data-engineer**; aplicar com `prisma db push` aditivo.

**Por que `AdSpend` continua existindo:** ele é a verdade financeira do painel de receita/sociedade (Lucas 50-50). `MetaInsightDaily` é a verdade **operacional** granular. O sync de account-level pode continuar gravando os dois (reuso de `syncMetaAdsSpend`), e o valor de `account/ALL` deve reconciliar com `AdSpend` no mesmo dia.

---

## 4. Roadmap em fases

### FASE 0 — Fundação multi-moeda (bloqueante, **G de impacto / P de esforço**)
**Objetivo:** consertar o que **trava a expansão ES/EN no dia 1** antes de qualquer feature nova.
- Remover os **2 throws** de `meta-ads.ts` (linhas **68-69** e **103-104** — confirmados no arquivo: `Conta retornou moeda ${...}, esperado BRL`). Trocar por **normalização**: preservar `account_currency`, gravar valor original + `spendBrl/amountBrl` convertido.
- Criar `src/lib/fx.ts` → `getFxToBrl(base, onDate)` lendo `FxRate` (cache) com fallback p/ API grátis (open.er-api.com / exchangerate.host) e última taxa conhecida; `base==='BRL'` → 1.
- Cron `sync-fx` (ou piggyback no sync existente) populando BRL/USD/EUR.
- **Destrava:** abrir conta/campanha em qualquer moeda sem quebrar nem o `AdSpend` que já funciona.

### FASE 1 — MVP útil "monitor + recomenda" (**G / M**)
**Objetivo:** dashboard que responde **escalar/manter/cortar** sem abrir o Gerenciador, sobre o **baseline histórico de 90d** (a conta está zerada há 30d).
- **Models:** MetaCampaign, MetaAdSet, MetaAd, MetaCreative, MetaInsightDaily, FxRate, MetaAiInsight, AdAlert (`db push` aditivo).
- **Ingestão:** `src/lib/meta-ads-graph.ts` (fetch hierarquia via `/act_{id}/campaigns|adsets|ads|adcreatives` com paginação cursor `after=` + `fetchInsights` `level=ad|campaign` com `time_increment=1`, `breakdowns=country`, parser de `actions[]` → purchase/IC/content_view/lead). **Já puxa os campos de funil de vídeo desde aqui** — `video_play_actions`, `video_p25/p50/p75/p95/p100_watched_actions`, `video_thruplay_watched_actions`, `video_avg_time_watched_actions`, `inline_link_clicks`, `outbound_clicks` — pois são o insumo do diagnóstico hook/corpo/CTA da Fase 2. `src/lib/meta-intelligence.ts` orquestra upserts idempotentes.
- **Cron:** `src/app/api/cron/sync-meta-intelligence/route.ts` a cada **4h** (`0 */4 * * *`), re-puxa **7d** sempre (cobre o retrocálculo 24-72h da Meta). Encadeia `runAdAlerts()` em `try/catch` que nunca derruba o sync.
- **Serviço + cache:** `src/lib/meta-intelligence-service.ts` → `getMetaDashboard({since,until,country?,locale?})` reusando `admin-revenue-cache` (chaves `meta-intel:global` 10min / `meta-intel:period:*` 1min). Rota `src/app/api/admin/meta-intelligence/route.ts` (protegida por middleware `/api/admin` + `isAdmin`), com `?nocache=1` e `?scope=global|period`.
- **KPIs:** funil de 4 estágios lado-Meta (impressão → link_click → initiate_checkout → purchase), CTR-link, CPM, CPC-link, frequência — com **thresholds calibrados ao real** (CTR bom ≥2,5% / vencedor 2,93%; CPM bom ≤R$25; CAC-alvo R$30; gate de significância spend ≥R$90 ou ≥1.000 impressões).
- **CAC-REAL (esqueleto):** ponte por UTM `MetaCampaign.name ↔ User.attrCampaign/lpUtmCampaign` (índices `@@index([planStatus])`, `[createdAt,trialEnd]` já existem). Mostrar CAC-Meta (pixel, badge "estimado") **ao lado** do CAC-REAL (pagantes reais, badge "realizado"). Começa parcial/manual onde a nomenclatura não casar.
- **Detector de anomalia em TS puro (sem IA):** `(ctr14-ctr28)/ctr28 < -0.3 ⇒ CRÍTICO`; `roas14 > target*3 && spend>min ⇒ OPORTUNIDADE escalar`; `frequency>5 ⇒ fadiga`.
- **Tela:** `/admin/meta-intelligence/page.tsx` — Server Component → Client memoizado via `use-cached-fetch`. 4 KPI cards, tabela de campanhas/ads com badges semânticos (escalar=emerald glow / cortar=red pulse / atenção=amber / insuficiente=gray), gráfico de spend diário **SVG custom** (padrão de `/admin/revenue` e `/admin/costs` — projeto **não tem recharts**), banner "sem atividade recente" quando zerado.
- **1 job de IA leve (texto):** `analyze-meta-ads` 1x/dia sobre os **top ads históricos 90d** (GPT-4o-mini, `response_format json_object`), diagnóstico hook/corpo/CTA + ajustes, cache por `dataHash`, log em `AiUsageLog`.
- **Alertas P0:** `AdAlert` + feed no dashboard (dismiss 24h) + WhatsApp via `sendAdminAlert`: **ACCOUNT_UNSETTLED** (crítico — relevante **hoje**, saldo R$585,66), **SYNC_FAILED/STALE**, **SCALE_WINNER**, **CREATIVE_FATIGUE**, **CPA/CPM_RISING**, **BUDGET_MISALLOCATED**, **DELIVERY_DROP**. Digest diário simples.
- **Destrava:** decisão diária de escala sem Gerenciador + visibilidade da dívida da conta.

### FASE 2 — Diagnóstico de criativo por MÉTRICAS + variações/ideias (**G / M**)
**Objetivo:** o diferencial pedido — "qual anúncio, hook/corpo/CTA, o que ajustar, variações, ideias novas" — **inferido das métricas de funil, sem olhar o criativo** (pivô de 24 jun).
- **Models:** MetaCreativeAnalysis (campo `source='metrics'`), MetaCreativeVariation; novos `AiUsageType` (só texto).
- **Diagnóstico determinístico — `src/lib/creative-metrics-diagnosis.ts`** (custo zero de IA; gate de significância ≥1.000 impressões e ≥R$50 por ad/criativo):
  - **HOOK** = `video_3s_views / impressions` (thumbstop / hook rate), comparado ao percentil da conta+locale. Vídeo: 3s plays; estático: proxy por CTR imediato.
  - **CORPO** = curva de retenção `p25→p50→p75→p95→p100` + hold rate (`p50/3s`) + tempo médio assistido. O **maior degrau de queda** entre dois pontos aponta onde o corpo perde a audiência.
  - **CTA** = CTR-link (`inline_link_clicks / impressions`) + **conversão pós-clique** (`landing_page_view → initiate_checkout → purchase`). Hold alto + CTR baixo ⇒ "prende mas não converte clique → CTA/oferta fraca"; CTR ok + conversão baixa ⇒ "promessa ↔ LP/oferta desalinhada".
  - **Saída:** score 0-100 por componente + veredito (forte/médio/fraco) + o ponto exato de drop — tudo derivado de número.
- **IA de TEXTO (opcional, barata):** `src/lib/ai-ad-analysis.ts` (GPT-4o-mini, `response_format json_object`) recebe os scores+curva e **redige em linguagem natural** o que ajustar e por quê — não decide, só explica. Cache por `dataHash`; nunca roda em ad parado.
- **Geração:** `generateVariations(winner, axis)` (varia só hook **ou** só CTA **ou** só oferta, mirando o componente fraco diagnosticado) e `generateNewIdeas(top3)` → `MetaCreativeVariation` com `brief` que **enfileira na fábrica de criativos existente** (aprovação por WhatsApp). Transcriação ES/EN (não tradução literal).
- **Métrica-mãe completa:** CAC-REAL fim-a-fim + ROAS realizado projetado (LTV_multiplier do Postgres) + payback em meses; CPA por evento em escada; score composto semáforo com pesos versionados em `AdminConfig`; 3 eixos de comparação (idioma PT/ES/EN, A/B criativo, período vs período).
- **Bridge de retenção por criativo:** cruzar `LpEvent.campaign/content` → signup → `User.plan/planStatus` + % que conectou canal de lembrete (preditor de retenção). Guardrail visual: avisar antes de escalar criativo cujo público não ativa lembrete.
- **Cron historical async:** `sync-meta-historical` 1x/dia (90d completo, ≤2 jobs dos 10/dia).
- **Destrava:** "escalar com inteligência" de verdade — saber o que ajustar e gerar o próximo criativo.

### FASE 3 — Ad-Spy de concorrência (**M / G**, explicitamente futura)
**Objetivo:** sondar concorrentes ES/EN e destilar angles vencedores.
- Isolado de `meta-ads.ts`. `src/lib/ad-spy.ts` usando **Meta Ad Library API** (`/ads_archive`, oficial/grátis/legal, só ativos, sem spend/CTR comercial). Apify só como upgrade opt-in (`ADSPY_APIFY_ENABLED`).
- Models AdSpyAdvertiser/AdSpyAd/AdSpyAdSnapshot/AdSpyAngle; watchlist curada (~15-25 page_ids: Notion, Habitica, Fabulous, Finch, Structured, Routinery, Stoic… + locais BR/ES).
- **Sinais-proxy** de "performa" (Meta não dá métrica do concorrente): longevidade no ar, nº de variações simultâneas, recorrência de angle, amplitude de placements → `winnerScore` (badge "estimado por sinais públicos").
- IA: extração de angle/hook/estrutura (GPT-4o-mini) + clusterização por embeddings + geração de ideias **adaptadas** (guardrails anti-plágio) plugadas na fábrica de criativos.
- Crons: diário leve (tier-1) + semanal full. Backoff por código (Ad Library não expõe throttle header).
- **Destrava:** munição de criativo para mercados novos sem inventar do zero.

---

## 5. Resolver na expansão ES/EN

1. **Bug do `account_currency` (pré-requisito absoluto):** `meta-ads.ts` **lança erro** se a moeda ≠ BRL (linhas 68-69 e 103-104, confirmadas). Hoje toda a conta é BRL, mas no minuto em que houver conta/breakdown em USD/EUR o sync **inteiro** quebra — inclusive o `AdSpend` que já funciona. Fase 0 troca throw por normalização (guarda moeda original + `spendBrl` convertido via `FxRate`).
2. **Multi-idioma por país (1 conta, barato):** sempre pedir `breakdowns=country` em `fetchInsights` e gravar `MetaInsightDaily.country`. Mapear BR→pt, ES/MX/AR→es, US/GB→en. Dashboard filtra spend/CTR/conversão por idioma e cada locale tem **seus próprios thresholds de CPM/CPC** (leilões diferentes); só CAC-real e CTR usam meta global.
3. **`locale` do criativo:** inferir do país dominante dos ads que o usam **ou** de tag no nome (`[PT]`/`[ES]`/`[EN]`). Usado para rodar a IA no **idioma certo** e filtrar o Creative Lens.
4. **Multi-conta (futuro):** trocar `getCreds()` por `getAccounts(): {accountId, token, label}[]` lendo `META_ADS_ACCOUNTS` (JSON no `.env`) com fallback p/ as vars únicas atuais; loop de sync por conta gravando `accountId` em todas as tabelas. Token de Business Manager pode não listar todas as contas sem permissão `ALL_ADS` explícita.
5. **i18n da UI:** dashboard nasce com `useTranslations()` (next-intl já montado, PT+EN+ES) — sem strings hardcoded.

---

## 6. Custo & risco

**Custo de IA (estimado/mês):**
- Texto (GPT-4o-mini, análise de campanha/ad): ~30 ads × 1 análise/dia com cache por `dataHash` ⇒ na prática **poucas dezenas de chamadas/mês** (só re-roda quando os números mudam). Ordem de **R$5-20/mês**.
- Diagnóstico hook/corpo/CTA: **determinístico por métricas — custo zero de IA**. A camada de IA de TEXTO (GPT-4o-mini interpretando os números + redigindo ajustes) só re-roda quando o `dataHash` da entidade muda ⇒ poucas dezenas de chamadas/mês, ordem de **R$5-15/mês**. Sem GPT-4o-visão, sem ffmpeg, sem frame sampling (removidos no pivô de 24 jun).
- **Gate obrigatório:** teto diário em `AdminConfig` (`meta_ai_daily_budget_cents`), filtro de spend mínimo (não analisar ad parado), tudo logado em `AiUsageLog` e visível no `/admin/costs`. Sem gate, vira gasto recorrente silencioso.

**Rate limits Meta:** sliding window sem reset em hora cheia (backoff exponencial lendo `x-fb-ads-insights-throttle`); **limite duro de 10 async jobs/dia** → async só 1x/dia (historical), incremental sempre em sync. Conversão pixel demora **24-72h** e é retrocalculada → re-puxar janela de 7d sempre e marcar dados <72h como "provisórios".

**⚠️ Conta UNSETTLED:** a conta está com **status UNSETTLED e saldo devedor de R$585,66** (histórico R$8.462,99). É o risco financeiro de maior consequência: pagamento pendente pode **desativar a conta inteira** e derrubar toda a veiculação — inclusive a expansão. A regra `ACCOUNT_UNSETTLED` (crítica, WhatsApp, cooldown 12h) deve entrar **já na Fase 1**, e idealmente o Lucas regulariza o cartão antes de reativar campanhas.

**Lembrete estratégico (o mais importante):** o gargalo do negócio é **retenção/ativação no trial**, não aquisição. Se o dashboard otimizar só por CAC/CTR baixos, vai escalar tráfego para um funil que vaza (74% param antes da 1ª cobrança). Por isso: payback em meses como guardrail, proxy de retenção por criativo (canal de lembrete conectado), e o digest priorizando "escalar o que converte em ativação", não em cliques. A maior alavanca de retenção segue sendo o **app nativo Flutter** em andamento.

---

## 7. Decisões abertas para o dono

1. **Profundidade do MVP (Fase 1):** entra só **campanha + anúncio** (mais simples, decide escalar/cortar) ou já **criativo** desde a v1? (Recomendação: campanha+ad na Fase 1; criativo/visão na Fase 2.)
2. ~~IA de criativo por visão~~ **RESOLVIDO (24 jun):** diagnóstico hook/corpo/CTA é **por métricas**, não por visão. É determinístico e barato, então pode entrar já na v1 junto da ingestão; a IA de texto que redige os ajustes vem logo em seguida.
3. **Conta única (breakdown por país) vs multi-conta local para ES/EN?** Única é mais barata e rápida (recomendado para começar); multi-conta dá pixel/cobrança local mas exige `META_ADS_ACCOUNTS` e permissões.
4. **Automação vs só-alerta:** no MVP tudo é **ALERT/SUGGEST** (zero ação autônoma). Você quer habilitar **auto-pause de perdedor** (opt-in, reversível: spend ≥R$50 e 0 conversão em 7d) em algum momento, ou prefere sempre confirmação manual?
5. **Nomenclatura/UTM das campanhas:** o CAC-REAL depende do nome casar com `User.attrCampaign`. Hoje os 17 nomes são livres (`[IC OTI] [LUMEON PRE ESC 2] [CBO]`). Você topa **padronizar uma convenção de slug/UTM antes de reativar**? Sem isso, o CAC-real ES/EN vira estimativa.
6. **Ad-Spy (Fase 3):** começamos só com a **Ad Library API oficial (grátis)** ou já provisionamos orçamento Apify (~R$1k-1,5k/mês) para cobertura histórica/profunda? (Recomendação: API grátis primeiro, Apify só se houver lacuna comprovada.)

---

**Resumo da recomendação de execução:** Fase 0 (consertar moeda) → Fase 1 (MVP monitor+recomenda + alerta UNSETTLED) **antes** de reativar campanhas em ES/EN → Fase 2 (Creative Lens com IA) quando voltar a gastar → Fase 3 (Ad-Spy) por último. Tudo aditivo, sem tocar no `AdSpend`/revenue, reusando `CRON_SECRET`, `admin-revenue-cache`, `sendAdminAlert`, `AiUsageLog` e SVG custom (sem nova lib de chart).

Arquivos-âncora reais para a implementação: `/home/ubuntu/lumeon/src/lib/meta-ads.ts` (linhas 68-69 e 103-104 = bug de moeda), `/home/ubuntu/lumeon/src/app/api/cron/sync-meta-ads/route.ts` (template de cron), `/home/ubuntu/lumeon/src/app/api/admin/revenue/route.ts` (cache 2-tier), `/home/ubuntu/lumeon/src/app/admin/revenue/page.tsx` (padrão de tela + SVG), `/home/ubuntu/lumeon/src/lib/admin-revenue-cache.ts`, `/home/ubuntu/lumeon/src/lib/alerts.ts` (`sendAdminAlert`), `/home/ubuntu/lumeon/prisma/schema.prisma` (models novos).