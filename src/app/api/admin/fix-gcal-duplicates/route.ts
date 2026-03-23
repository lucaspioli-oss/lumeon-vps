import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { auth } from "@/lib/auth";
import { isAdmin } from "@/lib/admin";
import { getAuthedClient } from "@/lib/google-calendar";
import { google } from "googleapis";

export const dynamic = "force-dynamic";

// Endpoint temporário para limpar eventos duplicados no Google Calendar
// Uso: GET /api/admin/fix-gcal-duplicates?userId=xxx&dry=true (só lista)
//      GET /api/admin/fix-gcal-duplicates?userId=xxx             (deleta)

export async function GET(request: Request) {
  const session = await auth();
  if (!session?.user?.email || !isAdmin(session.user.email)) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const { searchParams } = new URL(request.url);
  const userId = searchParams.get("userId");
  const dry = searchParams.get("dry") !== "false"; // padrão: dry=true (seguro)

  if (!userId) {
    return NextResponse.json({ error: "userId obrigatório" }, { status: 400 });
  }

  const client = await getAuthedClient(userId);
  if (!client) {
    return NextResponse.json({ error: "Usuário sem Google Calendar conectado" }, { status: 404 });
  }

  const calendar = google.calendar({ version: "v3", auth: client.oauth2Client });

  // 1. Busca todos os googleEventIds válidos no DB local
  const localEvents = await prisma.event.findMany({
    where: { userId, googleEventId: { not: null } },
    select: { id: true, googleEventId: true, title: true, startDate: true, startTime: true },
  });
  const validGoogleIds = new Set(localEvents.map(e => e.googleEventId!));

  // 2. Lista todos os eventos do Google Calendar (até 2500)
  let allGoogleEvents: Array<{ id: string; summary?: string | null; start?: { date?: string | null; dateTime?: string | null } }> = [];
  let pageToken: string | undefined;

  do {
    const res = await calendar.events.list({
      calendarId: "primary",
      maxResults: 250,
      singleEvents: true,
      pageToken,
      timeMin: new Date("2020-01-01").toISOString(),
    });
    allGoogleEvents = allGoogleEvents.concat(res.data.items || []);
    pageToken = res.data.nextPageToken ?? undefined;
  } while (pageToken);

  // 3. Agrupa por título + data de início para encontrar duplicatas
  const grouped = new Map<string, typeof allGoogleEvents>();
  for (const evt of allGoogleEvents) {
    if (!evt.id) continue;
    const startKey = evt.start?.dateTime?.slice(0, 16) || evt.start?.date || "";
    const key = `${(evt.summary || "").trim().toLowerCase()}|${startKey}`;
    if (!grouped.has(key)) grouped.set(key, []);
    grouped.get(key)!.push(evt);
  }

  // 4. Para cada grupo com duplicatas, decide qual manter
  const toDelete: Array<{ id: string; summary?: string | null; start?: string }> = [];
  const toKeep: Array<{ id: string; summary?: string | null; linkedLocal: boolean }> = [];

  for (const [, group] of grouped) {
    if (group.length <= 1) continue; // sem duplicata

    // Prefere manter o que está linkado ao DB local
    const linked = group.find(e => e.id && validGoogleIds.has(e.id));
    const keepId = linked?.id ?? group[0].id;

    for (const evt of group) {
      if (evt.id === keepId) {
        toKeep.push({ id: evt.id!, summary: evt.summary, linkedLocal: !!linked });
      } else {
        toDelete.push({
          id: evt.id!,
          summary: evt.summary,
          start: evt.start?.dateTime || evt.start?.date || undefined,
        });
      }
    }
  }

  if (dry) {
    return NextResponse.json({
      mode: "DRY RUN — nenhuma alteração feita",
      totalGoogleEvents: allGoogleEvents.length,
      localLinkedEvents: localEvents.length,
      duplicateGroups: toDelete.length > 0 ? toDelete.length : 0,
      toDelete,
      toKeep,
      hint: "Para executar a limpeza, adicione &dry=false na URL",
    });
  }

  // 5. Deleta os duplicados
  const deleted: string[] = [];
  const errors: Array<{ id: string; error: string }> = [];

  for (const evt of toDelete) {
    try {
      await calendar.events.delete({ calendarId: "primary", eventId: evt.id });
      deleted.push(evt.id);
    } catch (e: unknown) {
      const msg = e instanceof Error ? e.message : String(e);
      errors.push({ id: evt.id, error: msg });
    }
  }

  return NextResponse.json({
    mode: "EXECUTADO",
    totalGoogleEvents: allGoogleEvents.length,
    duplicatesFound: toDelete.length,
    deleted: deleted.length,
    errors,
    deletedIds: deleted,
  });
}
