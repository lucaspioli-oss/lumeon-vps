import { NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import { prisma } from "@/lib/db";
import {
  ALL_MODULE_IDS,
  ALWAYS_ON_MODULES,
  PROFILES,
  type ModuleId,
  type ProfileId,
  getModulesForProfile,
  parseSelectedFeatures,
  serializeModules,
} from "@/lib/modules";

const VALID_MODULES = new Set<string>(ALL_MODULE_IDS);

function isProfileId(value: unknown): value is ProfileId {
  return typeof value === "string" && value in PROFILES;
}

/**
 * Entrega os presentes iniciais: todos os personagens starter e o primeiro
 * quarto common. Idempotente — pula o que já foi entregue.
 */
async function grantStarterGifts(userId: string): Promise<void> {
  const [starters, commonRoom] = await Promise.all([
    prisma.characterTemplate.findMany({
      where: { available: true, isStarter: true },
      select: { id: true },
      orderBy: { sortOrder: "asc" },
    }),
    prisma.roomTemplate.findFirst({
      where: { available: true, rarity: "common" },
      select: { id: true },
      orderBy: { sortOrder: "asc" },
    }),
  ]);

  // Personagens: cria UserCharacterPurchase para cada starter que o user
  // ainda não tem. createMany com skipDuplicates não funciona porque o
  // unique constraint é em (userId, characterId) — vamos checar manualmente.
  if (starters.length > 0) {
    const existing = await prisma.userCharacterPurchase.findMany({
      where: { userId, characterId: { in: starters.map((s) => s.id) } },
      select: { characterId: true },
    });
    const existingIds = new Set(existing.map((e) => e.characterId));
    const toCreate = starters.filter((s) => !existingIds.has(s.id));
    if (toCreate.length > 0) {
      await prisma.userCharacterPurchase.createMany({
        data: toCreate.map((s) => ({
          userId,
          characterId: s.id,
          paidCoins: 0,
          isFreeGift: true,
        })),
      });
    }
  }

  // Quarto: cria UserRoomPurchase + UserRoom se ainda não tem.
  if (commonRoom) {
    const existingRoomPurchase = await prisma.userRoomPurchase.findFirst({
      where: { userId, templateId: commonRoom.id },
      select: { id: true },
    });
    const existingUserRoom = await prisma.userRoom.findUnique({
      where: { userId },
      select: { id: true },
    });

    const ops: Parameters<typeof prisma.$transaction>[0] = [];
    if (!existingRoomPurchase) {
      ops.push(
        prisma.userRoomPurchase.create({
          data: {
            userId,
            templateId: commonRoom.id,
            paidCoins: 0,
            isFreeGift: true,
          },
        }),
      );
    }
    if (!existingUserRoom) {
      // Equipa o primeiro starter como personagem ativo se houver.
      const firstStarterId = starters[0]?.id;
      ops.push(
        prisma.userRoom.create({
          data: {
            userId,
            templateId: commonRoom.id,
            ...(firstStarterId ? { characterId: firstStarterId } : {}),
          },
        }),
      );
    }
    if (ops.length > 0) {
      await prisma.$transaction(ops);
    }
  }
}

export async function POST(request: Request) {
  try {
    const session = await auth();
    if (!session?.user?.id) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const body = await request.json().catch(() => ({}));

    let modules: ModuleId[];

    if (isProfileId(body.profile)) {
      // Novo shape: { profile, modules?: ModuleId[] }
      // Se vier `modules`, é a customização do usuário em cima do perfil.
      // Caso contrário, usa os módulos default do perfil.
      if (Array.isArray(body.modules)) {
        modules = body.modules.filter((id: unknown): id is ModuleId =>
          typeof id === "string" && VALID_MODULES.has(id),
        );
      } else {
        modules = getModulesForProfile(body.profile);
      }
    } else if (Array.isArray(body.selectedFeatures)) {
      // Shape antigo (backward compat): { selectedFeatures: string[] }
      // parseSelectedFeatures aplica legacy mapping (nutricao→refeicao, etc.)
      modules = parseSelectedFeatures(
        JSON.stringify(body.selectedFeatures),
      );
    } else {
      modules = [...ALWAYS_ON_MODULES];
    }

    const serialized = serializeModules(modules);

    // Concluir o wizard sempre fecha o onboarding (libera o /dash). Contas de
    // teste "always wizard" reabrem o wizard no próximo login via o reset no
    // jwt callback (src/lib/auth.ts) — não mantemos a flag false aqui, senão o
    // usuário fica preso em loop e nunca entra no app.
    await Promise.all([
      prisma.user.update({
        where: { id: session.user.id },
        data: {
          selectedFeatures: serialized,
          onboardingCompleted: true,
        },
      }),
      prisma.settings.upsert({
        where: { userId: session.user.id },
        create: { userId: session.user.id, onboardingCompleted: true },
        update: { onboardingCompleted: true },
      }),
    ]);

    // Entrega automática: todos os starters (Elizabeth + Mark) e o
    // primeiro quarto common (Quarto Adolescente). Idempotente — se já
    // estão entregues, não faz nada. Roda fora do Promise.all anterior
    // porque depende de checks de existência.
    await grantStarterGifts(session.user.id);

    return NextResponse.json({
      ok: true,
      profile: isProfileId(body.profile) ? body.profile : null,
      modules,
    });
  } catch (error) {
    console.error("Onboarding preferences error:", error);
    return NextResponse.json(
      { error: "Failed to save preferences" },
      { status: 500 },
    );
  }
}
