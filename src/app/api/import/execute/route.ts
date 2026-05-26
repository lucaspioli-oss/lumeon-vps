import { NextRequest, NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { requireActivePlan } from "@/lib/require-plan";
import type { ClassifiedGroup } from "@/lib/import-classifier";

interface SheetData {
  name: string;
  headers: string[];
  rows: string[][];
  totalRows: number;
}

// Normaliza data para YYYY-MM-DD
function normalizeDate(raw: string, format?: string): string | null {
  if (!raw || raw.trim() === "") return null;
  const s = raw.trim();

  // Ja e YYYY-MM-DD
  if (/^\d{4}-\d{2}-\d{2}$/.test(s)) return s;

  // DD/MM/YYYY ou DD-MM-YYYY
  const dmyMatch = s.match(/^(\d{1,2})[/\-.](\d{1,2})[/\-.](\d{4})$/);
  if (dmyMatch) {
    const [, d, m, y] = dmyMatch;
    return `${y}-${m.padStart(2, "0")}-${d.padStart(2, "0")}`;
  }

  // MM/DD/YYYY (US format) - so se explicitamente indicado
  if (format === "MM/DD/YYYY") {
    const mdyMatch = s.match(/^(\d{1,2})[/\-.](\d{1,2})[/\-.](\d{4})$/);
    if (mdyMatch) {
      const [, m, d, y] = mdyMatch;
      return `${y}-${m.padStart(2, "0")}-${d.padStart(2, "0")}`;
    }
  }

  // YYYY/MM/DD
  const ymdMatch = s.match(/^(\d{4})[/\-.](\d{1,2})[/\-.](\d{1,2})$/);
  if (ymdMatch) {
    const [, y, m, d] = ymdMatch;
    return `${y}-${m.padStart(2, "0")}-${d.padStart(2, "0")}`;
  }

  // Tenta Date.parse como fallback
  const parsed = new Date(s);
  if (!isNaN(parsed.getTime())) return parsed.toISOString().split("T")[0];

  return null;
}

// Normaliza valor monetario
function normalizeAmount(raw: string): number | null {
  if (!raw || raw.trim() === "") return null;
  let s = raw.trim().replace(/[R$\s]/g, "");
  // Formato BR: 1.234,56 -> 1234.56
  if (s.includes(",") && s.includes(".")) {
    s = s.replace(/\./g, "").replace(",", ".");
  } else if (s.includes(",")) {
    s = s.replace(",", ".");
  }
  const n = parseFloat(s);
  return isNaN(n) ? null : n;
}

// Placeholders que a IA as vezes retorna para campos nao mapeados — devem ser ignorados
const UNMAPPED_PLACEHOLDERS = new Set([
  "unmapped", "unclassified", "n/a", "na", "none", "null", "undefined", "-", "",
]);

function isUnmapped(colName: string | undefined | null): boolean {
  if (!colName) return true;
  return UNMAPPED_PLACEHOLDERS.has(colName.toLowerCase().trim());
}

function getCol(row: string[], headers: string[], colName: string): string {
  if (isUnmapped(colName)) return "";
  const idx = headers.findIndex(h => h.toLowerCase().trim() === colName.toLowerCase().trim());
  return idx >= 0 ? (row[idx] || "") : "";
}

function getColMapped(row: string[], headers: string[], mapping: Record<string, string>, field: string): string {
  const colName = mapping[field];
  if (isUnmapped(colName)) return "";
  return getCol(row, headers, colName);
}

export async function POST(request: NextRequest) {
  try {
    const session = await auth();
    if (!session?.user?.id) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const planCheck = await requireActivePlan();
    if (planCheck.blocked) return planCheck.response;

    const body = await request.json();
    const { groups, sheets, selectedModules } = body as {
      groups: ClassifiedGroup[];
      sheets: SheetData[];
      selectedModules?: string[];
    };

    const userId = session.user.id;
    const results: { module: string; imported: number; skipped: number; errors: number }[] = [];

    for (const group of groups) {
      // Se o usuario selecionou modulos especificos, pula os nao selecionados
      if (selectedModules && !selectedModules.includes(group.module)) continue;

      const sheet = sheets.find(s => s.name === group.sheetName);
      if (!sheet) continue;

      const mapping = group.columnMapping || {};
      const dateFormat =
        (group as { dateFormat?: string }).dateFormat || mapping.dateFormat;
      let imported = 0;
      let skipped = 0;
      let errors = 0;

      switch (group.module) {
        case "financas": {
          // Busca ou cria categorias do usuario
          const existingCats = await prisma.category.findMany({ where: { userId } });
          const catMap = new Map(existingCats.map(c => [c.name.toLowerCase(), c.id]));

          async function getOrCreateCategory(name: string): Promise<string> {
            const key = name.toLowerCase().trim() || "outros";
            if (catMap.has(key)) return catMap.get(key)!;
            const cat = await prisma.category.create({
              data: { name: key.charAt(0).toUpperCase() + key.slice(1), emoji: "📁", color: "#6B7280", userId },
            });
            catMap.set(key, cat.id);
            return cat.id;
          }

          for (const row of sheet.rows) {
            try {
              const dateRaw =
                getColMapped(row, sheet.headers, mapping, "date") ||
                getColMapped(row, sheet.headers, mapping, "transaction_date") ||
                getColMapped(row, sheet.headers, mapping, "posted_date");
              const date = normalizeDate(dateRaw, dateFormat);
              if (!date) { skipped++; continue; }

              const description = getColMapped(row, sheet.headers, mapping, "description");
              if (!description.trim()) { skipped++; continue; }

              const amountRaw = getColMapped(row, sheet.headers, mapping, "amount");
              const amount = normalizeAmount(amountRaw);
              if (amount === null) { skipped++; continue; }

              const catName = getColMapped(row, sheet.headers, mapping, "category") || "Outros";
              const categoryId = await getOrCreateCategory(catName);
              const type = amount < 0 ? "expense" : "income";

              // Dedup: mesmo usuario + data + descricao + valor
              const existing = await prisma.transaction.findFirst({
                where: { userId, date, note: description, amount: Math.abs(amount) },
              });
              if (existing) { skipped++; continue; }

              await prisma.transaction.create({
                data: { userId, date, note: description, amount: Math.abs(amount), type, categoryId },
              });
              imported++;
            } catch { errors++; }
          }
          break;
        }

        case "habitos": {
          // Habitos: cria o habito e insere completions
          const pickMapped = (...keys: string[]) => keys.map(k => mapping[k]).find(v => !isUnmapped(v));
          const habitNameCol = pickMapped("name", "habit", "title");
          // Multi-date wide format requer >=2 colunas de data distintas (ex: completion_date_1, completion_date_2).
          // Uma unica completion_date significa formato narrow (cada linha = 1 completion).
          const wideDatesCols = Object.entries(mapping).filter(
            ([k, v]) => /^completion_date_\d+$/.test(k) && !isUnmapped(v)
          );
          const useWideFormat = !!habitNameCol && wideDatesCols.length >= 2;
          const datesCols = wideDatesCols;

          if (useWideFormat) {
            // Formato: cada linha e um habito com datas de conclusao
            for (const row of sheet.rows) {
              try {
                const name = getCol(row, sheet.headers, habitNameCol);
                if (!name.trim()) { skipped++; continue; }

                // Dedup
                const existing = await prisma.habit.findFirst({ where: { userId, name: name.trim() } });
                if (existing) { skipped++; continue; }

                const habit = await prisma.habit.create({
                  data: { userId, name: name.trim(), icon: "📌", monthlyGoal: 30, category: "general" },
                });

                // Insere completions se houver datas
                for (const [, colName] of datesCols) {
                  const dateRaw = getCol(row, sheet.headers, colName);
                  const date = normalizeDate(dateRaw, dateFormat);
                  if (date) {
                    await prisma.completion.create({
                      data: { habitId: habit.id, userId, date },
                    }).catch(() => {}); // ignora duplicatas
                  }
                }
                imported++;
              } catch { errors++; }
            }
          } else {
            // Formato: linhas com habito + data (cada linha = 1 completion)
            const nameCol = pickMapped("habit_name", "name", "habit", "title") ?? sheet.headers[0];
            const dateCol = pickMapped("date", "completion_date", "completed_at", "completed_on") ?? sheet.headers[1];
            const habitCache = new Map<string, string>();

            for (const row of sheet.rows) {
              try {
                const name = getCol(row, sheet.headers, nameCol);
                const dateRaw = getCol(row, sheet.headers, dateCol);
                if (!name.trim() || !dateRaw) { skipped++; continue; }

                const date = normalizeDate(dateRaw, dateFormat);
                if (!date) { skipped++; continue; }

                let habitId = habitCache.get(name.trim().toLowerCase());
                if (!habitId) {
                  let habit = await prisma.habit.findFirst({ where: { userId, name: name.trim() } });
                  if (!habit) {
                    habit = await prisma.habit.create({
                      data: { userId, name: name.trim(), icon: "📌", monthlyGoal: 30, category: "general" },
                    });
                  }
                  habitId = habit.id;
                  habitCache.set(name.trim().toLowerCase(), habitId);
                }

                await prisma.completion.create({
                  data: { habitId, userId, date },
                }).catch(() => { skipped++; }); // ignora duplicatas (@@unique)
                imported++;
              } catch { errors++; }
            }
          }
          break;
        }

        case "tarefas": {
          for (const row of sheet.rows) {
            try {
              const title = getColMapped(row, sheet.headers, mapping, "title") || getColMapped(row, sheet.headers, mapping, "name");
              if (!title.trim()) { skipped++; continue; }

              const dateRaw =
                getColMapped(row, sheet.headers, mapping, "date") ||
                getColMapped(row, sheet.headers, mapping, "due_date") ||
                getColMapped(row, sheet.headers, mapping, "deadline") ||
                getColMapped(row, sheet.headers, mapping, "due");
              const date = normalizeDate(dateRaw, dateFormat) || new Date().toISOString().split("T")[0];

              const completedRaw = (getColMapped(row, sheet.headers, mapping, "completed") || getColMapped(row, sheet.headers, mapping, "status")).toLowerCase();
              const completed = ["true", "1", "sim", "yes", "done", "concluida", "concluido", "x", "✓", "✅"].includes(completedRaw.trim());

              const priorityRaw = (getColMapped(row, sheet.headers, mapping, "priority") || "medium").toLowerCase();
              const priority = ["alta", "high", "urgent", "urgente", "critico"].includes(priorityRaw) ? "high"
                : ["baixa", "low"].includes(priorityRaw) ? "low" : "medium";

              const description = getColMapped(row, sheet.headers, mapping, "description") || undefined;

              // Dedup
              const existing = await prisma.task.findFirst({ where: { userId, title: title.trim(), date } });
              if (existing) { skipped++; continue; }

              await prisma.task.create({
                data: { userId, title: title.trim(), date, completed, completedAt: completed ? new Date() : undefined, priority, description, type: "normal" },
              });
              imported++;
            } catch { errors++; }
          }
          break;
        }

        case "refeicoes": {
          for (const row of sheet.rows) {
            try {
              const description = getColMapped(row, sheet.headers, mapping, "description") || getColMapped(row, sheet.headers, mapping, "name");
              if (!description.trim()) { skipped++; continue; }

              const dateRaw = getColMapped(row, sheet.headers, mapping, "date");
              const date = normalizeDate(dateRaw, dateFormat) || new Date().toISOString().split("T")[0];

              const typeRaw = (getColMapped(row, sheet.headers, mapping, "type") || getColMapped(row, sheet.headers, mapping, "meal_type") || "almoco").toLowerCase();
              const type = ["cafe", "cafe da manha", "breakfast", "manha"].some(t => typeRaw.includes(t)) ? "breakfast"
                : ["almoco", "lunch"].some(t => typeRaw.includes(t)) ? "lunch"
                : ["janta", "jantar", "dinner"].some(t => typeRaw.includes(t)) ? "dinner"
                : "snack";

              const calories = parseInt(getColMapped(row, sheet.headers, mapping, "calories") || "0") || undefined;
              const protein = parseFloat(getColMapped(row, sheet.headers, mapping, "protein") || "0") || undefined;
              const carbs = parseFloat(getColMapped(row, sheet.headers, mapping, "carbs") || "0") || undefined;
              const fat = parseFloat(getColMapped(row, sheet.headers, mapping, "fat") || "0") || undefined;

              // Dedup: mesmo usuario + data + tipo + descricao
              const existing = await prisma.meal.findFirst({
                where: { userId, date, type, note: description.trim() },
              });
              if (existing) { skipped++; continue; }

              await prisma.meal.create({
                data: {
                  userId, date, type, quality: "balanced",
                  note: description.trim(),
                  caloriesKcal: calories, proteinG: protein, carbsG: carbs, fatG: fat,
                },
              });
              imported++;
            } catch { errors++; }
          }
          break;
        }

        case "agua": {
          // Datas vistas DURANTE esta importacao — primeira ocorrencia sobrescreve
          // (idempotente vs re-importacao); demais ocorrencias somam (varias linhas/dia)
          const seenDates = new Set<string>();
          for (const row of sheet.rows) {
            try {
              const dateRaw = getColMapped(row, sheet.headers, mapping, "date");
              const date = normalizeDate(dateRaw, dateFormat) || new Date().toISOString().split("T")[0];

              const mlRaw = getColMapped(row, sheet.headers, mapping, "amount") || getColMapped(row, sheet.headers, mapping, "ml") || getColMapped(row, sheet.headers, mapping, "quantity");
              let ml = parseInt(mlRaw) || 0;
              if (ml > 0 && ml < 50) ml *= 1000; // Provavelmente em litros

              if (ml <= 0) { skipped++; continue; }

              const firstSeen = !seenDates.has(date);
              seenDates.add(date);

              await prisma.waterIntake.upsert({
                where: { userId_date: { userId, date } },
                update: firstSeen ? { milliliters: ml } : { milliliters: { increment: ml } },
                create: { userId, date, milliliters: ml },
              });
              imported++;
            } catch { errors++; }
          }
          break;
        }

        case "eventos": {
          for (const row of sheet.rows) {
            try {
              const title = getColMapped(row, sheet.headers, mapping, "title") || getColMapped(row, sheet.headers, mapping, "name");
              if (!title.trim()) { skipped++; continue; }

              const dateRaw = getColMapped(row, sheet.headers, mapping, "date") || getColMapped(row, sheet.headers, mapping, "start_date");
              const startDate = normalizeDate(dateRaw, dateFormat) || new Date().toISOString().split("T")[0];
              const endDate = normalizeDate(getColMapped(row, sheet.headers, mapping, "end_date"), dateFormat) || startDate;

              const startTime = getColMapped(row, sheet.headers, mapping, "start_time") || getColMapped(row, sheet.headers, mapping, "time") || "09:00";
              const endTime = getColMapped(row, sheet.headers, mapping, "end_time") || "10:00";
              const description = getColMapped(row, sheet.headers, mapping, "description") || undefined;

              // Dedup
              const existing = await prisma.event.findFirst({ where: { userId, title: title.trim(), startDate } });
              if (existing) { skipped++; continue; }

              await prisma.event.create({
                data: { userId, title: title.trim(), startDate, endDate, startTime, endTime, description },
              });
              imported++;
            } catch { errors++; }
          }
          break;
        }
      }

      results.push({ module: group.module, imported, skipped, errors });
    }

    const totalImported = results.reduce((s, r) => s + r.imported, 0);
    const totalSkipped = results.reduce((s, r) => s + r.skipped, 0);

    return NextResponse.json({ success: true, results, totalImported, totalSkipped });
  } catch (error) {
    console.error("[import/execute] Error:", error);
    return NextResponse.json({
      error: error instanceof Error ? error.message : "Erro ao importar dados",
    }, { status: 500 });
  }
}
