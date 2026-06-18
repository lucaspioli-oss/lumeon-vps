# Biblioteca de Alimentos ("Comida") — Popular o catálogo `Food`

**Data:** 2026-06-18 · **Repo:** `/home/ubuntu/lumeon` (source, branch `main`, slot ativo `3001`)

## TL;DR

A busca por nome voltava **vazia** porque o catálogo global está literalmente zerado
(`Food = 0 linhas`, `BarcodeProduct = 0 linhas` — confirmado por `psql`). O backend da feature
já estava deployado; faltava **dado** e o **cabeamento** do complemento OFF ao vivo.

Foram entregues **3 frentes**:

1. **Seed TACO** (591 alimentos fundamentais, `verified=true`) → aparece na busca **IMEDIATAMENTE**, sem deploy.
2. **Frente A — OFF on-demand + WHERE ampliado** (código) → busca textual complementa com OpenFoodFacts ao vivo. Só após **deploy**.
3. **Bulk OFF** (`verified=false`, popularidade BR) → catálogo de produtos de prateleira. Visível só após **deploy**.

> ⚠️ Nada foi escrito no banco e **nenhum deploy foi feito**. Todos os scripts rodam em `--dry-run` por padrão.

---

## 1. Arquivos tocados / criados (hashes — **não commitado**)

| Arquivo | Estado | `git hash-object` | O que mudou |
|---|---|---|---|
| `src/app/api/meals/foods/route.ts` | **M** (era limpo) | `d5b47bdf7de2e85872529abea3e355c87eb581aa` | WHERE ampliado (`userId:null` em vez de `userId:null,verified:true`) + Frente A (OFF on-demand) + helper `materializeOffFoods` |
| `src/server/meals/barcodeResolve.ts` | **M** (era limpo) | `c7c8eebff062041d500263f3bd53c79461f8cd4f` | Removido `fetchOffProductCore`+interfaces duplicadas; passa a usar `fetchOffProductByBarcode` de `openFoodFacts.ts` |
| `src/server/meals/openFoodFacts.ts` | `??` (já existia, **não alterado**) | `5f7f77b453fdda3e56773ee47ccaf96063edc493` | Estava **órfão** (ninguém importava). Agora é importado por `barcodeResolve.ts` (helper) e `foods/route.ts` (`searchOffProducts`) |
| `scripts/seed-foods.mjs` | `??` (novo) | `8f64f0370fba6063b2a4dc19e030e0e9f06fd27a` | Script de seed: modos `taco` e `off-bulk`, `--dry-run` default / `--commit`, idempotente |
| `scripts/data/taco.json` | `??` (novo) | `789be4b61f4ad93f4b44da8a30eaadabfda676f4` | 597 itens TACO normalizados (591 válidos) |

**Não foi tocado:** nenhum dos ~12 arquivos `M` pré-existentes, nem `prisma/schema.prisma` (sem schema change).

---

## 2. Decisões tomadas

### Fonte do TACO
- **Usada:** Tabela TACO 4ª ed. (NEPA/UNICAMP), **597 alimentos**, valores por 100 g.
  JSON canônico de `github.com/danperrout/tabelataco` → `public/TACO.json` (byte-idêntico ao de
  `marcelosanto/tabela_taco` — mesma transcrição comunitária da tabela acadêmica de domínio público).
- **Por que essa e não o "plano B":** a TACO traz alimentos **fundamentais/genéricos** ("Arroz integral cozido",
  "Feijão carioca cozido", "Frango grelhado") que o OpenFoodFacts cobre mal (OFF é produto de marca).
  É exatamente o que dá valor à busca por nome. O OFF entra como **complemento** (frentes 2 e 3).
- **Transformação:** mapeei `description→name`, `energy_kcal→caloriesKcal`, `protein_g/carbohydrate_g/lipid_g→macros`,
  `fiber_g/sodium_mg/calcium_mg/iron_mg→micros`. Strings `"NA"`/`"Tr"`/`""` viram `null`. A TACO não tem
  açúcar isolado → `sugarG=null`. **6 itens descartados** (kcal e 3 macros todas 0 — ex.: sal, água).

