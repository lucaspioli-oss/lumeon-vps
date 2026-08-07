/**
 * Conteúdo estratégico da central de operação de marketing.
 *
 * Isto é a versão navegável do projeto em /home/ubuntu/lumeon_mkt/ (28 docs).
 * Os NÚMEROS não moram aqui — vêm vivos de `lib/mkt-metrics.ts`. Aqui ficam
 * só as decisões, que mudam por revisão e não por consulta ao banco.
 */

export interface Bottleneck {
  id: string;
  title: string;
  severity: "crit" | "warn" | "info";
  symptom: string;
  why: string;
}

export const BOTTLENECKS: Bottleneck[] = [
  {
    id: "G0",
    title: "Ativação",
    severity: "crit",
    symptom: "71% usam o produto no máximo 2 dias; 28,6% nunca executaram nenhuma ação.",
    why: "Define o teto de tudo. Quem não usa não retém, não converte por decisão e não indica.",
  },
  {
    id: "G1",
    title: "Retenção",
    severity: "crit",
    symptom: "67% da base cancelou. Cancelamento médio em ~38 dias.",
    why: "Trava o LTV em ~R$36, o que define o teto de CAC de todos os canais.",
  },
  {
    id: "G2",
    title: "Checkout",
    severity: "crit",
    symptom: "93% abandonam depois de abrir o checkout.",
    why: "São os mais qualificados do funil e o custo de trazê-los já foi pago. Corrigir quadruplica o funil.",
  },
  {
    id: "G3",
    title: "Landing page",
    severity: "warn",
    symptom: "5,3% clicam no CTA; 82% não rolam a página.",
    why: "O problema está acima da dobra — a promessa não segura, e nada do resto chega a ser lido.",
  },
  {
    id: "G4",
    title: "Topo de funil",
    severity: "warn",
    symptom: "29 sessões/semana contra pico de 750.",
    why: "Não há motor orgânico. O tráfego era comprado; o gasto parou e o tráfego morreu junto.",
  },
  {
    id: "G5",
    title: "App inerte",
    severity: "info",
    symptom: "8 usuários únicos em 30 dias, com iOS publicado e sem Android.",
    why: "É a maior alavanca de retenção disponível — push, ícone na tela, atrito zero — e está parada.",
  },
];

export interface Channel {
  name: string;
  priority: "P0" | "P1" | "P2" | "P3";
  role: string;
  goal: string;
  latency: string;
  death: string;
  locked?: boolean;
}

