import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { auth } from "@/lib/auth";
import { calculateLevel } from "@/lib/levels";
import { logAudit } from "@/lib/audit";
import { isAdmin } from "@/lib/admin";
import { requireActivePlan } from "@/lib/require-plan";

export async function POST(request: NextRequest) {
  try {
    const result = await requireActivePlan();
    if (result.blocked) return result.response;
    const session = result.session;

    const { templateId, characterId } = await request.json();

    if (!templateId && !characterId) {
      return NextResponse.json({ error: "templateId ou characterId obrigatório" }, { status: 400 });
    }

    const admin = isAdmin(session.user.email);

    // ─── CHARACTER PURCHASE ─────────────────────────────────
    if (characterId) {
      const character = await prisma.characterTemplate.findUnique({
        where: { id: characterId },
      });

      if (!character || !character.available) {
        return NextResponse.json({ error: "Personagem não encontrado ou indisponível" }, { status: 404 });
      }

      if (!admin && character.rarity === "exclusive") {
        return NextResponse.json({ error: "Este personagem não pode ser comprado" }, { status: 400 });
      }

      const existingChar = await prisma.userCharacterPurchase.findUnique({
        where: {
          userId_characterId: {
            userId: session.user.id,
            characterId,
          },
        },
      });

      if (existingChar) {
        return NextResponse.json({ error: "Você já possui este personagem" }, { status: 400 });
      }

      const stats = await prisma.userStats.findUnique({
        where: { userId: session.user.id },
        select: { totalCoins: true, totalXp: true },
      });

      if (!admin) {
        const userLevel = stats ? calculateLevel(stats.totalXp).level : 1;
        if (userLevel < character.requiredLevel) {
          return NextResponse.json(
            { error: "Nível insuficiente", required: character.requiredLevel, current: userLevel },
            { status: 400 }
          );
        }

        if (!stats || stats.totalCoins < character.priceCoins) {
          return NextResponse.json(
            { error: "Moedas insuficientes", required: character.priceCoins, available: stats?.totalCoins ?? 0 },
            { status: 400 }
          );
        }
      }

      const cost = admin ? 0 : character.priceCoins;

      // Purchase only — do NOT auto-equip. User must manually equip from inventory.
      const txOps: any[] = [
        prisma.userCharacterPurchase.create({
          data: {
            userId: session.user.id,
            characterId,
            paidCoins: cost,
            isFreeGift: admin,
          },
        }),
      ];
      if (cost > 0) {
        txOps.push(
          prisma.userStats.update({
            where: { userId: session.user.id },
            data: { totalCoins: { decrement: cost } },
          })
        );
      }
      const [purchase] = await prisma.$transaction(txOps);

      logAudit({ userId: session.user.id, action: "character_purchase", amount: -cost, field: "totalCoins", before: stats?.totalCoins ?? 0, after: (stats?.totalCoins ?? 0) - cost, source: admin ? "admin" : "shop", detail: `Personagem: ${character.name} (${character.rarity})${admin ? " [admin]" : ""}`, snapshot: true }).catch(() => {});

      return NextResponse.json({
        purchase: { id: purchase.id, characterId: purchase.characterId, paidCoins: purchase.paidCoins },
        character: { name: character.name, rarity: character.rarity, previewUrl: character.previewUrl },
        remainingCoins: (stats?.totalCoins ?? 0) - cost,
      });
    }

    // ─── ROOM PURCHASE (existing) ───────────────────────────
    const template = await prisma.roomTemplate.findUnique({
      where: { id: templateId },
    });

    if (!template || !template.available) {
      return NextResponse.json({ error: "Template não encontrado ou indisponível" }, { status: 404 });
    }

    if (!admin && template.rarity === "exclusive") {
      return NextResponse.json({ error: "Este quarto não pode ser comprado" }, { status: 400 });
    }

    const existing = await prisma.userRoomPurchase.findUnique({
      where: {
        userId_templateId: {
          userId: session.user.id,
          templateId,
        },
      },
    });

    if (existing) {
      return NextResponse.json({ error: "Você já possui este quarto" }, { status: 400 });
    }

    const stats = await prisma.userStats.findUnique({
      where: { userId: session.user.id },
      select: { totalCoins: true, totalXp: true },
    });

    if (!admin) {
      const userLevel = stats ? calculateLevel(stats.totalXp).level : 1;
      if (userLevel < template.requiredLevel) {
        return NextResponse.json(
          { error: "Nível insuficiente", required: template.requiredLevel, current: userLevel },
          { status: 400 }
        );
      }

      if (!stats || stats.totalCoins < template.priceCoins) {
        return NextResponse.json(
          {
            error: "Moedas insuficientes",
            required: template.priceCoins,
            available: stats?.totalCoins ?? 0,
          },
          { status: 400 }
        );
      }
    }

    const cost = admin ? 0 : template.priceCoins;

    // Purchase only — do NOT auto-equip. User must manually equip from inventory.
    const txOps2: any[] = [
      prisma.userRoomPurchase.create({
        data: {
          userId: session.user.id,
          templateId,
          paidCoins: cost,
          isFreeGift: admin,
        },
      }),
    ];
    if (cost > 0) {
      txOps2.push(
        prisma.userStats.update({
          where: { userId: session.user.id },
          data: { totalCoins: { decrement: cost } },
        })
      );
    }
    const [purchase] = await prisma.$transaction(txOps2);

    logAudit({ userId: session.user.id, action: "room_purchase", amount: -cost, field: "totalCoins", before: stats?.totalCoins ?? 0, after: (stats?.totalCoins ?? 0) - cost, source: admin ? "admin" : "shop", detail: `Quarto: ${template.name} (${template.rarity})${admin ? " [admin]" : ""}`, snapshot: true }).catch(() => {});

    return NextResponse.json({
      purchase: {
        id: purchase.id,
        templateId: purchase.templateId,
        paidCoins: purchase.paidCoins,
      },
      template: {
        name: template.name,
        rarity: template.rarity,
        previewUrl: template.previewUrl,
      },
      remainingCoins: (stats?.totalCoins ?? 0) - cost,
    });
  } catch (error) {
    console.error("Error purchasing room:", error);
    return NextResponse.json({ error: "Failed to purchase room" }, { status: 500 });
  }
}
