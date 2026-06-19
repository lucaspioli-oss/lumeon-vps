# Plano — i18n Completo do Lumeon (camada de dados + comunicação)

## Contexto

A **UI estática** do Lumeon já está 100% traduzida (next-intl, `pt-BR/en/es`, 34 namespaces, 3.594 chaves com paridade), com LPs `/en` `/es`, checkout USD, `User.locale` persistido e cookie `lumeon-locale`. Porém, ao colocar o app em inglês/espanhol, **tudo que é DADO ou COMUNICAÇÃO continua em português**: nomes de alimentos (catálogo TACO/OFF), categorias financeiras resolvidas server-side, notificações WhatsApp/push, emails, respostas da IA/Lu (voz e bot), páginas jurídicas, e conteúdo dinâmico de chat. Este plano fecha esse gap de ponta a ponta, para que EN/ES sejam suportados "de verdade".

**Decisões travadas com o usuário:**
- **Escopo:** i18n completo (alimentos + dados dinâmicos server-side + camadas faladas + conteúdo dinâmico).
- **Base de alimentos:** TACO (PT, já temos) + Open Food Facts (multilíngue nativo) + USDA FoodData Central (EN nativo, domínio público) + base latam SARA2/LATINFOODS (ES nativo).
- **Modelo de dados dos nomes:** 3 colunas no `Food` — `namePt` / `nameEn` / `nameEs` (mapeamento: `pt-BR→namePt`, `en→nameEn`, `es→nameEs`).

## Princípios de execução (gerenciamento de contexto)

1. **Cada fase é executada numa sessão limpa.** O contexto é zerado entre fases.
2. **Antes de implementar qualquer fase, ler INTEGRALMENTE os arquivos listados nela** — combate o drift de contexto. Não confiar em citações de memória/plano sem reler o código atual.
3. **Ao terminar cada fase, gerar um "Prompt de handoff" conciso e completo** para iniciar a próxima fase numa sessão nova (referenciando este arquivo de plano).
4. **Não buildar nem fazer push sem pedido explícito.** Mudanças de schema devem ser **aditivas e não-destrutivas** (colunas nullable via `ADD COLUMN IF NOT EXISTS`), nunca `migrate reset`/`DROP`.
5. **Reutilizar a infra existente** (abaixo) em vez de reinventar.

## Infra existente a reutilizar (NÃO reinventar)

| Recurso | Local | Uso |
|---------|-------|-----|
| `User.locale` no JWT/session | `src/lib/auth.ts` (select + inject em token/session) | `session.user.locale` em qualquer rota |
| Locale por cookie | `src/i18n/config.ts` (`LOCALE_COOKIE`, `isLocale`, `defaultLocale`) | fallback fora de sessão |
| Loader de mensagens | `src/i18n/request.ts` (`loadMessages`, hoje privado) | extrair p/ reuso server-side |
| Namespaces de dados | `messages/{loc}/data.json`, `finance.json`, `gamification.json` | já têm months/weekdays/mealTypes/categorias/badges |
| Precedente de locale em modelo | `MealPlan.locale` (schema:781) | mesmo padrão para `Food` |
| OFF multilíngue | `src/server/meals/openFoodFacts.ts` (`searchOffProducts` já pede `product_name_*`) | capturar nomes por idioma |

## Mapa de fases