export const CHANNELS: Channel[] = [
  {
    name: "SEO Google",
    priority: "P0",
    role: "Motor principal. Traz o perfil que retém melhor, compõe com o tempo e alimenta o GEO. Quatro clusters temáticos com pilar e satélites.",
    goal: "30 artigos · 800 sessões/mês",
    latency: "10–16 semanas",
    death: "<200 sessões/mês na semana 16",
  },
  {
    name: "GEO · busca por IA",
    priority: "P0",
    role: "Ser citado por ChatGPT, Perplexity e AI Overview. Já chegam sessões do ChatGPT sem nenhum trabalho. Único canal onde uma marca de 31 clientes compete com uma de 1 milhão.",
    goal: "Citado em 5 de 20 consultas monitoradas",
    latency: "6–12 semanas",
    death: "0 citações na semana 12",
  },
  {
    name: "Indicação",
    priority: "P0",
    role: "Único canal que transforma a base atual em aquisição. Recompensa em item de quarto e Premium — custo marginal zero e reforça o próprio loop de gamificação.",
    goal: "25 cadastros · 20% dos pagantes indicando",
    latency: "3–6 semanas",
    death: "<8 cadastros na semana 10",
  },
  {
    name: "Instagram",
    priority: "P1",
    role: "Canal de prova e memória, não de conversão. Quem descobre em outro lugar vem verificar aqui. Quatro depoimentos já gravados seguem sem uso.",
    goal: "90 posts · 400 sessões/mês",
    latency: "8–14 semanas",
    death: "<100 sessões/mês na semana 14",
  },
  {
    name: "TikTok",
    priority: "P1",
    role: "Maior alcance, pior qualidade de lead. O quarto 3D e a foto→macros são nativamente audiovisuais. Mede-se também pelo aumento de busca por marca.",
    goal: "80 vídeos · 500 sessões/mês",
    latency: "4–12 semanas",
    death: "<150 sessões/mês na semana 12",
  },
  {
    name: "ASO · App Store",
    priority: "P1",
    role: "Intenção alta e concorrência menor que no Google. O app é a maior alavanca de retenção do projeto — migrar a base web para ele é prioridade.",
    goal: "200 downloads/mês · 30 avaliações",
    latency: "6–10 semanas",
    death: "<60 downloads/mês na semana 14",
  },
  {
    name: "Comunidades",
    priority: "P2",
    role: "Menor volume, melhor qualidade. Reddit é fonte primária de várias IAs — presença real ali influencia como o produto é descrito nas respostas geradas.",
    goal: "60 interações · 150 sessões/mês",
    latency: "1–4 semanas",
    death: "<50 sessões/mês na semana 10",
  },
  {
    name: "YouTube",
    priority: "P2",
    role: "Maior latência e maior durabilidade. Um vídeo longo vira 8 Shorts, 1 artigo, 1 carrossel e 1 VSL — alimenta o calendário inteiro.",
    goal: "12 vídeos publicados (produção, não resultado)",
    latency: "12–24 semanas",
    death: "Não avaliar antes do mês 6",
  },
  {
    name: "Mídia paga (Meta)",
    priority: "P3",
    role: "R$8.018 produziram 16 clientes retidos a R$501 cada, contra LTV de R$36 — prejuízo de 14:1. Volta só como retargeting, com as 6 condições cumpridas.",
    goal: "Travado até a semana 12",
    latency: "Imediato",
    death: "—",
    locked: true,
  },
];

export const UNLOCK_CONDITIONS = [
  { label: "LTV líquido", now: "R$ 26", target: "≥ R$ 52" },
  { label: "Funil visita→cadastro", now: "0,38%", target: "≥ 1,2%" },
  { label: "Abandono de checkout", now: "93%", target: "≤ 70%" },
  { label: "Tempo de vida médio", now: "38 dias", target: "≥ 75 dias" },
  { label: "Dívida da conta Meta", now: "R$ 585,66", target: "R$ 0" },
  { label: "Atribuição por banco", now: "Parcial", target: "Completa" },
];

export interface Experiment {
  id: string;
  title: string;
  score: number | null;
  week: string;
  kind: "ativacao" | "receita" | "funil" | "retirado";
  hypothesis: string;
  metric: string;
}

