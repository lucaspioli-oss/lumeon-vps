import { prisma } from "@/lib/db";
import { sendAdminAlert } from "@/lib/alerts";
import { getMetaDashboard, type Insight, CAC_TARGET_BRL } from "@/lib/meta-intelligence-service";

// Regras determinísticas sobre os insights do dashboard → grava AdAlert (feed
// persistente) e dispara WhatsApp imediato só para CRÍTICOS. O resumo diário
// (digest) cobre o resto. NUNCA derruba o sync — toda falha é capturada.

function ymd(d: Date): string {
  return d.toISOString().slice(0, 10);
}

interface MappedAlert {
  ruleId: string;
  level: string;
  entityId: string;
  entityName: string | null;
  severity: "info" | "warning" | "critical";
  title: string;
  message: string;
  suggestedAction: string;
  evidence: object;
}

function mapInsight(i: Insight): MappedAlert {
  let ruleId = "GENERIC";
  let level = "account";
  let entityId = "account";
  const sev: "info" | "warning" | "critical" =
    i.severity === "opportunity" ? "info" : i.severity === "critical" ? "critical" : i.severity === "warning" ? "warning" : "info";

  if (i.id === "balance") { ruleId = "ACCOUNT_UNSETTLED"; }
  else if (i.id === "cac-rising") { ruleId = "CPA_RISING"; }
  else if (i.id === "delivery-drop") { ruleId = "DELIVERY_DROP"; }
  else if (i.id.startsWith("scale-")) { ruleId = "SCALE_WINNER"; level = "campaign"; entityId = i.id.slice(6); }
  else if (i.id.startsWith("cut-")) { ruleId = "BUDGET_MISALLOCATED"; level = "campaign"; entityId = i.id.slice(4); }
  else if (i.id.startsWith("fatigue-")) { ruleId = "CREATIVE_FATIGUE_CTR"; level = "ad"; entityId = i.id.slice(8); }
  else if (i.id.startsWith("rank-")) { ruleId = "CREATIVE_RANKING"; level = "creative"; entityId = i.id.slice(5); }
  else if (i.id.startsWith("diag-")) { ruleId = "CREATIVE_WEAK"; level = "creative"; entityId = i.id.slice(5); }

  return {
    ruleId, level, entityId, entityName: i.entityName ?? null, severity: sev,
    title: i.title, message: i.detail, suggestedAction: i.action, evidence: { insightId: i.id },
  };
}

export async function runAdAlerts(): Promise<{ created: number; updated: number; resolved: number }> {
  const until = new Date();
  const since = new Date(until);
  since.setUTCDate(since.getUTCDate() - 6);

  const dash = await getMetaDashboard({ since: ymd(since), until: ymd(until) });

  const mapped = dash.insights.map(mapInsight);

  // fadiga de criativo: regra explícita (frequency > 5) — pode não virar insight.
  for (const ad of dash.ads.filter((a) => a.metrics.frequency > 5 && a.metrics.spendBrl >= 50)) {
    mapped.push({
      ruleId: "CREATIVE_FATIGUE", level: "ad", entityId: ad.id, entityName: ad.name, severity: "warning",
      title: `Fadiga: ${ad.name}`,
      message: `Frequência ${ad.metrics.frequency} — o público já viu demais. Tende a piorar CPM e CTR.`,
      suggestedAction: "Troque o criativo ou amplie o público.",
      evidence: { frequency: ad.metrics.frequency },
    });
  }

  let created = 0;
  let updated = 0;
  const currentKeys = new Set(mapped.map((m) => `${m.ruleId}::${m.entityId}`));

  for (const m of mapped) {
    const existing = await prisma.adAlert.findUnique({
      where: { ruleId_entityId: { ruleId: m.ruleId, entityId: m.entityId } },
    });

    if (!existing) {
      await prisma.adAlert.create({
        data: {
          ruleId: m.ruleId, level: m.level, entityId: m.entityId, entityName: m.entityName,
          severity: m.severity, title: m.title, message: m.message, suggestedAction: m.suggestedAction,
          evidence: m.evidence, status: "open",
        },
      });
      created++;
      if (m.severity === "critical") {
        await sendAdminAlert(`${m.ruleId}:${m.entityId}`, "critical", `${m.title}\n${m.message}\n→ ${m.suggestedAction}`);
      }
    } else {
      await prisma.adAlert.update({
        where: { id: existing.id },
        data: {
          level: m.level, entityName: m.entityName, severity: m.severity, title: m.title,
          message: m.message, suggestedAction: m.suggestedAction, evidence: m.evidence,
          status: "open", lastSeenAt: new Date(),
        },
      });
      updated++;
    }
  }

  // resolve alertas que não aparecem mais (e não estão silenciados)
  const stillOpen = await prisma.adAlert.findMany({ where: { status: "open" }, select: { id: true, ruleId: true, entityId: true } });
  let resolved = 0;
  for (const a of stillOpen) {
    if (!currentKeys.has(`${a.ruleId}::${a.entityId}`)) {
      await prisma.adAlert.update({ where: { id: a.id }, data: { status: "auto_resolved" } });
      resolved++;
    }
  }

  return { created, updated, resolved };
}

// Texto do resumo diário (digest) enviado no WhatsApp pela manhã.
export async function buildDigestText(): Promise<string | null> {
  const until = new Date();
  const since = new Date(until);
  since.setUTCDate(since.getUTCDate() - 6);
  const dash = await getMetaDashboard({ since: ymd(since), until: ymd(until) });

  if (dash.account.metrics.impressions === 0) {
    return "📊 *Lumeon Ads* — sem veiculação nos últimos 7 dias.";
  }

  const a = dash.account.metrics;
  const lines: string[] = [];
  lines.push("📊 *Lumeon Ads — resumo 7d*");
  lines.push(
    `Gasto ${R(a.spendBrl)} · ${a.purchases} compras · CAC ${a.cacMeta != null ? R(a.cacMeta) : "—"} (alvo ${R(CAC_TARGET_BRL)})${a.roas != null ? ` · ROAS ${a.roas.toFixed(2)}x` : ""}`,
  );
  if (dash.account.cacReal != null) {
    lines.push(`CAC real (pagantes): ${R(dash.account.cacReal)}${dash.account.paybackMonths != null ? ` · payback ${dash.account.paybackMonths}m` : ""}`);
  }
  if (dash.balanceBrl != null && dash.balanceBrl > 50) lines.push(`⚠️ Saldo devedor: ${R(dash.balanceBrl)}`);

  const top = dash.insights.slice(0, 5);
  if (top.length) {
    lines.push("");
    lines.push("*Prioridades:*");
    for (const i of top) {
      const icon = i.severity === "critical" ? "🚨" : i.severity === "opportunity" ? "🚀" : i.severity === "warning" ? "⚠️" : "💡";
      lines.push(`${icon} ${i.title}\n   → ${i.action}`);
    }
  }
  lines.push("");
  lines.push("Ver tudo: lumeonapp.com/admin/meta-intelligence");
  return lines.join("\n");
}

function R(n: number): string {
  return `R$ ${n.toFixed(2).replace(".", ",")}`;
}