| # | Bloco | Fase | Toca DB? | Tamanho |
|---|-------|------|----------|---------|
| 1 | A — Alimentos | Fundação: locale server-side + schema `Food` 3 colunas + backfill + resolução na busca | sim (aditivo) | médio |
| 2 | A | Tradução do catálogo TACO existente (594 nomes → EN+ES) | dados | médio |
| 3 | A | Importar USDA FoodData Central (EN nativo) | dados | grande |
| 4 | A | Base latam p/ ES (SARA2/LATINFOODS) | dados | médio |
| 5 | A | Open Food Facts multilíngue + off-bulk | dados | médio |
| 6 | A | IA/barcode/web por locale (estimate*, resolveBarcode, consumo) | não | médio |
| 7 | B — Dados server-side | Helper i18n server-side + traduzir consumidores PT-cru (finanças, meses, badges, níveis) | não | médio-grande |
| 8 | C — Comunicação | System prompt da IA por locale (user-context + voice + bot) | não | médio (alto valor) |
| 9 | C | Notificações WhatsApp/push por locale (notification-engine) | não | grande |
| 10 | C | Emails por locale (email.ts, 5 templates) | não | médio |
| 11 | C | Bot WhatsApp respostas diretas + TTS por locale | não | médio |
| 12 | D — Estático+dinâmico | Páginas jurídicas + LP `/` e `welcome-*` por locale | não | médio |
| 13 | D | Bandeira de país (`User.country` + detecção) | sim (aditivo) | pequeno |
| 14 | D | Tradução de chat/DMs em tempo real (Google Translate + cache) | sim (aditivo) | grande |

> Blocos B/C/D são **independentes do Bloco A** e podem ser reordenados. A **Fase 8 (system prompt IA)** é candidata a antecipação: é pequena e destrava TODA resposta de IA/voz/bot no idioma certo.

---

## BLOCO A — Catálogo de alimentos multilíngue

### Fase 1 — Fundação (ESTA SESSÃO)

**Objetivo:** infra que destrava todo o Bloco A, sem traduzir nada ainda. Em EN/ES os nomes caem em fallback PT (sem regressão) até a Fase 2.

**Ler integralmente antes:** `src/lib/auth.ts`, `src/lib/db.ts`, `src/server/meals/foodLibrary.ts`, `src/app/api/meals/foods/route.ts`, `src/i18n/config.ts`, `src/i18n/request.ts`, trecho `model Food`/`model User` em `prisma/schema.prisma`.

**Passos (subfases):**
- **1.1** Criar `src/lib/server-locale.ts`: `getServerLocale(): Promise<Locale>` (ordem `session.user.locale` → cookie `LOCALE_COOKIE` → `defaultLocale`, validando com `isLocale`) + `nameFieldFor(locale)` (`en→nameEn`, `es→nameEs`, default `namePt`). Reutiliza `auth`, `next/headers cookies`, `src/i18n/config`.
- **1.2** `prisma/schema.prisma` → `model Food`: adicionar `namePt String?`, `nameEn String?`, `nameEs String?` (nullable). Aplicar no banco **via SQL cirúrgico** (`ALTER TABLE "Food" ADD COLUMN IF NOT EXISTS ...`), depois `npx prisma generate`. **Antes do ALTER, conferir que `Food` não tem drift inesperado** (comparar colunas do schema vs banco). Não usar `prisma db push` (evita aplicar drift acumulado de outras features).
- **1.3** Backfill idempotente: `UPDATE "Food" SET "namePt" = name WHERE "namePt" IS NULL;` (os 594 TACO ganham `namePt` = nome PT atual).
- **1.4** `src/server/meals/foodLibrary.ts`: add `resolveFoodName(food, locale)` (`nameXx ?? namePt ?? name`); `FoodDTO` ganha `namePt/nameEn/nameEs` opcionais; `toFoodDTO(food, meta, locale)` resolve o campo `name`; `normalizeFoodInput` aceita `nameEn/nameEs` opcionais.
- **1.5** `src/app/api/meals/foods/route.ts`: obter `locale` via `getServerLocale()`; ampliar `qWhere` para buscar em `name`+`namePt`+`nameEn`+`nameEs`; repassar `locale` a `toFoodDTO`/`attachUserMeta`. `materializeOffFoods` grava `namePt` = nome atual (placeholder; multilíngue real na Fase 5).
- **1.6** Salvar cópia durável do plano no repo (ex.: `docs/i18n-data-plan.md`) e atualizar memórias `project_lumeon_i18n` + `project_lumeon_food_library`.

**Verificação:** `npx prisma generate` ok; `npx tsc --noEmit` sem erros NOVOS nos arquivos tocados; `psql` confirma as 3 colunas em `Food` e `SELECT count(*) FROM "Food" WHERE "namePt" IS NOT NULL` = 594; revisão da rota (sem auth → 401; com `locale=en` retorna `namePt` por fallback). **Sem build.**