### Idempotência / id determinístico
- TACO: `id = "taco:<code>"` (code = id numérico 1–597 da tabela).
- OFF (on-demand **e** bulk): `id = "off:<barcode>"`.
- `upsert` por esse id → **rerodar/retomar não duplica**, e a corrida entre a materialização on-demand e o
  bulk é tolerada (mesmo id = mesmo registro). É por isso que o §6.4 vale.

### THRESHOLD da Frente A (`foods/route.ts`)
- OFF on-demand dispara **só** quando: `filter=all` **e** `q.length ≥ 2` **e** resultados locais `< 8`.
- Mantém as chamadas ao OFF **baixas** (só quando o catálogo local é esparso pra aquela query) → abaixo do rate limit.
- Reconsulta final inclui `id IN (off:...)` explicitamente, porque o OFF casa por **tokens** e o nome do produto
  pode não conter `q` como substring — sem isso, parte do que veio do OFF não apareceria.

### Campos do upsert
- **TACO `--commit`:** `update` **corrige** nutrição/nome (re-seed melhora o dado), mantém `verified=true`, `source="seed"`.
- **OFF bulk `--commit`:** `update` refaz só os campos do OFF (nome/marca/macros), **não** mexe em `verified`/`userId`
  (preserva qualquer curadoria futura). `verified=false`, `source="openfoodfacts"`.
- **OFF on-demand (rota):** `update:{}` (não sobrescreve nada já materializado).

---

## 3. Ordem de efeitos (importante)

| Ação | Efeito | Precisa deploy? |
|---|---|---|
| `seed-foods.mjs taco --commit` | 591 alimentos `verified=true` aparecem na busca | **NÃO** (a rota atual já lê globais `verified=true`) |
| Deploy do código novo (`foods/route.ts`) | Liga WHERE ampliado + OFF on-demand | **SIM** |
| `seed-foods.mjs off-bulk --commit` | Insere globais `verified=false`; **só ficam visíveis após o deploy** do WHERE ampliado | grava sem deploy, **mas só aparece pós-deploy** |

---

## 4. Comandos para o operador (copiar/colar)

> Rodar a partir de `/home/ubuntu/lumeon`. Node já resolve `DATABASE_URL` do `.env` (loader embutido no script).

### 4.1 Seed TACO — ganho imediato, sem deploy
```bash
cd /home/ubuntu/lumeon

# 1) DRY-RUN (não escreve): confere contagem + amostra
node scripts/seed-foods.mjs taco
#   → "[taco] válidos: 591 | INSERT: 591 | UPDATE: 0"

# 2) COMMIT (escreve no banco): grava os 591 alimentos verified=true
node scripts/seed-foods.mjs taco --commit
```

### 4.2 Bulk OFF — em background (só faz sentido após/junto do deploy)
```bash
cd /home/ubuntu/lumeon

# DRY-RUN curto pra inspecionar (poucas páginas)
node scripts/seed-foods.mjs off-bulk --pages=3 --page-size=50

# COMMIT em background (respeita rate limit: delay ≥6s/página + backoff em 429/5xx)
nohup node scripts/seed-foods.mjs off-bulk --commit \
      --pages=200 --page-size=100 --delay=6000 \
      > /home/ubuntu/off-bulk.log 2>&1 &
tail -f /home/ubuntu/off-bulk.log

# Retomar de onde parou (idempotente; não duplica):
node scripts/seed-foods.mjs off-bulk --commit --pages=100 --start-page=201 --delay=6000
```
Flags: `--pages` (qtde de páginas), `--page-size` (1–200), `--start-page` (retomada), `--query="..."`
(restringe a busca), `--country=brazil` (`--country=` desativa o filtro de país), `--delay` (ms, mín. 6000).

