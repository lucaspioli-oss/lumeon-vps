/**
 * Relatório de pagamentos Stripe para emissão de Notas Fiscais (SP/BR).
 *
 * Saídas:
 *   - relatorio-nf.json   (dados completos)
 *   - relatorio-nf.csv    (formato planilha p/ contador)
 *   - relatorio-nf.md     (resumo legível)
 */

const fs = require('fs');
const path = require('path');

// Carrega .env manualmente (sem depender de dotenv)
const envFile = fs.readFileSync('/home/ubuntu/lumeon/.env', 'utf8');
for (const line of envFile.split('\n')) {
  const m = line.match(/^([A-Z_][A-Z0-9_]*)=(.*)$/);
  if (m) process.env[m[1]] = m[2].replace(/^["']|["']$/g, '');
}

const Stripe = require('stripe');

const stripe = new Stripe(process.env.STRIPE_SECRET_KEY, {
  apiVersion: '2024-10-28.acacia',
});

const OUT_DIR = '/home/ubuntu/lumeon/scripts';

const fmtBRL = (cents, currency = 'brl') => {
  const value = cents / 100;
  return value.toLocaleString('pt-BR', {
    style: 'currency',
    currency: currency.toUpperCase(),
  });
};

const fmtDate = (unix) => {
  const d = new Date(unix * 1000);
  return d.toLocaleString('pt-BR', { timeZone: 'America/Sao_Paulo' });
};

const isoDate = (unix) => new Date(unix * 1000).toISOString();

async function fetchAllCharges() {
  console.log('Buscando todos os charges...');
  const all = [];
  let hasMore = true;
  let startingAfter = undefined;

  while (hasMore) {
    const params = {
      limit: 100,
      expand: ['data.customer', 'data.payment_intent', 'data.invoice'],
    };
    if (startingAfter) params.starting_after = startingAfter;

    const res = await stripe.charges.list(params);
    all.push(...res.data);
    hasMore = res.has_more;
    if (hasMore) startingAfter = res.data[res.data.length - 1].id;
    console.log(`  ... ${all.length} charges carregados`);
  }

  return all;
}

async function fetchRefunds() {
  console.log('Buscando reembolsos...');
  const all = [];
  let hasMore = true;
  let startingAfter = undefined;

  while (hasMore) {
    const params = { limit: 100 };
    if (startingAfter) params.starting_after = startingAfter;

    const res = await stripe.refunds.list(params);
    all.push(...res.data);
    hasMore = res.has_more;
    if (hasMore) startingAfter = res.data[res.data.length - 1].id;
  }

  console.log(`  ... ${all.length} refunds encontrados`);
  return all;
}

function classify(charge) {
  if (!charge.paid || charge.status !== 'succeeded') return 'falhou';
  if (charge.refunded && charge.amount_refunded === charge.amount) return 'reembolsado_total';
  if (charge.amount_refunded > 0) return 'reembolsado_parcial';
  return 'pago';
}

function buildRow(charge, refundsByCharge) {
  const c = charge;
  const customer = typeof c.customer === 'object' && c.customer ? c.customer : null;
  const billing = c.billing_details || {};
  const addr = billing.address || {};
  const meta = { ...(customer?.metadata || {}), ...(c.metadata || {}) };

  const status = classify(c);
  const refunds = refundsByCharge[c.id] || [];

  return {
    charge_id: c.id,
    payment_intent_id: typeof c.payment_intent === 'object' ? c.payment_intent?.id : c.payment_intent,
    invoice_id: typeof c.invoice === 'object' ? c.invoice?.id : c.invoice,
    data_pagamento: fmtDate(c.created),
    data_pagamento_iso: isoDate(c.created),
    status,
    valor_bruto: c.amount / 100,
    valor_reembolsado: c.amount_refunded / 100,
    valor_liquido: (c.amount - c.amount_refunded) / 100,
    moeda: c.currency.toUpperCase(),
    forma_pagamento: c.payment_method_details?.type || '',
    bandeira_cartao: c.payment_method_details?.card?.brand || '',
    ultimos_4: c.payment_method_details?.card?.last4 || '',
    pais_cartao: c.payment_method_details?.card?.country || '',
    descricao: c.description || c.statement_descriptor || '',
    cliente_nome: billing.name || customer?.name || '',
    cliente_email: billing.email || customer?.email || c.receipt_email || '',
    cliente_telefone: billing.phone || customer?.phone || '',
    cliente_cpf_cnpj: meta.cpf || meta.cnpj || meta.tax_id || meta.document || customer?.tax_ids?.data?.[0]?.value || '',
    endereco_linha1: addr.line1 || '',
    endereco_linha2: addr.line2 || '',
    endereco_cidade: addr.city || '',
    endereco_estado: addr.state || '',
    endereco_cep: addr.postal_code || '',
    endereco_pais: addr.country || '',
    customer_id: customer?.id || (typeof c.customer === 'string' ? c.customer : ''),
    receipt_url: c.receipt_url || '',
    metadata: JSON.stringify(meta),
    reembolsos: refunds.map(r => ({
      refund_id: r.id,
      valor: r.amount / 100,
      data: fmtDate(r.created),
      data_iso: isoDate(r.created),
      motivo: r.reason || '',
      status: r.status,
    })),
  };
}

function toCSV(rows) {
  const cols = [
    'charge_id', 'payment_intent_id', 'invoice_id',
    'data_pagamento', 'status',
    'valor_bruto', 'valor_reembolsado', 'valor_liquido', 'moeda',
    'forma_pagamento', 'bandeira_cartao', 'ultimos_4', 'pais_cartao',
    'descricao',
    'cliente_nome', 'cliente_email', 'cliente_telefone', 'cliente_cpf_cnpj',
    'endereco_linha1', 'endereco_linha2', 'endereco_cidade', 'endereco_estado', 'endereco_cep', 'endereco_pais',
    'customer_id', 'receipt_url', 'metadata',
    'data_reembolso', 'motivo_reembolso',
  ];

  const escape = (v) => {
    if (v === null || v === undefined) return '';
    const s = String(v);
    if (s.includes(',') || s.includes('"') || s.includes('\n')) {
      return '"' + s.replace(/"/g, '""') + '"';
    }
    return s;
  };

  const lines = [cols.join(',')];
  for (const r of rows) {
    const refundData = r.reembolsos.length
      ? r.reembolsos.map(x => `${x.data} (${x.motivo || 's/motivo'})`).join(' | ')
      : '';
    const refundReason = r.reembolsos.map(x => x.motivo || '').filter(Boolean).join(' | ');
    const row = [
      r.charge_id, r.payment_intent_id, r.invoice_id,
      r.data_pagamento, r.status,
      r.valor_bruto, r.valor_reembolsado, r.valor_liquido, r.moeda,
      r.forma_pagamento, r.bandeira_cartao, r.ultimos_4, r.pais_cartao,
      r.descricao,
      r.cliente_nome, r.cliente_email, r.cliente_telefone, r.cliente_cpf_cnpj,
      r.endereco_linha1, r.endereco_linha2, r.endereco_cidade, r.endereco_estado, r.endereco_cep, r.endereco_pais,
      r.customer_id, r.receipt_url, r.metadata,
      refundData, refundReason,
    ].map(escape);
    lines.push(row.join(','));
  }
  return lines.join('\n');
}

function buildSummary(rows) {
  const sum = (arr, key) => arr.reduce((a, b) => a + (b[key] || 0), 0);

  const pagos = rows.filter(r => r.status === 'pago');
  const refTotal = rows.filter(r => r.status === 'reembolsado_total');
  const refParcial = rows.filter(r => r.status === 'reembolsado_parcial');

  return {
    total_transacoes: rows.length,
    pagos_sem_reembolso: {
      qtd: pagos.length,
      valor_total: sum(pagos, 'valor_bruto'),
    },
    reembolsados_total: {
      qtd: refTotal.length,
      valor_bruto: sum(refTotal, 'valor_bruto'),
      valor_reembolsado: sum(refTotal, 'valor_reembolsado'),
    },
    reembolsados_parcial: {
      qtd: refParcial.length,
      valor_bruto: sum(refParcial, 'valor_bruto'),
      valor_reembolsado: sum(refParcial, 'valor_reembolsado'),
      valor_liquido: sum(refParcial, 'valor_liquido'),
    },
    receita_liquida_total: sum(rows, 'valor_liquido'),
    receita_bruta_total: sum(rows, 'valor_bruto'),
    total_reembolsado: sum(rows, 'valor_reembolsado'),
  };
}

function buildMarkdown(rows, summary) {
  const lines = [];
  lines.push('# Relatório de Pagamentos Stripe — Para Emissão de NF (SP/BR)');
  lines.push('');
  lines.push(`Gerado em: ${new Date().toLocaleString('pt-BR', { timeZone: 'America/Sao_Paulo' })}`);
  lines.push('');
  lines.push('## Resumo Financeiro');
  lines.push('');
  lines.push(`- **Receita BRUTA total:** ${summary.receita_bruta_total.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' })}`);
  lines.push(`- **Total reembolsado:** ${summary.total_reembolsado.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' })}`);
  lines.push(`- **Receita LÍQUIDA (após reembolsos):** ${summary.receita_liquida_total.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' })}`);
  lines.push('');
  lines.push('## Distribuição');
  lines.push('');
  lines.push(`| Categoria | Qtd | Valor Bruto | Valor Reembolsado | Valor Líquido |`);
  lines.push(`|-----------|----:|------------:|------------------:|--------------:|`);
  lines.push(`| Pagos (sem reembolso) | ${summary.pagos_sem_reembolso.qtd} | ${summary.pagos_sem_reembolso.valor_total.toFixed(2)} | 0,00 | ${summary.pagos_sem_reembolso.valor_total.toFixed(2)} |`);
  lines.push(`| Reembolsados parciais | ${summary.reembolsados_parcial.qtd} | ${summary.reembolsados_parcial.valor_bruto.toFixed(2)} | ${summary.reembolsados_parcial.valor_reembolsado.toFixed(2)} | ${summary.reembolsados_parcial.valor_liquido.toFixed(2)} |`);
  lines.push(`| Reembolsados totais | ${summary.reembolsados_total.qtd} | ${summary.reembolsados_total.valor_bruto.toFixed(2)} | ${summary.reembolsados_total.valor_reembolsado.toFixed(2)} | 0,00 |`);
  lines.push('');

  const renderRow = (r) => {
    const refundInfo = r.reembolsos.length
      ? ` _(reembolso: ${r.reembolsos.map(x => `${x.valor.toFixed(2)} em ${x.data}${x.motivo ? ` — ${x.motivo}` : ''}`).join('; ')})_`
      : '';
    return `- **${r.data_pagamento}** — ${r.cliente_nome || '(sem nome)'} <${r.cliente_email || 's/email'}>${r.cliente_cpf_cnpj ? ` — CPF/CNPJ: ${r.cliente_cpf_cnpj}` : ' — **CPF/CNPJ: NÃO INFORMADO**'} — ${r.valor_bruto.toFixed(2)} ${r.moeda} — ${r.descricao || '(sem descrição)'}${refundInfo}`;
  };

  const pagos = rows.filter(r => r.status === 'pago');
  const refTotal = rows.filter(r => r.status === 'reembolsado_total');
  const refParcial = rows.filter(r => r.status === 'reembolsado_parcial');

  lines.push('## 1. Pagamentos confirmados (sem reembolso) — EMITIR NF');
  lines.push('');
  if (pagos.length === 0) lines.push('_Nenhum._');
  else pagos.forEach(r => lines.push(renderRow(r)));
  lines.push('');

  lines.push('## 2. Reembolsos parciais — emitir NF do valor LÍQUIDO (ou bruto + nota de devolução)');
  lines.push('');
  if (refParcial.length === 0) lines.push('_Nenhum._');
  else refParcial.forEach(r => lines.push(renderRow(r)));
  lines.push('');

  lines.push('## 3. Reembolsados totalmente — verificar com contador (em geral NÃO emite NF)');
  lines.push('');
  if (refTotal.length === 0) lines.push('_Nenhum._');
  else refTotal.forEach(r => lines.push(renderRow(r)));
  lines.push('');

  lines.push('## Sobre reembolsos e Notas Fiscais (SP)');
  lines.push('');
  lines.push('Regra geral aplicada à NFS-e em São Paulo:');
  lines.push('');
  lines.push('1. **Pago e não reembolsado** → emitir NFS-e normal pelo valor cheio.');
  lines.push('2. **Reembolso TOTAL antes da emissão da NF** → o contador costuma orientar a NÃO emitir nota (não houve serviço efetivo). Confirme com ele.');
  lines.push('3. **Reembolso TOTAL depois da emissão da NF** → cancelar a NFS-e (prazo de cancelamento varia conforme município/SP capital permite ate o último dia do mês de competência) ou emitir Nota de Substituição/Carta de Correção.');
  lines.push('4. **Reembolso PARCIAL** → emitir NF pelo valor líquido cobrado OU emitir pelo bruto e depois nota de devolução. Decisão do contador conforme regime tributário.');
  lines.push('');
  lines.push('## Campos para emissão de NFS-e em São Paulo');
  lines.push('');
  lines.push('Conferir se cada linha do CSV tem:');
  lines.push('- ✅ **Tomador (cliente):** nome, e-mail, CPF/CNPJ');
  lines.push('- ✅ **Endereço completo:** logradouro, número, complemento, bairro, CEP, município, UF');
  lines.push('- ✅ **Discriminação do serviço:** descrição do plano (ex: "Assinatura Lumeon — Plano Mensal")');
  lines.push('- ✅ **Valor do serviço:** valor bruto cobrado');
  lines.push('- ✅ **Data da prestação:** data do pagamento');
  lines.push('- ⚠️ **Código do serviço LC 116/03:** definido pelo contador (provável: 1.05 — Licenciamento de software)');
  lines.push('- ⚠️ **ISS:** alíquota e retenção definidas pelo contador conforme regime tributário (Simples Nacional / Lucro Presumido / etc.)');
  lines.push('');
  lines.push('## Avisos / dados ausentes');
  lines.push('');
  const semCpf = rows.filter(r => r.status !== 'reembolsado_total' && !r.cliente_cpf_cnpj);
  const semEnd = rows.filter(r => r.status !== 'reembolsado_total' && !r.endereco_linha1);
  lines.push(`- **${semCpf.length}** transações sem CPF/CNPJ no Stripe — necessário coletar antes da emissão.`);
  lines.push(`- **${semEnd.length}** transações sem endereço completo — pode ser opcional para NFS-e dependendo da prefeitura.`);
  lines.push('');
  return lines.join('\n');
}

(async () => {
  try {
    const [charges, refunds] = await Promise.all([fetchAllCharges(), fetchRefunds()]);

    const refundsByCharge = {};
    for (const r of refunds) {
      if (!refundsByCharge[r.charge]) refundsByCharge[r.charge] = [];
      refundsByCharge[r.charge].push(r);
    }

    const successful = charges.filter(c => c.paid && c.status === 'succeeded');
    console.log(`\n${successful.length} pagamentos bem-sucedidos (de ${charges.length} charges totais)`);

    const rows = successful
      .map(c => buildRow(c, refundsByCharge))
      .sort((a, b) => a.data_pagamento_iso.localeCompare(b.data_pagamento_iso));

    const summary = buildSummary(rows);

    fs.writeFileSync(path.join(OUT_DIR, 'relatorio-nf.json'), JSON.stringify({ summary, rows }, null, 2));
    fs.writeFileSync(path.join(OUT_DIR, 'relatorio-nf.csv'), toCSV(rows));
    fs.writeFileSync(path.join(OUT_DIR, 'relatorio-nf.md'), buildMarkdown(rows, summary));

    console.log('\n=== RESUMO ===');
    console.log(JSON.stringify(summary, null, 2));
    console.log('\nArquivos gerados em /home/ubuntu/lumeon/scripts/:');
    console.log('  - relatorio-nf.json');
    console.log('  - relatorio-nf.csv');
    console.log('  - relatorio-nf.md');
  } catch (err) {
    console.error('Erro:', err.message);
    process.exit(1);
  }
})();