export const EXPERIMENTS: Experiment[] = [
  {
    id: "EXP-021",
    title: "10 entrevistas com quem parou no dia 1–2",
    score: 90,
    week: "1",
    kind: "ativacao",
    hypothesis:
      "Existe uma causa dominante e identificável para 71% da base parar em até 2 dias — atrito de onboarding, paralisia entre as 6 áreas, ou ausência de motivo para voltar no dia 2.",
    metric: "Padrão recorrente em ≥5 das 10 conversas",
  },
  {
    id: "EXP-001",
    title: "Recuperação de cobranças falhas (past_due)",
    score: 72,
    week: "1",
    kind: "receita",
    hypothesis:
      "Quem está em past_due decidiu pagar e a cobrança falhou — não escolheu sair. Uma sequência de 5 toques recupera ≥50%.",
    metric: "Clientes voltando a active",
  },
  {
    id: "EXP-022",
    title: "Primeira ação obrigatória no onboarding",
    score: 35,
    week: "3",
    kind: "ativacao",
    hypothesis:
      "28,6% nunca executam nenhuma ação. Forçar uma única ação concluída antes de liberar o app eleva a proporção que chega a 3 dias.",
    metric: "% que atinge 3 dias de uso",
  },
  {
    id: "EXP-002",
    title: "Correções de atrito no checkout",
    score: 31.5,
    week: "1",
    kind: "funil",
    hypothesis:
      "Ancoragem de preço, sinais de segurança e menos campos reduzem o abandono em ≥10 pontos.",
    metric: "Taxa de abandono do checkout",
  },
  {
    id: "EXP-023",
    title: "Lembrete ativo nos dias 1 e 2",
    score: 31.5,
    week: "4",
    kind: "ativacao",
    hypothesis:
      "A queda entre o dia 1 e o dia 3 é de esquecimento, não de rejeição. Um lembrete no dia seguinte eleva quem chega a 3 dias.",
    metric: "% que atinge 3 e 7 dias de uso",
  },
  {
    id: "EXP-004",
    title: "Trial de 14 dias sem cartão",
    score: 26.7,
    week: "4",
    kind: "receita",
    hypothesis:
      "Cobrança automática sobre quem não ativou produz receita que se desfaz em reembolso. Sem cartão, só paga quem decidiu — e quem decide, usa.",
    metric: "Pagantes ativos aos 60 dias (nunca conversão do trial)",
  },
  {
    id: "EXP-016",
    title: "Anual para quem cruzou 21 dias de uso",
    score: 24.5,
    week: "10",
    kind: "receita",
    hypothesis:
      "Quem cruzou o limiar tem ~82% de retenção e já provou valor. A oferta é informada, então converte com reembolso baixo.",
    metric: "Receita incremental do grupo",
  },
  {
    id: "EXP-003",
    title: "Hero com promessa verificável",
    score: 24,
    week: "3",
    kind: "funil",
    hypothesis:
      "\"Comece por uma área. Em 7 dias você vê o padrão que nunca enxergou\" supera a promessa atual porque é verificável dentro do trial.",
    metric: "Clique no CTA · guarda: conversão final",
  },
  {
    id: "EXP-005",
    title: "WhatsApp na saída do checkout",
    score: 24,
    week: "3",
    kind: "funil",
    hypothesis:
      "Oferecer conversa na intenção de saída recupera 15-20% dos abandonos e revela a objeção real, hoje desconhecida.",
    metric: "Abandonos recuperados",
  },
  {
    id: "EXP-024",
    title: "Onboarding de uma área só",
    score: 12,
    week: "6",
    kind: "ativacao",
    hypothesis:
      "Apresentar 6 áreas na entrada gera paralisia. Começar por uma eleva a conclusão do onboarding.",
    metric: "% que atinge 7 dias de uso",
  },
  {
    id: "EXP-019",
    title: "Assinatura na web, app apenas valida",
    score: 10,
    week: "11",
    kind: "receita",
    hypothesis:
      "Apple cobra 15-30% contra ~4% do Stripe. Definir a arquitetura antes do volume evita perder 25% da margem silenciosamente.",
    metric: "Margem líquida por canal de cobrança",
  },
  {
    id: "EXP-018",
    title: "Preço R$39,90 por coorte",
    score: 9.3,
    week: "Mês 5",
    kind: "receita",
    hypothesis:
      "O preço nunca foi testado. Só faz sentido depois da ativação melhorar — antes disso mede a reação de quem não usa.",
    metric: "Receita total, nunca conversão isolada",
  },
  {
    id: "EXP-017",
    title: "Freemium com 3 hábitos",
    score: 7.7,
    week: "Mês 5",
    kind: "receita",
    hypothesis:
      "Sem camada gratuita, quem precisa de mais de 7 dias para perceber valor é perdido. O gatilho de conversão passa a ser limite atingido, não prazo.",
    metric: "Conversão free → pago · guarda: canibalização",
  },
  {
    id: "EXP-020",
    title: "Oferta de fundador",
    score: 7.5,
    week: "Mês 6",
    kind: "receita",
    hypothesis:
      "Pagamento único gera caixa imediato, mas queima receita recorrente. Exige audiência construída — executar agora desperdiça a alavanca.",
    metric: "Caixa vs LTV sacrificado",
  },
  {
    id: "EXP-015",
    title: "Anual como padrão de entrada",
    score: null,
    week: "—",
    kind: "retirado",
    hypothesis:
      "RETIRADO antes de executar. A tese vinha de comparar planos vendidos, mas o campo plan registra intenção de trial, não compra — as vendas reais foram 49, não 228. Controlando por uso, a variável causal é engajamento, não plano.",
    metric: "Aprendizado: nunca comparar coortes de plano sem controlar por uso",
  },
];