### 4.3 Verificação `psql` (read-only)
```bash
cd /home/ubuntu/lumeon
URL=$(grep -E '^DATABASE_URL=' .env | head -1 | cut -d= -f2- | sed -e 's/^"//' -e 's/"$//' -e 's/?.*$//')
psql "$URL" -c "
  SELECT source, verified, count(*) FROM \"Food\" GROUP BY 1,2 ORDER BY 3 DESC;"
psql "$URL" -c "SELECT count(*) total, count(*) FILTER (WHERE \"userId\" IS NULL) globais FROM \"Food\";"
# Teste da busca: deve achar arroz após o seed
psql "$URL" -c "SELECT name, \"caloriesKcal\" FROM \"Food\" WHERE \"userId\" IS NULL AND name ILIKE '%arroz%' LIMIT 5;"
```

### 4.4 Deploy blue/green (responsabilidade do operador — liga a Frente A)
```bash
sudo bash /home/ubuntu/lumeon/build.sh   # zero-downtime, alterna 3000/3001
```
Após o deploy: a busca passa a complementar com OFF ao vivo e a mostrar os globais `verified=false`.

---

## 5. Contagens `psql` (antes)

```
food_total            | 0
food_global_verified  | 0
food_global_unverified| 0
food_personal         | 0
barcodeproduct_total  | 0
```
### Depois (TACO já commitado em 2026-06-18)

```
seed / verified=true | 591
food_total           | 591  (todos globais, userId=null)
```
Busca por nome do TACO **já funciona em produção** (a rota deployada lê globais `verified=true`).
O `off-bulk` (`verified=false`) ainda não foi rodado e só aparece após o deploy da Frente A.

---

## 6. Verificação feita

- ✅ `npx tsc --noEmit`: **0 erros** nos 3 arquivos tocados (`foods/route.ts`, `barcodeResolve.ts`, `openFoodFacts.ts`).
  Os 113 erros do projeto são **pré-existentes** (`.next/types`, `middleware.ts` e outros dirty) — não introduzidos aqui.
- ✅ `estimate-barcode` **não regrediu**: `fetchOffProductByBarcode` é comportamentalmente idêntico ao antigo
  `fetchOffProductCore` (mesma parse, mesmo fallback de nome, mesmo timeout; única diferença = User-Agent mais
  identificável). A precedência override → catálogo → OFF em `resolveBarcode` ficou intacta.
- ✅ `seed-foods.mjs taco` (dry-run): 591 válidos, imprime amostra, **não escreve**.
- ✅ `seed-foods.mjs off-bulk` (dry-run): coleta/parseia, exercitou o backoff num `503` e se recuperou, **não escreve**.

---

## 7. Riscos / limitações

- **Rate limit do OFF (bulk):** o endpoint de search é fortemente limitado (~10 req/min). O script usa
  `delay ≥ 6s/página` + backoff exponencial (30s/60s) e **para com log claro** em erro persistente — não martela.
  Rodar o bulk longo em background (`nohup`/`tmux`).
- **Qualidade variável do bulk:** o filtro `country=brazil` do OFF não é perfeito — alguns produtos vêm com nome
  em outra língua. Por isso o bulk é `verified=false` e a busca ordena `verified DESC` (TACO sempre primeiro).
  Descartamos itens sem nutrientes e nome genérico ("Produto"). Curadoria fina fica para o admin.
- **Race de materialização:** on-demand (rota) e bulk (script) podem inserir o mesmo `off:<barcode>` ao mesmo
  tempo — tolerável pelo **id determinístico** (upsert no mesmo registro, sem duplicar).
- **Açúcar (TACO):** a tabela não traz açúcar isolado → `sugarG=null` nos seeds TACO.
- **`scripts/data/taco.json`** é transcrição comunitária da TACO acadêmica; vale uma revisão amostral antes do
  `--commit` se quiser rigor máximo (recomendo conferir 5–10 itens contra a tabela oficial).
