/**
 * `GET /api/finance/investments` — a carteira, no contrato que o app iOS espera.
 *
 * É a rota que tira a `InvestmentPortfolioScreen` do estado "fonte não
 * conectada" e faz o slot "Investido" do hero parar de mostrar travessão.
 *
 * ⚠️ Nunca devolver 404 para quem simplesmente não tem posições: o cliente lê
 * 404 (e qualquer 4xx/5xx) como "backend fora do ar" e cai justamente no estado
 * que esta rota existe para eliminar. Carteira vazia é `200` com
 * `totalInvested: 0` e `breakdowns: []`.
 */
import { NextRequest, NextResponse } from "next/server";
import { requireAuth, serverError } from "@/lib/api-helpers";
import { investmentsEnabledFor } from "@/lib/feature-flags";
import { finCoreConfigured } from "@/lib/fin-core-client";
import { pickLocale } from "@/lib/locale";
import { buildAppPayload, readPortfolio, syncPortfolio } from "@/lib/investments";

export async function GET(request: NextRequest) {
  const authed = await requireAuth();
  if (!authed.ok) return authed.response;

  // Fora do gate, 503 é deliberado. Um `200` com carteira vazia diria "você não
  // tem posições" a quem nem tem a feature — o 503 mantém o app no estado
  // "fonte não conectada", que é a verdade.
  if (!investmentsEnabledFor(authed.session.user.email) || !finCoreConfigured()) {
    return NextResponse.json(
      { error: "Carteira de investimentos indisponível.", code: "INVESTMENTS_DISABLED" },
      { status: 503 },
    );
  }

  try {
    const userId = authed.session.user.id;
    let snapshot = await readPortfolio(userId);

    // Primeiro acesso: ninguém sincronizou ainda. Sincroniza agora — se falhar,
    // 503, porque devolver vazio afirmaria uma carteira zerada que não foi
    // verificada.
    if (!snapshot.state) {
      const sync = await syncPortfolio(userId);
      if (!sync.ok) {
        return NextResponse.json(
          { error: "Não foi possível carregar a carteira.", code: "INVESTMENTS_UNAVAILABLE" },
          { status: 503 },
        );
      }
      snapshot = await readPortfolio(userId);
    }

    const locale = pickLocale(request.headers.get("accept-language"));
    return NextResponse.json(buildAppPayload(snapshot, locale));
  } catch (error) {
    return serverError("load investments", error);
  }
}