export interface WeekPlan {
  week: string;
  dates?: string;
  block: string;
  items: string[];
}

export const CALENDAR: WeekPlan[] = [
  {
    week: "Semana 1",
    dates: "10–16 ago",
    block: "I · Parar o vazamento",
    items: [
      "10 entrevistas com quem parou no dia 1–2 (EXP-021)",
      "Sequência de recuperação dos clientes em past_due",
      "Verificar erro de pagamento no checkout — descartar bug",
      "Instrumentar eventos de checkout por etapa",
      "Quitar dívida da conta Meta (R$ 585,66)",
    ],
  },
  {
    week: "Semana 2",
    dates: "17–23 ago",
    block: "I · Parar o vazamento",
    items: [
      "Consolidar padrão das entrevistas e definir a intervenção de ativação",
      "Instrumentar funil de ativação (dia 1 / 3 / 7 / 21)",
      "Pesquisa de saída com os cancelados",
      "Rota /blog, template de artigo, sitemap e Search Console",
    ],
  },
  {
    week: "Semana 3",
    dates: "24–30 ago",
    block: "I · Parar o vazamento",
    items: [
      "Teste A/B do hero (EXP-003)",
      "Primeira ação obrigatória no onboarding (EXP-022)",
      "WhatsApp na intenção de saída do checkout (EXP-005)",
      "Primeiros 2 artigos (comparações)",
      "robots.txt, llms.txt e schema · estrutura do programa de indicação",
    ],
  },
  {
    week: "Semana 4",
    dates: "31 ago–6 set",
    block: "I · Parar o vazamento",
    items: [
      "Iniciar teste de trial: 14 dias sem cartão (EXP-004)",
      "Lembrete ativo nos dias 1 e 2 (EXP-023)",
      "Medição inicial das 20 consultas de GEO",
      "Instagram no ar · lançar indicação para os pagantes atuais",
    ],
  },
  {
    week: "Semana 5",
    block: "II · Construir os motores",
    items: ["3 artigos", "Instagram 5 posts/semana", "TikTok: perfil e 10 vídeos gravados em lote"],
  },
  {
    week: "Semana 6",
    block: "II · Construir os motores",
    items: [
      "3 artigos",
      "ASO: ficha otimizada (título, subtítulo, palavras-chave, capturas)",
      "Resumo semanal para usuários — maior alavanca de retenção",
      "Mapear 15 comunidades e iniciar participação",
    ],
  },
  {
    week: "Semana 7",
    block: "II · Construir os motores",
    items: [
      "3 artigos",
      "Roteiro e gravação do VSL",
      "Pedido de avaliação na App Store com filtro em duas etapas",
      "Teste: tráfego social para LP vs App Store",
    ],
  },
  {
    week: "Semana 8",
    block: "II · Construir os motores",
    items: [
      "Decisão do teste de trial com base em pagantes aos 60 dias",
      "Campanha de reativação dos cancelados",
      "Lançamento no Product Hunt",
      "YouTube: canal configurado e vídeo âncora gravado",
      "Contato com 10 microinfluenciadores (permuta)",
    ],
  },
  {
    week: "Semana 9",
    block: "II · Construir os motores",
    items: [
      "3 artigos",
      "VSL publicado + página de VSL",
      "YouTube: 1º vídeo e 8 Shorts extraídos",
      "2ª medição de GEO — comparar com a linha de base",
    ],
  },
  {
    week: "Semana 10",
    block: "III · Escalar e decidir",
    items: [
      "Concentrar nos formatos vencedores de Instagram e TikTok",
      "Oferta de plano anual a quem cruzou 21 dias de uso (EXP-016)",
      "Revisão de ASO e critério de morte de comunidades",
    ],
  },
  {
    week: "Semana 11",
    block: "III · Escalar e decidir",
    items: [
      "Implantar o sistema de Meta Ads Intelligence (já codificado)",
      "Otimizar a LP /es — tráfego passivo sem trabalho algum",
      "YouTube: 2º e 3º vídeos",
    ],
  },
  {
    week: "Semana 12",
    block: "III · Escalar e decidir",
    items: [
      "Reavaliação da trava de mídia paga — verificar as 6 condições",
      "3ª medição de GEO e critério de morte",
      "Critérios de morte de TikTok e indicação",
    ],
  },
  {
    week: "Semana 13",
    block: "III · Escalar e decidir",
    items: [
      "Revisão trimestral completa",
      "Se a trava abrir: retargeting a R$ 45/dia",
      "Planejamento do trimestre seguinte",
    ],
  },
];

