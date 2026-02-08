import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { auth } from "@/lib/auth";

export async function GET() {
  try {
    const session = await auth();
    if (!session?.user?.id) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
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

    // Build update object only with provided fields
    const updateData: Record<string, unknown> = {};
    if (body.checkInTime !== undefined) updateData.checkInTime = body.checkInTime;
    if (body.checkOutTime !== undefined) updateData.checkOutTime = body.checkOutTime;
    if (body.waterGoalMl !== undefined) updateData.waterGoalMl = body.waterGoalMl;
    if (body.dashboardLayout !== undefined) updateData.dashboardLayout = body.dashboardLayout;
    if (body.mealPlanDismissed !== undefined) updateData.mealPlanDismissed = body.mealPlanDismissed;
    if (body.macrosDismissed !== undefined) updateData.macrosDismissed = body.macrosDismissed;
    if (body.macroGoals !== undefined) updateData.macroGoals = body.macroGoals;
    if (body.openFinanceEnabled !== undefined) updateData.openFinanceEnabled = body.openFinanceEnabled;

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
      },
      update: updateData,
    });
    return NextResponse.json(settings);
  } catch (error) {
    return NextResponse.json({ error: "Failed to update settings" }, { status: 500 });
  }
}
