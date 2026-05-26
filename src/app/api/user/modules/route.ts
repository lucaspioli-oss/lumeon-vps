import { NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import { prisma } from "@/lib/db";
import {
  ALL_MODULE_IDS,
  MODULES,
  type ModuleId,
  getEnabledModules,
  parseSelectedFeatures,
  serializeModules,
} from "@/lib/modules";

const VALID_MODULES = new Set<string>(ALL_MODULE_IDS);

/* ------------------------------------------------------------------ */
/*  GET — lista módulos ativos do usuário atual                        */
/* ------------------------------------------------------------------ */
export async function GET() {
  const session = await auth();
  if (!session?.user?.id) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const user = await prisma.user.findUnique({
    where: { id: session.user.id },
    select: { selectedFeatures: true, onboardingCompleted: true },
  });

  if (!user) {
    return NextResponse.json({ error: "Not found" }, { status: 404 });
  }

  return NextResponse.json({
    enabled: getEnabledModules(user),
    onboardingCompleted: !!user.onboardingCompleted,
  });
}

/* ------------------------------------------------------------------ */
/*  PUT — toggle individual { moduleId, enabled }                      */
/*        OU bulk update { modules: ModuleId[] }                       */
/* ------------------------------------------------------------------ */
export async function PUT(request: Request) {
  const session = await auth();
  if (!session?.user?.id) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const body = await request.json().catch(() => ({}));

  const user = await prisma.user.findUnique({
    where: { id: session.user.id },
    select: { selectedFeatures: true, onboardingCompleted: true },
  });

  if (!user) {
    return NextResponse.json({ error: "Not found" }, { status: 404 });
  }

  let next: ModuleId[];

  if (Array.isArray(body.modules)) {
    // Bulk update
    next = body.modules.filter(
      (id: unknown): id is ModuleId =>
        typeof id === "string" && VALID_MODULES.has(id),
    );
  } else if (
    typeof body.moduleId === "string" &&
    VALID_MODULES.has(body.moduleId) &&
    typeof body.enabled === "boolean"
  ) {
    // Toggle individual
    const moduleId = body.moduleId as ModuleId;

    if (MODULES[moduleId].alwaysOn && !body.enabled) {
      return NextResponse.json(
        {
          error: "Este módulo é parte do núcleo do Lumeon e não pode ser desativado.",
        },
        { status: 400 },
      );
    }

    const current = new Set<ModuleId>(parseSelectedFeatures(user.selectedFeatures));
    if (body.enabled) {
      current.add(moduleId);
    } else {
      current.delete(moduleId);
    }
    next = Array.from(current);
  } else {
    return NextResponse.json(
      { error: "Body inválido — envie { modules } ou { moduleId, enabled }" },
      { status: 400 },
    );
  }

  const serialized = serializeModules(next);

  await prisma.user.update({
    where: { id: session.user.id },
    data: { selectedFeatures: serialized },
  });

  return NextResponse.json({
    ok: true,
    enabled: getEnabledModules({
      selectedFeatures: serialized,
      onboardingCompleted: user.onboardingCompleted,
    }),
  });
}