export const GOVERNANCE_METRICS = [
  { n: 1, label: "MRR", target: "R$ 2.700", freq: "Semanal" },
  { n: 2, label: "Pagantes ativos", target: "90", freq: "Semanal" },
  { n: 3, label: "Visita → cliente", target: "1,2%", freq: "Semanal" },
  { n: 4, label: "Tempo de vida médio", target: "75 dias", freq: "Mensal" },
  { n: 5, label: "CAC real por cliente retido", target: "≤ R$ 25", freq: "Mensal" },
  { n: 6, label: "% de cadastros orgânicos", target: "70%", freq: "Semanal" },
  { n: 7, label: "Receita por cliente adquirido", target: "R$ 85", freq: "Mensal" },
];

export const DOCS = [
  {
    group: "00 · Diagnóstico",
    files: [
      { name: "analise-uso-real.md", desc: "A causa raiz. Comece por aqui." },
      { name: "estado-atual.md", desc: "Números reais da base, extraídos do banco" },
      { name: "gargalos.md", desc: "Onde vaza, quantificado, e a ordem de ataque" },
    ],
  },
  {
    group: "01 · Estratégia",
    files: [
      { name: "posicionamento.md", desc: "Promessa, ICP definido por dados, ângulos" },
      { name: "modelo-crescimento.md", desc: "Matemática do CAC/LTV, metas, mix de canais" },
      { name: "monetizacao.md", desc: "Cinco alavancas de receita e o que foi retirado" },
      { name: "principios.md", desc: "10 regras de decisão" },
    ],
  },
  {
    group: "02 · Topo de funil",
    files: [
      { name: "README.md", desc: "Priorização e os dois motores" },
      { name: "seo-google.md", desc: "P0 · 4 clusters, 30 artigos" },
      { name: "geo-ia.md", desc: "P0 · 20 consultas-alvo, táticas de citação" },
      { name: "indicacao.md", desc: "P0 · recompensa in-game, escada de marcos" },
      { name: "instagram.md", desc: "P1 · 5 pilares, 7 posts/semana" },
      { name: "tiktok.md", desc: "P1 · ganchos, gravação em lote" },
      { name: "youtube.md", desc: "P2 · cadeia de reaproveitamento" },
      { name: "comunidades-parcerias.md", desc: "P2 · Reddit, permutas, Product Hunt" },
      { name: "pago-meta.md", desc: "P3 · travado, 6 condições" },
    ],
  },
  {
    group: "03 · Meio de funil",
    files: [
      { name: "README.md", desc: "Os quatro caminhos e a decisão do trial" },
      { name: "landing-pages.md", desc: "Diagnóstico do hero, testes, protocolo A/B" },
      { name: "vsl.md", desc: "Estrutura de 8–10 min, ativos já gravados" },
      { name: "whatsapp.md", desc: "Saída de escape, ativação, retenção" },
      { name: "app-store-aso.md", desc: "Ficha, avaliações, decisão sobre Android" },
    ],
  },
  {
    group: "04 · Fundo de funil",
    files: [
      { name: "checkout.md", desc: "O gargalo mais caro, instrumentação, recuperação" },
      { name: "ativacao-onboarding.md", desc: "Os 7 primeiros dias, resgate de inatividade" },
      { name: "retencao.md", desc: "Dunning, reativação, expansão de receita" },
    ],
  },
  {
    group: "05 · Operação",
    files: [
      { name: "calendario-90-dias.md", desc: "Semana a semana, com rituais" },
      { name: "metricas-tracking.md", desc: "7 métricas de governo, SQL do painel semanal" },
      { name: "experimentos.md", desc: "Fila priorizada e registro de resultados" },
      { name: "stack-e-processo.md", desc: "Ferramentas, papéis, fatos canônicos" },
    ],
  },
];
