#!/usr/bin/env node
import { PrismaClient } from "@prisma/client";

const SINCE = "2026-03-15";
const DRY_RUN = process.argv.includes("--dry-run");

const prisma = new PrismaClient();

const accountId = process.env.META_ADS_ACCOUNT_ID;
const token = process.env.META_ADS_ACCESS_TOKEN;
if (!accountId || !token) {
  console.error("META_ADS_ACCOUNT_ID e META_ADS_ACCESS_TOKEN obrigatórios no env");
  process.exit(1);
}

const today = new Date().toISOString().slice(0, 10);

const params = new URLSearchParams({
  fields: "spend,date_start,account_currency",
  time_increment: "1",
  time_range: JSON.stringify({ since: SINCE, until: today }),
  limit: "500",
  access_token: token,
});

const res = await fetch(`https://graph.facebook.com/v21.0/act_${accountId}/insights?${params}`);
if (!res.ok) {
  console.error("Meta API erro:", res.status, await res.text());
  process.exit(1);
}
const json = await res.json();
const days = (json.data ?? [])
  .filter((d) => d.spend && d.date_start && parseFloat(d.spend) > 0)
  .map((d) => ({ date: d.date_start, spend: parseFloat(d.spend) }));

console.log(`\n=== REIMPORT META ADS (${SINCE} → ${today}) ===`);
console.log(`Dias retornados pelo Meta: ${days.length}`);
console.log(`Total spend: R$ ${days.reduce((s, d) => s + d.spend, 0).toFixed(2)}\n`);

const existing = await prisma.adSpend.findMany({
  where: {
    platform: "facebook",
    date: { gte: new Date(SINCE + "T00:00:00Z") },
  },
  orderBy: { date: "asc" },
});

console.log(`Registros atuais no DB (>= ${SINCE}): ${existing.length}`);
console.log(`Total atual: R$ ${existing.reduce((s, r) => s + r.amountBrl, 0).toFixed(2)}\n`);

if (DRY_RUN) {
  console.log("=== DRY RUN — nada será alterado ===");
  console.log("\nDIAS QUE SERÃO INSERIDOS/SOBRESCRITOS:");
  for (const d of days) console.log(`  ${d.date} → R$ ${d.spend.toFixed(2)}`);
  console.log(`\nDIAS QUE SERÃO DELETADOS (não retornaram do Meta — ex: dias sem veiculação):`);
  const metaDates = new Set(days.map((d) => d.date));
  const toDelete = existing.filter((e) => !metaDates.has(e.date.toISOString().slice(0, 10)));
  for (const e of toDelete)
    console.log(`  ${e.date.toISOString().slice(0, 10)} → R$ ${e.amountBrl.toFixed(2)}`);
  console.log(`\nRode sem --dry-run para aplicar.`);
  await prisma.$disconnect();
  process.exit(0);
}

// EXECUÇÃO REAL
const deleted = await prisma.adSpend.deleteMany({
  where: {
    platform: "facebook",
    date: { gte: new Date(SINCE + "T00:00:00Z") },
  },
});
console.log(`Deletados: ${deleted.count} registros`);

let inserted = 0;
for (const d of days) {
  await prisma.adSpend.create({
    data: {
      date: new Date(d.date + "T12:00:00Z"),
      platform: "facebook",
      amountBrl: Math.round(d.spend * 100) / 100,
      notes: "Auto-sync Meta API (reimport)",
    },
  });
  inserted++;
}
console.log(`Inseridos: ${inserted} registros`);
console.log(`\n✓ Reimport concluído.`);

await prisma.$disconnect();