**Saída/handoff:** colunas e resolução prontas → Fase 2 preenche `nameEn/nameEs`.

### Fase 2 — Tradução do catálogo TACO existente
**Objetivo:** preencher `nameEn`/`nameEs` dos 594 alimentos TACO (`id LIKE 'taco:%'`).
**Ler antes:** `scripts/seed-foods.mjs` (integral), `scripts/data/taco.json` (forma), `src/lib/server-locale.ts`.
**Passos:** script `scripts/translate-foods.mjs --source=taco` que lê os `namePt` sem tradução, traduz em lote via OpenAI (termos nutricionais, glossário curto p/ consistência: "cru→raw/crudo", "cozido→cooked/cocido", "grelhado→grilled/a la parrilla"), grava `nameEn/nameEs`. Idempotente (só onde `nameEn IS NULL`), `--commit` para gravar, dry-run por padrão. Validar amostra manualmente.
**Verificação:** `SELECT count(*) WHERE nameEn IS NOT NULL` = 594; amostra revisada; busca por termo EN ("rice") retorna itens.

### Fase 3 — Importar USDA FoodData Central (EN nativo)
**Objetivo:** ampliar o catálogo genérico em inglês nativo (~7.800 itens, domínio público/CC0).
**Ler antes:** `scripts/seed-foods.mjs` (integral), `src/server/meals/foodLibrary.ts`, `model Food`.
**Passos:** baixar o dump SR Legacy + Foundation Foods (CSV/JSON) para `scripts/data/usda/`; parser → `Food` (`id usda:<fdcId>`, `source=usda`, `verified=true`, `nameEn` nativo, macros por 100 g); traduzir `namePt/nameEs` (mesmo script da Fase 2, `--source=usda`); **dedup com TACO** por similaridade de nome+macros (preferir TACO p/ PT-BR; evitar duplicar "arroz cozido"). Seed com `--commit`.
**Verificação:** contagem `usda:%`; busca trilíngue retorna itens nativos; sem duplicatas óbvias com TACO.

### Fase 4 — Base latam para ES
**Objetivo:** pratos tipicamente hispânicos com `nameEs` nativo (SARA2/Argentina, LATINFOODS).
**Ler antes:** `scripts/seed-foods.mjs`, saída das Fases 2/3 (formato de dedup).
**Passos:** obter tabela(s) latam em formato estruturado; normalizar p/ `Food` (`id latam:<code>`, `nameEs` nativo); traduzir `namePt/nameEn`; dedup com TACO+USDA. Documentar licença da fonte usada.
**Verificação:** contagem; busca ES por prato típico ("arepa", "frijoles") retorna itens.

### Fase 5 — Open Food Facts multilíngue
**Objetivo:** industrializados nos 3 idiomas (OFF já é multilíngue nativo).
**Ler antes:** `src/server/meals/openFoodFacts.ts` (integral), `src/app/api/meals/foods/route.ts` (`materializeOffFoods`), `scripts/seed-foods.mjs` (`off-bulk`), `src/server/meals/barcodeResolve.ts`.
**Passos:** `FoodCore`/`NutritionCore` ganham `names?: Record<Locale,string>`; `pickName`/`parseOffProductPer100g`/`searchOffProducts` capturam `product_name_en/es/pt_br`; `materializeOffFoods` e `off-bulk` gravam as 3 colunas; rodar `seed-foods.mjs off-bulk --commit` (delay ≥6 s, backoff).
**Verificação:** itens `off:%` com `nameEn/nameEs` populados; busca on-demand grava as 3 colunas.

