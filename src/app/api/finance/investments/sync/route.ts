/**
 * `POST /api/finance/investments/sync` — força a atualização da carteira.
 *
 * É o botão "Atualizar" da tela. O caminho normal é o cron da madrugada; esta
 * rota existe para o caso pontual — papel que passou a existir no cadastro
 * depois de um backfill, ou conferência logo após importar notas.
 */
import { NextResponse } from "next/server";
import { requireAuth, serverError } from "@/lib/api-helpers";
import { investmentsEnabledFor } from "@/lib/feature-flags";
import { finCoreConfigured } from "@/lib/fin-core-client";
import { syncPortfolio } from "@/lib/investments";

export async function POST() {
  const authed = await requireAuth();
  if (!authed.ok) return authed.response;

  if (!investmentsEnabledFor(authed.session.user.email) || !finCoreConfigured()) {
    return NextResponse.json(
      { error: "Carteira de investimentos indisponível.", code: "INVESTMENTS_DISABLED" },
      { status: 503 },
    );
  }

  try {
    const result = await syncPortfolio(authed.session.user.id);
    if (!result.ok) {
      return NextResponse.json(
        { error: "Não foi possível atualizar a carteira.", code: result.errorCode },
        { status: 503 },
      );
    }
    return NextResponse.json({ ok: true, positions: result.positions ?? 0 });
  } catch (error) {
    return serverError("sync investments", error);
  }
}
