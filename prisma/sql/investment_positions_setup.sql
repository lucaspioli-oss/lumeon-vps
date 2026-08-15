-- =============================================================
-- Carteira de investimentos (Fase 3 do fin-core) — cache de leitura
--
-- Cria InvestmentPosition (N por usuário) e InvestmentPortfolioSync (1 por
-- usuário). As duas são CACHE do serviço fin-core (127.0.0.1:3140), não fonte
-- de verdade: a posição real é derivada de um fold puro sobre as operações da
-- nota de corretagem, no schema `vault` do banco `fincore`.
--
-- Idempotente: pode rodar múltiplas vezes sem efeito colateral.
-- NÃO destrutivo (só CREATE ... IF NOT EXISTS).
-- Aplicar em produção via:  psql "$DATABASE_URL" -f prisma/sql/investment_positions_setup.sql
--
-- ⚠️ Pré-condição: os dois models + as relações inversas em User já estão no
--    schema.prisma. Rodar `npx prisma generate` depois deste arquivo.
-- ⚠️ Rodar ANTES do build: o build.sh aborta o deploy quando o schema.prisma
--    diverge do banco (`prisma migrate diff`), e é exatamente esse o estado
--    entre editar o schema e aplicar este SQL.
-- =============================================================

BEGIN;

-- ---- InvestmentPosition ---------------------------------------------
-- Sem UNIQUE de propósito: o sync apaga tudo do usuário e reinsere numa
-- transação. Uma chave natural com "broker" seria inútil — no Postgres
-- NULL != NULL, e broker é nulo com frequência.
CREATE TABLE IF NOT EXISTS "InvestmentPosition" (
  "id"             TEXT NOT NULL,
  "userId"         TEXT NOT NULL,
  "rawTicker"      TEXT NOT NULL,                 -- especificação impressa na nota ("BOA SAFRA ON")
  "ticker"         TEXT,                          -- só quando casou com o cadastro COTAHIST
  "isin"           TEXT,
  "assetClass"     TEXT NOT NULL,                 -- acao|fii|fundo|bdr|outro
  "product"        TEXT,
  "broker"         TEXT,
  "currency"       TEXT NOT NULL DEFAULT 'BRL',
  "quantity"       DOUBLE PRECISION NOT NULL,
  "avgPrice"       DOUBLE PRECISION NOT NULL,     -- mais casas que dinheiro (R$ 27,425714)
  "investedAmount" DOUBLE PRECISION NOT NULL,
  "realizedPnl"    DOUBLE PRECISION NOT NULL DEFAULT 0,
  "incomeReceived" DOUBLE PRECISION NOT NULL DEFAULT 0,
  -- ⚠️ NULL, nunca 0: papel sem cotação com valor 0 é indistinguível de
  -- "não vale nada" — é assim que uma carteira mente sem ninguém perceber.
  "lastPrice"      DOUBLE PRECISION,
  "lastPriceDate"  TEXT,                          -- "YYYY-MM-DD"
  "priceStale"     BOOLEAN NOT NULL DEFAULT false,
  "priceSource"    TEXT,
  "marketValue"    DOUBLE PRECISION,
  "closedAt"       TEXT,                          -- "YYYY-MM-DD" — posição zerada continua na tabela
  "asOf"           TEXT NOT NULL,                 -- pregão de referência do preço
  "syncedAt"       TIMESTAMP(3) NOT NULL,
  "createdAt"      TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt"      TIMESTAMP(3) NOT NULL,         -- @updatedAt: app-managed (sem default, p/ paridade c/ Prisma)
  CONSTRAINT "InvestmentPosition_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "InvestmentPosition_userId_fkey"
    FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE
);

CREATE INDEX IF NOT EXISTS "InvestmentPosition_userId_idx"
  ON "InvestmentPosition"("userId");

-- ---- InvestmentPortfolioSync ----------------------------------------
-- Uma linha por usuário. Sem ela não há como distinguir "nunca sincronizou"
-- de "sincronizou e a carteira está vazia" — as duas dariam zero posições.
CREATE TABLE IF NOT EXISTS "InvestmentPortfolioSync" (
  "id"                  TEXT NOT NULL,
  "userId"              TEXT NOT NULL,
  "subjectId"           TEXT NOT NULL,            -- id do titular no fin-core
  "asOf"                TEXT,
  "syncedAt"            TIMESTAMP(3) NOT NULL,
  -- false = o valor de mercado NÃO cobre a carteira inteira. Total parcial
  -- apresentado como total é a forma silenciosa de a tela mentir.
  "marketValueComplete" BOOLEAN NOT NULL DEFAULT true,
  "pricedPositions"     INTEGER NOT NULL DEFAULT 0,
  "unpricedPositions"   INTEGER NOT NULL DEFAULT 0,
  "stalePositions"      INTEGER NOT NULL DEFAULT 0,
  "openPositions"       INTEGER NOT NULL DEFAULT 0,
  "importedNotes"       INTEGER NOT NULL DEFAULT 0,
  "notesNeedingReview"  INTEGER NOT NULL DEFAULT 0,
  -- Avisos do fold em JSON. `SELL_EXCEEDS_POSITION` = venda sem a nota de
  -- compra correspondente: o excedente entra com custo ZERO e o lucro realizado
  -- sai inflado. Sem exibir isso, a tela mostra ganho que não existe.
  "foldWarnings"        TEXT,
  "lastError"           TEXT,
  "createdAt"           TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt"           TIMESTAMP(3) NOT NULL,    -- @updatedAt: app-managed
  CONSTRAINT "InvestmentPortfolioSync_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "InvestmentPortfolioSync_userId_fkey"
    FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE
);

CREATE UNIQUE INDEX IF NOT EXISTS "InvestmentPortfolioSync_userId_key"
  ON "InvestmentPortfolioSync"("userId");

-- Colunas adicionadas depois da primeira versão deste arquivo. O CREATE TABLE
-- acima só vale para banco onde a tabela ainda não existe; aqui é o caminho de
-- quem já rodou a versão anterior.
ALTER TABLE "InvestmentPortfolioSync" ADD COLUMN IF NOT EXISTS "foldWarnings" TEXT;

COMMIT;
