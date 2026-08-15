/**
 * Handlers das rotas de conexão, um por verbo, parametrizados pela marca.
 *
 * Os arquivos em `src/app/api/{whoop,polar}/*` são de duas linhas e só apontam para
 * cá: o PATH é por marca (paridade literal com `/api/strava/*`, que é o que o
 * cliente Flutter já sabe consumir) e a LÓGICA é uma só.
 */

import { NextRequest, NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { requireActivePlan } from "@/lib/require-plan";
import { checkBadges } from "@/lib/badges";
import { authorizeUrl, exchangeCode } from "./tokens";
import { syncWearable } from "./sync";
import { fetchWhoopProfile } from "./whoop";
import { registerPolarUser } from "./polar";
import {
  callbackRedirect,
  PROVIDERS,
  type WearableProvider,
  type WearableStatus,
} from "./types";

/** Backfill inicial: sem ~30 dias, a correlação fica muda por três semanas. */
const INITIAL_BACKFILL_DAYS = 30;

function disconnected(provider: WearableProvider): WearableStatus {
  return {
    connected: false,
    athleteName: null,
    profileImageUrl: null,
    lastSyncAt: null,
    configured: Boolean(PROVIDERS[provider].clientId()),
  };
}

// ─── GET /api/{provider}/status ──────────────────────────────

export function makeStatusHandler(provider: WearableProvider) {
  return async function GET() {
    try {
      const session = await auth();
      if (!session?.user?.id) {
        return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
      }

      const integration = await prisma.wearableIntegration.findUnique({
        where: { userId_provider: { userId: session.user.id, provider } },
      });

      // `needs_reauth` responde desconectado de propósito: o shape fica intacto e o
      // usuário vê o botão de conectar, em vez de um "conectado" que não recebe dado.
      if (!integration || integration.status !== "active") {
        return NextResponse.json(disconnected(provider));
      }

      const name = [integration.firstName, integration.lastName].filter(Boolean).join(" ");

      return NextResponse.json({
        connected: true,
        configured: Boolean(PROVIDERS[provider].clientId()),
        athleteName: name || PROVIDERS[provider].label,
        // Null quando a fonte não expõe (o Whoop não expõe foto). O campo continua
        // no JSON — some daqui e cada marca vira uma tela nova no app.
        profileImageUrl: integration.profileImageUrl,
        lastSyncAt: integration.lastSyncAt?.toISOString() ?? null,
      } satisfies WearableStatus);
    } catch {
      return NextResponse.json(disconnected(provider));
    }
  };
}

// ─── GET /api/{provider}/connect ─────────────────────────────

export function makeConnectHandler(provider: WearableProvider) {
  return async function GET() {
    try {
      const session = await auth();
      if (!session?.user?.id) {
        return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
      }

      if (!PROVIDERS[provider].clientId()) {
        console.error(`[wearables] ${provider}: credenciais ausentes no .env`);
        return NextResponse.json({ error: "Integration not configured" }, { status: 503 });
      }

      return NextResponse.json({ url: authorizeUrl(provider, session.user.id) });
    } catch (error) {
      console.error(`[wearables] ${provider} connect error:`, error);
      return NextResponse.json({ error: "Failed to generate auth URL" }, { status: 500 });
    }
  };
}

// ─── GET /api/{provider}/callback ────────────────────────────

export function makeCallbackHandler(provider: WearableProvider) {
  return async function GET(request: NextRequest) {
    const back = (outcome: string, reason?: string) =>
      NextResponse.redirect(
        new URL(callbackRedirect(provider, outcome, reason), process.env.NEXTAUTH_URL!)
      );

    try {
      const { searchParams } = new URL(request.url);
      const code = searchParams.get("code");
      const state = searchParams.get("state"); // userId
      const error = searchParams.get("error");

      if (error) return back("error", error);
      if (!code || !state) return back("error", "missing_params");

      const user = await prisma.user.findUnique({ where: { id: state }, select: { id: true } });
      if (!user) return back("error", "invalid_user");

      const tokens = await exchangeCode(provider, code);
      if (!tokens.accessToken) return back("error", "no_tokens");

      // O Whoop não devolve o id do usuário na troca do código; o Polar devolve, mas
      // exige registrar o usuário no AccessLink antes de entregar qualquer dado.
      const profile =
        provider === "whoop"
          ? await fetchWhoopProfile(tokens.accessToken)
          : await registerPolarUser(tokens.accessToken, state);

      const data = {
        externalUserId: profile.externalUserId,
        accessToken: tokens.accessToken,
        refreshToken: tokens.refreshToken,
        tokenExpiry: tokens.expiresAt,
        scope: tokens.scope ?? PROVIDERS[provider].scope,
        status: "active",
        firstName: profile.firstName,
        lastName: profile.lastName,
        // O Whoop não expõe foto de perfil: o valor é nulo, o campo existe.
        profileImageUrl: null,
      };

      await prisma.wearableIntegration.upsert({
        where: { userId_provider: { userId: state, provider } },
        create: { userId: state, provider, ...data },
        update: data,
      });

      checkBadges(state, "strava").catch(() => {});

      // Backfill em background, como no Strava — o usuário não espera na tela.
      syncWearable(state, provider, INITIAL_BACKFILL_DAYS).catch((err) =>
        console.error(`[wearables] ${provider}: backfill inicial falhou:`, err)
      );

      return back("success");
    } catch (error) {
      console.error(`[wearables] ${provider} callback error:`, error);
      return back("error", "callback_failed");
    }
  };
}

// ─── POST /api/{provider}/sync ───────────────────────────────

export function makeSyncHandler(provider: WearableProvider) {
  return async function POST() {
    try {
      const result = await requireActivePlan();
      if (result.blocked) return result.response;

      const synced = await syncWearable(result.session.user.id, provider, INITIAL_BACKFILL_DAYS);
      return NextResponse.json({ ok: true, synced: synced.signals + synced.workouts });
    } catch (error) {
      console.error(`[wearables] ${provider} sync error:`, error);
      return NextResponse.json({ error: "Failed to sync" }, { status: 500 });
    }
  };
}

// ─── POST /api/{provider}/disconnect ─────────────────────────

export function makeDisconnectHandler(provider: WearableProvider) {
  return async function POST() {
    try {
      const result = await requireActivePlan();
      if (result.blocked) return result.response;
      const userId = result.session.user.id;

      const integration = await prisma.wearableIntegration.findUnique({
        where: { userId_provider: { userId, provider } },
      });

      // Desregistrar do AccessLink é o que faz o Polar parar de mandar webhook para
      // esta conta. Falha aqui não é crítica — o vínculo local some de qualquer forma.
      if (integration && provider === "polar") {
        await fetch(`https://www.polaraccesslink.com/v3/users/${integration.externalUserId}`, {
          method: "DELETE",
          headers: { Authorization: `Bearer ${integration.accessToken}` },
        }).catch(() => {});
      }

      await prisma.wearableIntegration.deleteMany({ where: { userId, provider } });

      // Os sinais já coletados FICAM: são histórico do usuário, e apagá-los zeraria
      // a janela de correlação se ele reconectar.
      return NextResponse.json({ ok: true });
    } catch (error) {
      console.error(`[wearables] ${provider} disconnect error:`, error);
      return NextResponse.json({ error: "Failed to disconnect" }, { status: 500 });
    }
  };
}