### Fase 6 — IA, barcode e consumo por locale
**Objetivo:** estimativas e exibição respeitam o idioma.
**Ler antes:** `src/server/meals/estimateFromText.ts`, `estimateFromPhoto.ts`, `barcodeResolve.ts` (integral), rotas `estimate-text|photo|barcode/route.ts`, `src/app/api/meals/route.ts` (POST), componentes `src/components/meals/*` (meal-photo/barcode-estimate-modal, meal-items-editor, today-meals-list).
**Passos:** `estimateFromText/Photo` recebem `locale` e geram SYSTEM_PROMPT no idioma (tabela de referência + "nomes no idioma X"); `resolveBarcode(userId, barcode, locale)` seleciona nome por idioma; rotas passam `getServerLocale()`; componentes web exibem o `name` já resolvido pelo DTO; documentar contrato p/ o cliente Flutter (DTO expõe `namePt/nameEn/nameEs`).
**Verificação:** estimativa por texto em EN retorna nomes em inglês; barcode em ES retorna `nameEs`; web mostra nome no idioma ativo.

---

## BLOCO B — Dados dinâmicos server-side

### Fase 7 — Helper i18n server-side + consumidores PT-cru
**Objetivo:** resolver labels de dados por locale FORA do React (libs/cron/export/IA).
**Ler antes:** `src/i18n/request.ts`, `src/lib/constants.ts` (integral), `src/lib/pluggy-categories.ts`, `src/lib/category-groups.ts`, `src/lib/badges.ts`, `src/lib/user-context.ts` (trechos de labels), `src/lib/ai-financial-analysis.ts`, `src/lib/ai-month-habits-analysis.ts`, `src/lib/ai-dashboard-analysis.ts`, `src/app/api/finance/export/xlsx/route.ts`, `src/app/api/admin/user-activity/route.ts`.
**Passos:** extrair `loadMessages` p/ `src/i18n/messages.ts`; criar `getServerT(locale, namespace)` (via `createTranslator` do `use-intl`/`next-intl`, com fallback `pt-BR`); aplicar nos pontos PT-cru mapeados — meses (`ai-month-habits-analysis.ts:259`), categorias financeiras (`xlsx/route.ts:68-72`, `ai-financial-analysis.ts:140,313`, `whatsapp-bot.ts:1548,1550`), badges rarity/category (`badges.ts:133-147`), weekday labels (`user-context.ts:28-31,85,179,198`), meal types duplicados (`admin/user-activity:61-66` — remover hardcode, usar namespace `data`), níveis/titles (`ai-dashboard-analysis.ts:288,390`). Locale vem de `session.user.locale` (rotas) ou `user.locale` (cron, via select).
**Verificação:** export XLSX em EN com cabeçalhos/categorias em inglês; relatório IA em ES; sem regressão PT.

---

## BLOCO C — Comunicação (camadas faladas)

### Fase 8 — System prompt da IA por locale (ALTO VALOR)
**Objetivo:** Lu responde no idioma do usuário (voz, bot, chat) — destrava todo o conteúdo gerado por IA.
**Ler antes:** `src/lib/user-context.ts` (`getSystemPrompt` integral), `src/app/api/voice/process/route.ts`, `src/app/api/voice/demo/route.ts`, `src/lib/whatsapp-bot.ts` (`classifyMessage` e chamada do prompt).
**Passos:** `getSystemPrompt` recebe `locale` e injeta instrução de idioma ("Responda SEMPRE em {idioma}") + labels de data/weekday por locale; `voice/process` e `voice/demo` passam `user.locale`; `classifyMessage` idem.
**Verificação:** comando de voz/bot em EN responde em inglês; datas relativas corretas.

### Fase 9 — Notificações WhatsApp/push por locale
**Ler antes:** `src/lib/notification-engine.ts` (integral, ~1320 linhas — focar `buildMessage` e os selects de `user`/`settings`).
**Passos:** incluir `locale` no select de `User`; refatorar `buildMessage()` (9 casos, variantes) p/ resolver via `getServerT(locale, 'notifications')`; migrar as variantes PT p/ namespace `notifications` em EN/ES (manter variedade de copy).
**Verificação:** notificação agendada p/ usuário EN sai em inglês.

