import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { auth } from "@/lib/auth";
import { checkBadges } from "@/lib/badges";
import { currencySchema } from "@/lib/validations/finance";

export async function GET() {
  try {
    const session = await auth();
    if (!session?.user?.id) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const userExists = await prisma.user.findUnique({
      where: { id: session.user.id },
      select: { id: true },
    });
    if (!userExists) {
      return NextResponse.json({ error: "USER_NOT_FOUND" }, { status: 410 });
    }

    const settings = await prisma.settings.upsert({
      where: { userId: session.user.id },
      create: {
        userId: session.user.id,
        checkInTime: "06:00",
        checkOutTime: "22:00",
        waterGoalMl: 2500,
        dashboardLayout: null
      },
      update: {},
    });
    return NextResponse.json(settings);
  } catch (error) {
    return NextResponse.json({ error: "Failed to fetch settings" }, { status: 500 });
  }
}

export async function PUT(request: NextRequest) {
  try {
    const session = await auth();
    if (!session?.user?.id) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const body = await request.json();

    // Validate JSON field sizes (prevent payload abuse)
    const MAX_JSON_SIZE = 50_000; // 50KB
    for (const field of ["dashboardLayout", "macroGoals", "pageLayouts"]) {
      if (body[field] !== undefined && JSON.stringify(body[field]).length > MAX_JSON_SIZE) {
        return NextResponse.json(
          { error: `${field} excede o tamanho máximo permitido` },
          { status: 400 }
        );
      }
    }

    // Build update object only with provided fields
    const updateData: Record<string, unknown> = {};

    // Multi-moeda (unidade de conta, sem câmbio).
    // Valida `currency` contra o conjunto suportado (rejeita fora dele).
    let effectiveCurrency: string | null = null;
    if (body.currency !== undefined) {
      const parsed = currencySchema.safeParse(body.currency);
      if (!parsed.success) {
        return NextResponse.json(
          { error: "Moeda inválida. Use uma das suportadas." },
          { status: 400 },
        );
      }
      updateData.currency = parsed.data;
      effectiveCurrency = parsed.data;
    }
    if (body.currencyChosen !== undefined) updateData.currencyChosen = body.currencyChosen;

    if (body.checkInTime !== undefined) updateData.checkInTime = body.checkInTime;
    if (body.checkOutTime !== undefined) updateData.checkOutTime = body.checkOutTime;
    if (body.waterGoalMl !== undefined) updateData.waterGoalMl = body.waterGoalMl;
    if (body.dashboardLayout !== undefined) updateData.dashboardLayout = body.dashboardLayout;
    if (body.mealPlanDismissed !== undefined) updateData.mealPlanDismissed = body.mealPlanDismissed;
    if (body.macrosDismissed !== undefined) updateData.macrosDismissed = body.macrosDismissed;
    if (body.macroGoals !== undefined) updateData.macroGoals = body.macroGoals;
    if (body.openFinanceEnabled !== undefined) {
      // Gate Pluggy/Open Finance → BRL: Pluggy é sempre BRL; não permitir habilitar
      // em outra moeda para não somar BRL + outra unidade como se fossem a mesma.
      if (body.openFinanceEnabled === true) {
        const cur =
          effectiveCurrency ??
          (
            await prisma.settings.findUnique({
              where: { userId: session.user.id },
              select: { currency: true },
            })
          )?.currency ??
          "BRL";
        if (cur !== "BRL") {
          return NextResponse.json(
            { error: "Open Finance (Pluggy) só está disponível na moeda BRL." },
            { status: 409 },
          );
        }
      }
      updateData.openFinanceEnabled = body.openFinanceEnabled;
    }
    // Trocar para uma moeda != BRL desabilita Open Finance (mantém estado coerente).
    if (effectiveCurrency && effectiveCurrency !== "BRL") {
      updateData.openFinanceEnabled = false;
    }
    if (body.onboardingCompleted !== undefined) updateData.onboardingCompleted = body.onboardingCompleted;
    if (body.tutorialCompleted !== undefined) updateData.tutorialCompleted = body.tutorialCompleted;
    if (body.palette !== undefined) updateData.palette = body.palette;
    if (body.colorMode !== undefined) updateData.colorMode = body.colorMode;
    if (body.showBusinessFinances !== undefined) updateData.showBusinessFinances = body.showBusinessFinances;

    // Push (app) master toggle — canal preferido pós-refactor de canais
    if (body.pushEnabled !== undefined) updateData.pushEnabled = body.pushEnabled;

    // Ferramentas — avisos sonoros e metas de tempo dos cronômetros
    if (body.timerSoundEnabled !== undefined) updateData.timerSoundEnabled = !!body.timerSoundEnabled;
    if (body.timerSoundVolume !== undefined) {
      updateData.timerSoundVolume = Math.max(0, Math.min(100, Math.round(Number(body.timerSoundVolume) || 0)));
    }
    if (body.dailyWorkGoalMin !== undefined) {
      updateData.dailyWorkGoalMin = Math.max(0, Math.min(24 * 60, Math.round(Number(body.dailyWorkGoalMin) || 0)));
    }
    if (body.dailyRestGoalMin !== undefined) {
      updateData.dailyRestGoalMin = Math.max(0, Math.min(24 * 60, Math.round(Number(body.dailyRestGoalMin) || 0)));
    }

    // WhatsApp notification settings
    if (body.whatsappOptIn !== undefined) updateData.whatsappOptIn = body.whatsappOptIn;
    if (body.notifCheckIn !== undefined) updateData.notifCheckIn = body.notifCheckIn;
    if (body.notifCheckOut !== undefined) updateData.notifCheckOut = body.notifCheckOut;
    if (body.notifHabitReminder !== undefined) updateData.notifHabitReminder = body.notifHabitReminder;
    if (body.notifReminderDue !== undefined) updateData.notifReminderDue = body.notifReminderDue;
    if (body.notifStreakRisk !== undefined) updateData.notifStreakRisk = body.notifStreakRisk;
    if (body.notifDailySummary !== undefined) updateData.notifDailySummary = body.notifDailySummary;
    if (body.notifEventReminder !== undefined) updateData.notifEventReminder = body.notifEventReminder;
    if (body.notifEventReminder30 !== undefined) updateData.notifEventReminder30 = body.notifEventReminder30;
    if (body.notifEventReminder60 !== undefined) updateData.notifEventReminder60 = body.notifEventReminder60;
    if (body.notifEventReminder120 !== undefined) updateData.notifEventReminder120 = body.notifEventReminder120;
    if (body.notifMedicineReminder !== undefined) updateData.notifMedicineReminder = body.notifMedicineReminder;
    if (body.notifMedicineFollowup !== undefined) updateData.notifMedicineFollowup = body.notifMedicineFollowup;
    if (body.notifMedicineFollowup30 !== undefined) updateData.notifMedicineFollowup30 = body.notifMedicineFollowup30;
    if (body.notifMedicineFollowup60 !== undefined) updateData.notifMedicineFollowup60 = body.notifMedicineFollowup60;
    if (body.notifMedicineFollowup90 !== undefined) updateData.notifMedicineFollowup90 = body.notifMedicineFollowup90;
    if (body.notifHabitIncomplete !== undefined) updateData.notifHabitIncomplete = body.notifHabitIncomplete;
    if (body.notifAgendaMorning !== undefined) updateData.notifAgendaMorning = body.notifAgendaMorning;
    if (body.notifDailyInsight !== undefined) updateData.notifDailyInsight = body.notifDailyInsight;
    if (body.notifQuietStart !== undefined) updateData.notifQuietStart = body.notifQuietStart || null;
    if (body.notifQuietEnd !== undefined) updateData.notifQuietEnd = body.notifQuietEnd || null;
    if (body.nightRoutine !== undefined) updateData.nightRoutine = body.nightRoutine;
    // Finance notifications
    if (body.notifBudgetAlert !== undefined) updateData.notifBudgetAlert = body.notifBudgetAlert;
    if (body.notifUnusualSpend !== undefined) updateData.notifUnusualSpend = body.notifUnusualSpend;
    if (body.notifFinanceWeekly !== undefined) updateData.notifFinanceWeekly = body.notifFinanceWeekly;

    // Auto-detect night routine from check-in/check-out times
    if (body.checkInTime !== undefined || body.checkOutTime !== undefined) {
      const currentSettings = await prisma.settings.findUnique({
        where: { userId: session.user.id },
        select: { checkInTime: true, checkOutTime: true },
      });
      const ciTime = body.checkInTime ?? currentSettings?.checkInTime ?? "06:00";
      const coTime = body.checkOutTime ?? currentSettings?.checkOutTime ?? "22:00";
      const [ciH, ciM] = ciTime.split(":").map(Number);
      const [coH, coM] = coTime.split(":").map(Number);
      const ciMins = ciH * 60 + ciM;
      const coMins = coH * 60 + coM;
      // Night routine: check-out is before check-in (crosses midnight)
      if (coMins < ciMins && body.nightRoutine === undefined) {
        updateData.nightRoutine = true;
      } else if (coMins >= ciMins && body.nightRoutine === undefined) {
        updateData.nightRoutine = false;
      }
    }

    // pageLayouts: merge new keys into existing (don't overwrite other pages)
    if (body.pageLayouts !== undefined) {
      const existing = await prisma.settings.findUnique({
        where: { userId: session.user.id },
        select: { pageLayouts: true },
      });
      const currentPageLayouts = (existing?.pageLayouts as Record<string, unknown>) || {};
      updateData.pageLayouts = { ...currentPageLayouts, ...body.pageLayouts };
    }

    const settings = await prisma.settings.upsert({
      where: { userId: session.user.id },
      create: {
        userId: session.user.id,
        checkInTime: body.checkInTime || "06:00",
        checkOutTime: body.checkOutTime || "22:00",
        waterGoalMl: body.waterGoalMl || 2500,
        dashboardLayout: body.dashboardLayout || null,
        mealPlanDismissed: body.mealPlanDismissed || false,
        macrosDismissed: body.macrosDismissed || false,
        macroGoals: body.macroGoals || null,
        openFinanceEnabled: body.openFinanceEnabled || false,
        onboardingCompleted: body.onboardingCompleted || false,
        tutorialCompleted: body.tutorialCompleted || false,
        pageLayouts: body.pageLayouts || null,
        palette: body.palette || "violet",
        colorMode: body.colorMode || "dark",
        // Opt-ins de canal: `??` (não `||`) porque `pushEnabled:false` e
        // `whatsappOptIn:false` precisam ser graváveis quando o PUT do onboarding
        // é a 1ª escrita de Settings (sem GET antes criando a linha).
        pushEnabled: body.pushEnabled ?? true,
        whatsappOptIn: body.whatsappOptIn ?? false,
      },
      update: updateData,
    });

    // Check for Vampiro badge when night routine changes
    if (settings.nightRoutine) {
      checkBadges(session.user.id, "settings_update").catch(() => {});
    }

    return NextResponse.json(settings);
  } catch (error) {
    return NextResponse.json({ error: "Failed to update settings" }, { status: 500 });
  }
}