### Fase 10 — Emails por locale
**Ler antes:** `src/lib/email.ts` (integral), schema `User` (locale do destinatário).
**Passos:** cada um dos 5 templates aceita `locale`; conteúdo movido p/ dicionário i18n (namespace `email` ou dict no próprio arquivo); chamadas (webhook Stripe, trial, cancel, reset) passam `user.locale`.
**Verificação:** email de boas-vindas a usuário ES em espanhol.

### Fase 11 — Bot WhatsApp respostas diretas + TTS
**Ler antes:** `src/lib/whatsapp-bot.ts` (integral), `src/app/api/voice/tts/route.ts`, `normalizeTTSText`.
**Passos:** `formatMealPreview`/`formatReceiptPreview`/mensagens de erro/confirmação por `locale` (via `getServerT`); revisar `normalizeTTSText` p/ EN/ES (R$/horas → formato neutro ou por locale).
**Verificação:** preview de refeição e confirmações em EN/ES; TTS legível.

---

## BLOCO D — Estático restante + conteúdo dinâmico

### Fase 12 — Jurídico + LPs por locale
**Ler antes:** `src/app/termos/page.tsx`, `src/app/privacidade/page.tsx`, `src/app/welcome/landing-client.tsx`, `src/app/en/*`, `src/app/es/*`, `src/middleware.ts`.
**Passos:** termos/privacidade em EN/ES (via next-intl ou rotas `/en/terms` `/es/...`); avaliar consolidar LPs em next-intl p/ reduzir duplicação; garantir seletor de idioma nas páginas públicas.
**Verificação:** `/termos` respeita locale; LPs EN/ES consistentes.

### Fase 13 — Bandeira de país
**Ler antes:** schema `User`, `src/middleware.ts`, perfil (`/profile`), aba comunidade.
**Passos:** add `User.country String?` (aditivo); detectar por IP/navegador no cadastro; editável no perfil; exibir bandeira em perfil + comunidade (separado de `locale`).
**Verificação:** novo cadastro detecta país; bandeira no perfil.

### Fase 14 — Tradução de chat/DMs em tempo real
**Ler antes:** schema `Message`/`CommunityChatMessage`, `src/components/messages/chat-view.tsx`, `src/components/community/community-chat.tsx`, rotas de mensagens.
**Passos:** add tabela `MessageTranslation` (cache `messageId+locale→texto`, aditivo); guardar idioma original; tradução **lazy** (só quando leitor de outro idioma vê) via Google Translate; UI com selo "traduzido" + "ver original". Crítico p/ custo (traduzir cada msg 1×/idioma).
**Verificação:** msg PT lida por usuário EN aparece traduzida com selo; cache evita retradução.

---

## Riscos e cuidados

- **DB aditivo apenas.** Colunas nullable via `ADD COLUMN IF NOT EXISTS`; nunca `db push` cego (pode aplicar drift acumulado de outras features), nunca reset/DROP. Confirmar ausência de drift na tabela alvo antes de cada ALTER.
- **Sem build/deploy sem pedido.** O código novo só entra em prod no próximo `build.sh` que o usuário disparar; colunas extras nullable não quebram a build ativa.
- **Custo de IA/tradução.** Traduções de catálogo (Fases 2-4) e de chat (Fase 14) em lote, idempotentes, com cache — evitar retrabalho e estouro de cota.
- **Fallback sempre PT.** Qualquer campo/label ausente em EN/ES resolve p/ `pt-BR` (já é o padrão de `i18n/request.ts`) — nenhuma tela/notção quebra por tradução faltante.
- **Licenças:** USDA = CC0 (livre); OFF = ODbL (atribuição + share-alike); latam = verificar/atribuir por fonte. Registrar atribuição.

## Como o plano avança entre sessões

Este arquivo é a fonte de verdade. A cada fase concluída, o assistente entrega um **Prompt de handoff** curto no formato:
> "Implemente a Fase N do plano em `docs/i18n-data-plan.md`. Leia integralmente: [arquivos]. Objetivo: [...]. Passos: [...]. Verifique: [...]. Não builde."

O usuário abre uma sessão nova, cola o prompt, e a fase roda com contexto limpo.
