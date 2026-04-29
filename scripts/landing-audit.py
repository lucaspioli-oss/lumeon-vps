#!/usr/bin/env python3
"""
Lumeon Landing Page Audit — Multi-AI Pipeline
Etapas: GPT-5.4 + Gemini-3.1-pro-preview + Claude (consolidação manual)
"""

import json, os, sys, urllib.request, urllib.error, time
from datetime import datetime
from pathlib import Path

# ─────────────────────────────────────────────────────────────────────────────
#  CONFIG
# ─────────────────────────────────────────────────────────────────────────────
RESULTS_DIR = Path(__file__).parent / "audit-results"
RESULTS_DIR.mkdir(exist_ok=True)

def load_env_key(name: str) -> str:
    env_path = Path(__file__).parent.parent / ".env"
    with open(env_path) as f:
        for line in f:
            if line.startswith(f"{name}="):
                return line.strip().split("=", 1)[1]
    raise ValueError(f"{name} não encontrada no .env")

OPENAI_KEY  = load_env_key("OPENAI_API_KEY")
GEMINI_KEY  = "AIzaSyBCgAEm1KrLecjbxnq4IrgaZoRn_xDW-Gs"
GPT_MODEL   = "gpt-5.4"
GEMINI_MODEL = "gemini-2.5-flash"

# ─────────────────────────────────────────────────────────────────────────────
#  PÁGINA — REPRESENTAÇÃO ESTRUTURADA COMPLETA
# ─────────────────────────────────────────────────────────────────────────────
PAGE_REPRESENTATION = """
╔══════════════════════════════════════════════════════════════════════════════╗
║         LUMEON — REPRESENTAÇÃO ESTRUTURADA COMPLETA DA LANDING PAGE         ║
║                        https://lumeonapp.com/                               ║
╚══════════════════════════════════════════════════════════════════════════════╝

━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
 PARTE 1 — CONTEXTO DO PRODUTO (O QUE O LUMEON REALMENTE É)
━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━

PRODUTO: Lumeon
URL: https://lumeonapp.com
CATEGORIA: Life OS (Sistema Operacional de Vida) — SaaS, web app
MERCADO: Brasil
IDIOMA: Português brasileiro
POSICIONAMENTO: "O primeiro Life OS do Brasil"

STACK TÉCNICA (o que existe implementado):
- Next.js 16 + React 19 + TypeScript (App Router)
- PostgreSQL via Supabase + Prisma (38 modelos no banco)
- NextAuth 5 (JWT + Credentials)
- IA: OpenAI GPT-4o-mini (classify/analyze) + TTS-1 (voz)
- Finanças: Pluggy SDK (Open Finance regulado pelo Banco Central)
- Calendário: Google Calendar OAuth + eventos internos com recorrência
- Notificações: WhatsApp via Baileys/Evolution API
- Gamificação: @dnd-kit para drag-drop de widgets/hábitos/tarefas
- Validação: Zod | Datas: date-fns pt-BR

12 MÓDULOS COMPLETAMENTE IMPLEMENTADOS:
1. Hábitos — tracking diário, metas mensais, streaks, categorias (geral/remédio)
2. Sistema do Dia — check-in/check-out, multiplicador XP diário 1.5x
3. Finanças — transações manuais + Pluggy Open Finance + análise IA + lembretes
4. Refeições — estimativa IA (foto/texto/código de barras/rótulo), macros, planos IA, hidratação
5. Tarefas — prioridade (baixa/média/alta), drag-drop, tipos (normal/arrastável/recorrente)
6. Produtividade — Pomodoro + cronômetro de trabalho, estado persistido no servidor
7. Dashboard — grid customizável de widgets (dnd-kit), render local instantâneo + sync assíncrono
8. Calendário — eventos locais + Google Calendar bidirecional, categorias coloridas
9. Notificações — WhatsApp (verificar número, OTP, agendados: check-in/out, hábitos, risco de streak, resumo)
10. Assistente de Voz "Lu" — wake word via SpeechRecognition, GPT-4o-mini intent, TTS-1 response (~$0.003/chamada)
11. Treinos — séries/repetições/carga em tempo real, timer de descanso, histórico, XP por exercício, planos IA
12. Quarto 3D (Room/Store) — templates 3D renderizados (Blender/RunPod RTX 4090), raridades, loja de moedas, personagens colecionáveis

SISTEMA DE GAMIFICAÇÃO (completo, implementado):
- XP: hábito +5, todos hábitos bônus +10, tarefa +3, refeição +2, todas refeições +5, copo d'água +1, meta hidratação +5, lembrete +3
- Coins: todos hábitos +2, todas refeições +1, meta água +1, escudo de streak custa 10 coins
- 30 níveis definidos + overflow | Fases: Início(1-5), Evolução(6-10), Domínio(11-15), Elite(16-20), Transcendência(21-25), Supremo(26-30)
- Streaks: por hábito + global, escudos protegem de reset (máx 2/semana, 10 coins cada)
- Level-up: modal + confetti + som (reward.m4a) + toast
- Recompensas reais: coins → itens físicos (camisetas, canecas, cadernos, troféus, medalhas, pôsteres, vouchers)

PRECIFICAÇÃO (implementada, Stripe):
- Mensal: 7 dias grátis, depois R$29,90/mês (R$0,99/dia)
- Trimestral: R$24,90/mês (R$74,90 cobrado a cada 3 meses, economize R$14,80)
- Anual: R$19,90/mês (R$238,80/ano, 75% de desconto vs R$79,90 referência)
- Checkout: Stripe Embedded (desktop) + Stripe Hosted (mobile)
- Trial: 7 dias sem cartão no mensal

DESIGN SYSTEM:
- Tema: Cyberpunk Controlado — "Luz que organiza o caos"
- Primary-500: #8B5CF6 (Violet Pulse) com escala violet completa
- Neon: azul #00E5FF, magenta #FF2E9F, rosa #FF4FD8
- Superfícies: base #0B0F1A, card #0F172A, elevated #111827
- Texto: #EDEDED (primário), #8A8F98 (secundário) | Dark mode only
- Fonte: Inter | Glow: máx 35% opacidade
- Mobile-first: breakpoint lg: 1024px

PÁGINAS DO APP (existentes):
- Públicas: /welcome, /login, /cadastro, /manutencao
- Protegidas: / (today/dashboard), /month, /finance, /meals, /analytics, /room, /tools, /profile, /settings, /agenda
- Admin: /admin, /admin/whatsapp, /admin/renders, /admin/costs

PÚBLICO-ALVO INFERIDO:
- Brasileiros 20-40 anos que já tentaram se organizar antes com apps fragmentados
- Perfis: estudantes, profissionais tech, pessoas com metas de saúde/financeiras
- Pessoas frustradas com a falta de integração entre ferramentas (Notion + Habitica + MyFitnessPal + TickTick...)

━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
 PARTE 2 — ESTRUTURA COMPLETA DA LANDING PAGE (SEÇÃO A SEÇÃO)
━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━

URL: https://lumeonapp.com/ (rota /welcome)
TÍTULO DA PÁGINA: Lumeon
META: (não documentado explicitamente no código)
MODO: Dark mode exclusivo | Background: canvas animado com estrelas interativas (scroll velocity + inertia)

ELEMENTO FIXO — Sticky Mobile CTA Bar (aparece após 600px de scroll):
- Aparece: apenas mobile, fixada no bottom
- Conteúdo: "Lumeon Pro | 7 dias grátis · depois R$29,90/mês" + botão verde "7 dias grátis" (scroll para #pricing)
- Link discreto "Entrar" (→ /login)

ELEMENTO FIXO — Login link desktop:
- Canto superior direito, fixo, desktop only
- Texto: "Já tenho conta" → /login
- Estilo: discreto, cor secundária

──────────────────────────────────────────────────────────────
SEÇÃO 1: HERO
──────────────────────────────────────────────────────────────
ID: #hero | Ocupa: tela inteira (min-height: 100vh)

Badge topo (pill roxo):
  ✦ "O primeiro Life OS do Brasil" [LANÇAMENTO]

HEADLINE (H1, muito grande — 4xl a 7xl):
  "Sua vida não precisa de mais um app.
   Precisa de um sistema."
  (segunda linha com gradiente animado roxo→ciano→magenta→dourado)

SUBHEADLINE:
  "Hábitos, finanças, nutrição, tarefas, produtividade e calendário —
  tudo num único lugar, com IA e gamificação que tornam impossível abandonar."

MICROCOPY de confiança (3 checkmarks verdes):
  ✓ Cancele quando quiser   ✓ Sem cobrança agora   ✓ A partir de R$19,90/mês

BADGE de trial (pill verde, acima do CTA):
  🎁 "7 dias grátis — sem cobrança agora"

CTA PRINCIPAL (botão verde, grande):
  🎁 "Começar 7 dias grátis" → link âncora #pricing

VISUAL: Apenas texto + fundo de estrelas interativas. SEM dashboard mockup, SEM imagem de produto.

PROBLEMAS VISUAIS IDENTIFICADOS:
- Hero sem qualquer visual do produto
- Usuário chega e não vê NADA do que o produto parece

──────────────────────────────────────────────────────────────
SEÇÃO 2: PAIN AGITATION — "Você conhece esse ciclo?"
──────────────────────────────────────────────────────────────
ID: #pain

HEADLINE: "Você conhece esse ciclo?"

4 CARDS em grid (desktop: 4 colunas, mobile: timeline vertical):
  1. Segunda (ícone foguete verde): "Agora vai! Baixei 3 apps, planilha pronta, motivação a mil."
  2. Quarta (ícone alerta amarelo): "Esqueceu do app de hábitos. Perdeu o streak. A planilha ficou desatualizada."
  3. Sexta (ícone X vermelho): '"Não era pra mim." Desiste. Desinstala tudo. Volta pro caos.'
  4. Repeat... (ícone refresh cinza): "Mês que vem recomeça. O problema nunca foi falta de vontade."

CONCLUSÃO (texto centralizado, destaque gradiente):
  "O problema nunca foi você. O problema é que ferramentas fragmentadas exigem disciplina sobre-humana."

──────────────────────────────────────────────────────────────
SEÇÃO 3: CONSOLIDAÇÃO + PRICE ANCHORING
──────────────────────────────────────────────────────────────
ID: #consolidation

HEADLINE: "Pare de alternar entre 7 apps que não conversam entre si."
SUBHEADLINE: "O Lumeon substitui todos eles num único sistema integrado."

6 CARDS de apps concorrentes (grid, com preços riscados):
  - Habitica (Grátis*) → Hábitos
  - Mobills (~R$25/mês) → Finanças
  - MyFitnessPal (~R$45/mês) → Nutrição
  - TickTick (~R$30/mês) → Tarefas
  - Focus Timer (~R$15/mês) → Produtividade
  - Google Calendar (Grátis*) → Calendário

CÁLCULO (bloco vermelho): "Total separado: ~R$115+/mês (e nada conversa entre si)"

LUMEON (bloco gradiente roxo/ciano): "A partir de R$19,90/mês — E tudo integrado. Um dado alimenta o outro."

NOTA: Treinos NÃO são mencionados na comparação (módulo existe mas foi omitido dos 7 apps comparados)

──────────────────────────────────────────────────────────────
SEÇÃO 4: FEATURES — Product Showcase (9 módulos, alternado esq/dir)
──────────────────────────────────────────────────────────────
ID: #features

HEADLINE: "Tudo que você precisa. Num único lugar."

Para cada módulo: ícone + título + descrição + mockup de vídeo desktop/mobile

1. Dashboard Inteligente (ícone LayoutDashboard roxo)
   "Widgets customizáveis que você arrasta e organiza como quiser. Hábitos, finanças, nutrição, tarefas — tudo num único painel."
   Destaque: "Abre em menos de 1 segundo. Sincroniza em segundo plano."
   Visual: Vídeo desktop em mockup de browser (desktop-dashboard.mp4)

2. Hábitos com Gamificação (ícone Target roxo)
   "Sistema completo de XP, streaks e escudos. Cada hábito completado te aproxima do próximo nível. Streaks protegidos por escudos que você compra com moedas. 50 níveis para conquistar — de Iniciante a Lenda."
   Visual: Vídeo desktop (month-desktop.mp4)
   NOTA: LP diz "50 níveis" mas o sistema real tem 30 níveis + overflow

3. Finanças com IA + Open Finance (ícone DollarSign verde)
   "Conecte suas contas bancárias reais via Pluggy (regulada pelo Banco Central). A IA analisa seus gastos, identifica padrões e sugere otimizações. Transações manuais e automáticas lado a lado."
   Visual: Vídeo desktop (finance-desktop.mp4)

4. Nutrição Inteligente (ícone Utensils laranja)
   "Tire uma foto da refeição e a IA estima calorias e macros automaticamente. Escaneie códigos de barras, fotografe rótulos ou descreva por texto. A IA também gera planos alimentares completos e personalizados para seus objetivos — com controle de hidratação integrado."
   Visual: Vídeo desktop (meals-desktop.mp4)

5. Agenda Unificada (ícone Calendar roxo)
   "Sincronização bidirecional com Google Calendar. Eventos locais com cores customizáveis, recorrência e categorias. Tudo no mesmo lugar que seus hábitos e tarefas."
   Visual: Vídeo desktop (agenda-desktop.mp4)

6. Seu Quarto 3D (ícone Castle roxo)
   "Decore seu quarto virtual com moedas ganhas pela sua consistência. Loja com raridades — do comum ao lendário. Personagens colecionáveis e renderizações 3D em tempo real."
   2 cards extras:
   - "Territórios e expansão: Quanto mais consistente você for, mais seu território cresce. Novos ambientes, personagens exclusivos e decorações raras são desbloqueados conforme você evolui."
   - ✦ "O quarto reflete sua performance: Seu personagem fica mais forte conforme você treina. Pular refeições? Ele fica fora de forma. Dias sem check-in? O ambiente acumula poeira, luzes piscam, paredes racham. Sua consistência ganha vida — literalmente."
   Visual: Vídeo desktop (room-desktop.mp4)

7. Treinos Personalizados (ícone Dumbbell vermelho)
   "Monte seus treinos ou use planos gerados pela IA. Acompanhe séries, repetições e carga em tempo real. Timer de descanso integrado, histórico de evolução e XP por exercício completado. Tudo conectado ao seu sistema de hábitos e gamificação."
   Visual: Vídeo desktop (training-desktop.mp4)

8. Seu copiloto no WhatsApp (ícone MessageCircle verde)
   "Lembretes personalizados onde você já está: check-in matinal, hábitos pendentes, remédios, streak em risco, resumo do dia. Não é spam — é o empurrão certo na hora certa."
   Visual: Vídeo mobile em mockup de iPhone (whatsapp-mobile.mp4)

9. Lu — Sua assistente de voz (ícone Mic magenta)
   "Diga 'Lu' e controle tudo por voz. Registre hábitos, crie tarefas e pergunte sobre seu dia — sem tocar na tela. Responde em áudio natural."
   Visual: Card animado com ícone de microfone pulsando e exemplo:
   - Usuário: "Lu, como foi meu dia?"
   - Lu: "Você completou 8 de 10 hábitos, gastou R$45 e consumiu 1.800 kcal. Streak: 19 dias!"
   (NÃO tem vídeo real — apenas card estático com animação de ping)

──────────────────────────────────────────────────────────────
SEÇÃO 5: MOBILE — "Funciona no celular também."
──────────────────────────────────────────────────────────────
ID: #mobile

Badge topo (pill ciano): "100% responsivo"

HEADLINE: "Funciona no celular também."
SUBHEADLINE: "Acesse pelo navegador do celular e adicione à tela inicial. Mesma experiência do desktop, otimizada para telas menores."

VISUAL: iPhone mockup com carrossel automático de 7 screenshots (troca a cada 3s):
  Dashboard | Hábitos | Finanças | Nutrição | Treino | Agenda | Quarto 3D
  (dots indicadores + label do slide atual)

4 BENEFÍCIOS listados:
  📱 "Adicione à tela inicial — Funciona como app nativo. Abra direto do celular, sem precisar da App Store."
  🖥📱 "Sincroniza em tempo real — Comece no desktop, continue no celular. Tudo sincronizado automaticamente."
  ⚡ "Leve e rápido — Sem downloads pesados. Carrega em segundos, funciona offline para ações rápidas."
  💬 "Notificações via WhatsApp — Não depende de push notification. Lembretes chegam direto no seu WhatsApp."

──────────────────────────────────────────────────────────────
SEÇÃO 6: COMPARISON TABLE
──────────────────────────────────────────────────────────────
ID: #compare

HEADLINE: "Você pode continuar juntando peças."
SUBHEADLINE: "Ou usar o sistema completo."

TABELA (desktop) | CARDS (mobile):
Lumeon vs Habitica, TickTick, MyFitnessPal, Notion, Mobills

Funcionalidade          | Lumeon | Habitica | TickTick | MFP    | Notion  | Mobills
Hábitos gamificados     |   ✓   |    ✓    |  Básico  |   ✗   |    ✗   |    ✗
Recompensas reais (fís.)|   ✓   |    ✗    |    ✗    |   ✗   |    ✗   |    ✗
Ambiente virtual 3D     |   ✓   |  Básico  |    ✗    |   ✗   |    ✗   |    ✗
Finanças Open Finance   |   ✓   |    ✗    |    ✗    |   ✗   |    ✗   |  Básico
Nutrição com IA         |   ✓   |    ✗    |    ✗    |  Básico|    ✗   |    ✗
Treinos personalizados  |   ✓   |    ✗    |    ✗    |   ✗   |    ✗   |    ✗
Tarefas + Subtarefas    |   ✓   |    ✓    |    ✓    |   ✗   |    ✓   |    ✗
Agenda unificada        |   ✓   |    ✗    |    ✓    |   ✗   |  Básico |    ✗
Assistente de voz       |   ✓   |    ✗    |    ✗    |   ✗   |    ✗   |    ✗
WhatsApp integrado      |   ✓   |    ✗    |    ✗    |   ✗   |    ✗   |    ✗
Dashboard unificado     |   ✓   |    ✗    |    ✗    |   ✗   |  Básico |    ✗
Tudo integrado num só   |   ✓   |    ✗    |    ✗    |   ✗   |    ✗   |    ✗

──────────────────────────────────────────────────────────────
SEÇÃO 7: GAMIFICAÇÃO — "Gamificação real."
──────────────────────────────────────────────────────────────
ID: #rewards

Badge topo (pill amarelo): "Diferencial exclusivo"

HEADLINE: "Gamificação real.
           Troque suas coins por recompensas de verdade."

SUBHEADLINE: "Outros apps te dão XP que não serve pra nada. No Lumeon, suas moedas viram itens reais, vouchers e colecionáveis."

6 CARDS de recompensas físicas:
  👕 Camisetas | ☕ Canecas | 📓 Cadernos | 🏆 Troféus | 🎖️ Medalhas | 🖼️ Pôsteres

2 CARDS adicionais:
  🎟️ "Vouchers e cupons — Troque coins por descontos em parceiros, assinaturas e serviços"
  🎁 "Itens colecionáveis — Personagens, skins e decorações exclusivas com raridades limitadas"

TAGLINE: "Sua consistência vira moedas. Moedas viram recompensas. Recompensas chegam na sua porta."

NOTA CRÍTICA: Esta seção promete recompensas físicas que NÃO estão implementadas ainda (Season 2 do roadmap). A loja atual só tem itens virtuais (quarto 3D). Potencial problema de credibilidade/expectativa.

──────────────────────────────────────────────────────────────
SEÇÃO 8: COMPOUND EFFECT — "Quanto mais você usa, mais poderoso fica."
──────────────────────────────────────────────────────────────
ID: #compound

HEADLINE: "Quanto mais você usa, mais poderoso fica."

4 PONTOS em linha do tempo:
  Dia 1  (verde):  "Primeiros hábitos, primeiros XP — Cria hábitos, registra refeição, ganha XP. O jogo começou."
  Dia 7  (roxo):   "Streak de uma semana — Bônus de streak. A IA começa a identificar seus padrões."
  Dia 30 (ciano):  "Dados reais, insights reais — Gráficos revelam tendências. Nível 5-6. Você vê progresso concreto."
  Dia 90 (amarelo):"Nível 15+, vida organizada — Quarto decorado. IA te conhece. Sua rotina funciona no automático."

──────────────────────────────────────────────────────────────
SEÇÃO 9: PROVA SOCIAL — "Quem usa, não larga"
──────────────────────────────────────────────────────────────
ID: #proof

HEADLINE: "Quem usa, não larga"
SUBHEADLINE: "Não é exagero. É o que acontece quando o sistema funciona."

5 DEPOIMENTOS (marquee automático desktop, carrossel arrastável mobile):

1. Lucas M., Desenvolvedor, Streak de 45 dias:
   "Pela primeira vez eu sinto que tenho controle da minha rotina. O XP vicia de um jeito saudável. Acordo querendo abrir o Lumeon."

2. Ana C., Médica, R$1.200 economizados:
   "A integração com o banco é outro nível. Ver gastos + hábitos + nutrição no mesmo lugar mudou minha relação com dinheiro e saúde."

3. Pedro R., Estudante, Nível 18:
   "Já tentei Notion, Habitica, TickTick, Todoist... nada grudou. Lumeon é o primeiro que uso todo dia há 2 meses. O quarto 3D é viciante."

4. Marina S., Designer, 12kg perdidos:
   "Consegui controlar minha alimentação pela primeira vez. A IA de nutrição é absurda — tiro foto e pronto."

5. Rafael T., Engenheiro, Streak de 60 dias:
   "O Pomodoro integrado com tarefas mudou meu foco. Antes eu perdia horas, agora cada sessão conta."

FORMATO: Cards com 5 estrelas amarelas, foto como avatar (inicial do nome), nome + cargo + métrica em destaque.
SEM número total de usuários. SEM avaliações externas (App Store, G2, Trustpilot).

──────────────────────────────────────────────────────────────
SEÇÃO 10: PRICING
──────────────────────────────────────────────────────────────
ID: #pricing

HEADLINE: "Invista em você.
           Menos que um café por dia."

SELETOR DE PLANO (3 botões com badges):
  [Mensal — "Mais acessível" (cinza)] [Trimestral — "Mais popular" (verde)] [Anual — "Melhor valor" (amarelo)]
  Badge "Mais popular" do Trimestral fica visível MESMO quando outro plano está selecionado.

UM ÚNICO CARD (Lumeon Pro), dinâmico conforme plano selecionado:

MENSAL:
  🎁 "7 dias grátis" (verde, destaque) / "sem cobrança agora"
  depois R$29,90/mês | R$0,99/dia após o trial
  CTA: [🎁 Começar 7 dias grátis] (verde)
  Microcopy: "Sem cobrança agora. Depois R$29,90/mês. Cancele quando quiser."

TRIMESTRAL:
  R$24,90/mês | R$29,90 riscado | R$74,90 cobrado a cada 3 meses | Economize R$14,80 (badge verde) | R$0,83/dia
  CTA: [Assinar agora] (roxo)
  Microcopy: "Cancele quando quiser. Garantia de 7 dias."

ANUAL:
  R$19,90/mês | R$79,90 riscado | R$238,80/ano | 75% de desconto (badge verde) | R$0,66/dia
  CTA: [Assinar agora] (roxo)
  Microcopy: "Cancele quando quiser. Garantia de 7 dias."

Badge topo do card: ✦ "Preço de lançamento"

LISTA DE BENEFÍCIOS (8 itens dentro do card, formato "benefício → por que importa"):
  🔥 Sequência de hábitos diários → você vê '27 dias sem falhar' — aí não quer mais parar
  📸 Foto do prato → macro na hora → IA estima calorias em segundos, sem pesagem nem tabela
  🏦 Banco conectado via Open Finance → descobre onde o dinheiro some sem lançar nada manualmente
  ✅ Tarefas com prioridade real → você sabe o que fazer agora — não fica com 40 abas abertas
  📱 Check-in e alertas no WhatsApp → o app te encontra, você não precisa lembrar de abrir
  🏆 XP por hábito, refeição e água → cada escolha certa vira ponto — você sente o progresso todo dia
  🗓️ Calendário + Google Calendar → sua agenda e seus hábitos no mesmo lugar, sem duplicar nada
  🍅 Pomodoro e cronômetro de trabalho → você vê quanto tempo trabalhou de verdade hoje

AUSENTE NO CARD: módulo de treinos, assistente de voz Lu, quarto 3D, recompensas físicas

──────────────────────────────────────────────────────────────
SEÇÃO 11: GARANTIA
──────────────────────────────────────────────────────────────
(sem ID próprio, seção após #pricing)

Card verde com borda suave:
  Ícone: ShieldCheck (escudo com check)
  HEADLINE: "Garantia incondicional de 7 dias"
  BODY: "Se dentro dos primeiros 7 dias você sentir que não mudou nada na sua rotina, devolvemos 100% do valor — sem perguntas, sem burocracia, sem letra miúda."
  Destaques: ✓ Reembolso em 48h | ✓ Zero burocracia
  Rodapé: 🔒 SSL Seguro | 🛡️ Dados criptografados | 🔑 Segurança bancária

PROBLEMA: A garantia tem apenas 7 dias, idêntico ao período do trial gratuito. Na prática, o usuário nunca paga antes dos 7 dias expirarem (plano mensal com trial), então a garantia não adiciona confiança real para esse plano.

──────────────────────────────────────────────────────────────
SEÇÃO 12: FAQ (7 perguntas)
──────────────────────────────────────────────────────────────
ID: #faq

HEADLINE: "Perguntas frequentes"

1. "Isso é só mais um app de produtividade?"
   R: "Não. Apps de produtividade resolvem um pedaço do problema. O Lumeon é um sistema integrado que conecta hábitos, finanças, nutrição, tarefas, calendário e produtividade num único lugar. Quando você registra uma refeição, isso alimenta seu dashboard. Quando completa um hábito, ganha XP que muda seu nível e seu quarto 3D. Tudo conversa entre si."

2. "Eu já tentei me organizar antes e não funcionou."
   R: "Exatamente por isso o Lumeon existe. Apps fragmentados exigem que você mantenha disciplina em 5 lugares diferentes. O Lumeon centraliza tudo e usa gamificação para que a consistência seja recompensada — não só cobrada. Streaks, XP, níveis e escudos criam um sistema que funciona com a sua psicologia, não contra ela."

3. "Parece muita coisa. Não sei se vou usar tudo."
   R: "E não precisa. O Lumeon é modular. Comece só com hábitos. Quando sentir confiança, adicione finanças. Depois nutrição. O dashboard se adapta ao que você usa. Nenhum módulo é obrigatório."

4. "Não confio em colocar meus dados financeiros."
   R: "Seus dados são acessados via Pluggy, regulada pelo Banco Central. Conexão read-only — ninguém pode movimentar sua conta. Nenhuma senha bancária é armazenada. Mesma tecnologia usada por Nubank e XP. Criptografia em trânsito (HTTPS) e em repouso. Não vendemos nem compartilhamos dados."

5. "Como funciona a IA de nutrição?"
   R: "4 formas: foto do prato, código de barras, foto do rótulo ou texto. A IA estima calorias, proteínas, carboidratos e gorduras em segundos."

6. "Funciona no celular?"
   R: "Sim! O Lumeon funciona perfeitamente no navegador do celular. Você pode adicionar à tela inicial e ele funciona como um app nativo — sem precisar baixar nada na App Store. Todas as funcionalidades disponíveis no desktop também funcionam no mobile, com interface otimizada para telas menores. E os lembretes chegam via WhatsApp, então você nunca perde nada."

7. "Posso cancelar a qualquer momento?"
   R: "Sim. Sem fidelidade. Cancele quando quiser. Garantia de 7 dias — devolvemos seu dinheiro sem perguntas."

──────────────────────────────────────────────────────────────
SEÇÃO 13: MANIFESTO
──────────────────────────────────────────────────────────────
ID: #manifesto — seção emocional/brand

Logo Lumeon (60% opacidade, centralizado)
Parágrafos em cor secundária (#8A8F98), espaçados, tamanho médio:

  "Organização pessoal não deveria ser um fardo."
  "Não deveria exigir planilhas complexas, 7 apps abertos ou disciplina sobre-humana."
  "Quando você conecta todas as áreas da sua vida num único sistema inteligente, [algo muda.]"
  "A consistência deixa de ser sacrifício e vira jogo. O progresso ganha forma — no seu dashboard, no seu nível, no seu quarto."
  "Construímos o Lumeon para quem já tentou dezenas de vezes e esbarrou na mesma parede: [ferramentas que não conversam entre si.]"
  "[Esse problema acabou.]"

Fechamento: "Bem-vindo ao Lumeon." (com gradiente animado)

──────────────────────────────────────────────────────────────
SEÇÃO 14: FINAL CTA
──────────────────────────────────────────────────────────────
ID: #cta-final

HEADLINE (muito grande — 6xl): "Sua vida não vai se organizar sozinha."
SUBHEADLINE: "Mas também não precisa ser tão difícil."

Badge verde: "7 dias grátis — sem cobrança agora"

CTA (botão verde, grande): [🎁 Começar 7 dias grátis] → scroll para #pricing

3 microcopys: ✓ Sem cobrança agora | ✓ Cancele quando quiser | ✓ 2 min setup

──────────────────────────────────────────────────────────────
SEÇÃO 15: FOOTER
──────────────────────────────────────────────────────────────
Logo Lumeon (60% opacidade) | Links: Como funciona | Preços | FAQ | Privacidade | Termos
"2026 Lumeon · Feito com ♥ no Brasil"

━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
 PARTE 3 — ELEMENTOS TÉCNICOS E UX
━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━

ANIMAÇÕES E INTERATIVIDADE:
- Background: canvas com 120 partículas interativas (desktop) / 55 (mobile), reagem ao scroll com física de inércia
- Fade-in: todos elementos entram com translateY(40px) → 0, opacity 0 → 1, ao entrar no viewport
- AnimatedGradientText: gradiente roxo→ciano→magenta→dourado animado continuamente (usado na H1 e títulos)
- Contadores animados: não usados na versão atual
- Marquee de depoimentos: JS-driven, pausa no hover (desktop), carrossel swipe (mobile)
- Carrossel mobile de screenshots: troca automática a cada 3s

FLUXO DE CHECKOUT:
- CTA → scroll para #pricing (ao clicar qualquer CTA principal)
- #pricing → usuário seleciona plano → clica no botão → abre Stripe Hosted Checkout (redirect)
- Mobile: redirect sempre (Stripe Hosted)
- Desktop: era Embedded Checkout (mas código mostra que redirectToHostedCheckout é a função usada)
- Trial: apenas plano Mensal tem trial de 7 dias

TRACKING:
- Facebook Pixel (ViewContent ao carregar, InitiateCheckout ao clicar CTA)
- LP Tracker interno (cta_click, checkout_open, plan_select, checkout_abandon)
- UTMs salvos em cookie lumeon_attr

AUSÊNCIAS CRÍTICAS NA PÁGINA:
- Número total de usuários / social proof quantitativo
- Vídeo demo do produto (overview)
- Screenshots no hero
- App Store / Play Store badges (produto é web, mas poderia mencionar PWA)
- Logos de parceiros / integrações conhecidas (Google, bancos)
- Avaliações externas verificáveis
- Nome/rosto dos fundadores / "quem fez isso"
- Data de fundação / credibilidade da empresa
- Casos de uso por persona (estudante vs profissional vs atleta)

ORDEM DAS SEÇÕES (avaliação de fluxo):
Hero → Pain → Consolidation → Features (9 módulos) → Mobile → Comparison → Gamification → Compound → Social Proof → Pricing → Guarantee → FAQ → Manifesto → Final CTA → Footer

CTAs NA PÁGINA:
- Hero: "Começar 7 dias grátis" (verde, link âncora #pricing)
- Sticky bar mobile: "7 dias grátis" (verde, scroll para #pricing)
- Final CTA: "Começar 7 dias grátis" (verde, scroll para #pricing)
- Pricing: "Começar 7 dias grátis" (mensal, verde) / "Assinar agora" (trimestral/anual, roxo)
- MidCta component existe no código mas NÃO é usado entre seções (oportunidade perdida)

COR DOS CTAs:
- Trial (mensal): verde (#16a34a / bg-green-600)
- Assinatura direta (trimestral/anual): roxo (bg-primary-600 / #7c3aed)
- Conflito visual: 2 cores de CTA diferentes podem criar confusão
"""

# ─────────────────────────────────────────────────────────────────────────────
#  PROMPT BASE (enviado a GPT e Gemini com suas instruções específicas)
# ─────────────────────────────────────────────────────────────────────────────
SYSTEM_PROMPT = """Você é um especialista sênior em CRO (Conversion Rate Optimization), copywriting persuasivo e design de landing pages de alta conversão.

Você tem profundo conhecimento em:
- Psicologia do consumidor e gatilhos mentais
- Copy direta ao ponto, específica e orientada a conversão
- Estrutura de páginas de vendas (AIDA, PAS, Value Ladder)
- Análise crítica de ofertas, headlines e mecanismos de persuasão
- UX persuasiva e hierarquia visual para conversão
- Testes A/B e otimização baseada em dados
- SaaS B2C, produtos digitais e mercado brasileiro

Seja BRUTALMENTE honesto. Sua missão não é validar — é encontrar TUDO que pode estar matando a conversão. Seja tão crítico quanto um consultor de CRO que cobra R$50.000 por um projeto. Evite feedback genérico, vago ou diplomático. Cada ponto deve ser específico, justificado e acionável."""

ANALYSIS_PROMPT_TEMPLATE = """Você recebeu a representação estruturada e completa de uma landing page real, incluindo todo o contexto do produto subjacente.

{page_representation}

{previous_analyses}

Analise esta landing page com profundidade máxima e retorne um JSON com exatamente este schema:

{{
  "model": "{model_name}",
  "summary": {{
    "overall_score": <0-10, honesto e crítico>,
    "conversion_potential_score": <0-10>,
    "copy_score": <0-10>,
    "offer_clarity_score": <0-10>,
    "layout_score": <0-10>,
    "trust_score": <0-10>,
    "friction_score": <0-10, onde 10 = máxima fricção>
  }},
  "diagnosis": {{
    "biggest_strengths": [<3-5 pontos fortes reais e específicos>],
    "biggest_weaknesses": [<5-8 fraquezas críticas específicas>],
    "conversion_blockers": [<os 3-5 maiores bloqueadores de conversão hoje>],
    "missing_elements": [<o que falta e deveria estar presente>],
    "redundancies": [<o que está repetido desnecessariamente>],
    "confusing_sections": [<seções que confundem ou criam dúvida>],
    "trust_gaps": [<lacunas de confiança e credibilidade>],
    "objection_handling_gaps": [<objeções importantes NÃO tratadas>],
    "cta_issues": [<problemas específicos nos CTAs>],
    "offer_issues": [<problemas na apresentação da oferta>],
    "layout_issues": [<problemas de layout e hierarquia visual>]
  }},
  "section_by_section_review": [
    {{
      "section_name": "<nome da seção>",
      "section_goal": "<objetivo esperado da seção>",
      "current_effectiveness": <0-10>,
      "what_exists_today": "<descrição crítica do que existe>",
      "problems_found": [<problemas específicos>],
      "what_should_be_improved": [<melhorias concretas>],
      "what_should_be_removed": [<o que cortar>],
      "what_should_be_added": [<o que adicionar>],
      "rewrite_suggestions": [<sugestões de reescrita específicas>]
    }}
  ],
  "copy_improvements": {{
    "headline": [<alternativas e melhorias>],
    "subheadline": [<alternativas e melhorias>],
    "bullets": [<melhorias para os bullets da página>],
    "cta": [<alternativas e melhorias>],
    "offer_presentation": [<como melhorar a apresentação da oferta>],
    "guarantee": [<como melhorar a garantia>],
    "faq": [<perguntas faltantes ou respostas fracas>],
    "objection_handling": [<como tratar objeções não cobertas>]
  }},
  "strategic_recommendations": {{
    "high_impact_low_effort": [<mudanças rápidas de alto impacto>],
    "high_impact_high_effort": [<mudanças estratégicas maiores>],
    "ab_tests": [
      {{
        "hypothesis": "<hipótese do teste>",
        "variant_a": "<controle atual>",
        "variant_b": "<variante a testar>",
        "expected_impact": "<impacto esperado>"
      }}
    ],
    "new_sections_to_add": [<seções que deveriam existir e não existem>],
    "sections_to_merge_or_remove": [<seções redundantes ou desnecessárias>]
  }},
  "rewrites": {{
    "new_headline_options": [<5 opções de headline alternativas>],
    "new_subheadline_options": [<3-5 subheadlines alternativas>],
    "new_cta_options": [<5 opções de CTA text alternativas>],
    "new_offer_angle_options": [<2-3 ângulos de oferta alternativos>],
    "example_rewritten_sections": [
      {{
        "section": "<nome da seção>",
        "original": "<texto original>",
        "rewritten": "<versão melhorada completa>"
      }}
    ]
  }}
}}

IMPORTANTE:
- Retorne APENAS o JSON válido, sem nenhum texto antes ou depois
- Seja extremamente específico — cite trechos reais da página
- Seja implacável: o objetivo é aumentar conversão, não preservar sentimentos
- Leve em conta TODO o contexto do produto (as 12 funcionalidades implementadas)
- Identifique features implementadas que estão sendo sub-comunicadas
- Identifique promessas na LP que podem criar expectativas falsas"""

# ─────────────────────────────────────────────────────────────────────────────
#  API CALLS
# ─────────────────────────────────────────────────────────────────────────────
def call_openai(prompt: str, system: str, model: str = GPT_MODEL) -> str:
    payload = json.dumps({
        "model": model,
        "messages": [
            {"role": "system", "content": system},
            {"role": "user", "content": prompt}
        ],
        "max_completion_tokens": 32000,
    }).encode()

    req = urllib.request.Request(
        "https://api.openai.com/v1/chat/completions",
        data=payload,
        headers={
            "Authorization": f"Bearer {OPENAI_KEY}",
            "Content-Type": "application/json"
        }
    )
    try:
        with urllib.request.urlopen(req, timeout=300) as r:
            data = json.loads(r.read())
            content = data["choices"][0]["message"]["content"]
            # Strip markdown code blocks if present
            if "```json" in content:
                content = content.split("```json")[1].split("```")[0].strip()
            elif "```" in content:
                content = content.split("```")[1].split("```")[0].strip()
            return content
    except urllib.error.HTTPError as e:
        body = e.read().decode()
        raise Exception(f"HTTP {e.code}: {body}")


def call_gemini(prompt: str, system: str, model: str = GEMINI_MODEL, retries: int = 3) -> str:
    full_prompt = f"{system}\n\n{prompt}"
    payload = json.dumps({
        "contents": [{"parts": [{"text": full_prompt}]}],
        "generationConfig": {
            "maxOutputTokens": 65536,
            "temperature": 0.3
        }
    }).encode()

    url = f"https://generativelanguage.googleapis.com/v1beta/models/{model}:generateContent?key={GEMINI_KEY}"

    for attempt in range(retries):
        try:
            req = urllib.request.Request(url, data=payload, headers={"Content-Type": "application/json"})
            with urllib.request.urlopen(req, timeout=300) as r:
                data = json.loads(r.read())
                text = data["candidates"][0]["content"]["parts"][0]["text"]
                # Strip markdown code blocks if present
                if "```json" in text:
                    text = text.split("```json")[1].split("```")[0].strip()
                elif "```" in text:
                    text = text.split("```")[1].split("```")[0].strip()
                return text
        except urllib.error.HTTPError as e:
            body = e.read().decode()
            if e.code == 429 and attempt < retries - 1:
                wait = 30 * (attempt + 1)
                print(f"    Rate limit (429). Aguardando {wait}s antes de tentar novamente...")
                time.sleep(wait)
                continue
            raise Exception(f"HTTP {e.code}: {body}")
    raise Exception("Gemini: máximo de tentativas atingido")


# ─────────────────────────────────────────────────────────────────────────────
#  MAIN
# ─────────────────────────────────────────────────────────────────────────────
def main():
    gemini_only = "--gemini-only" in sys.argv
    # If gemini-only, load latest GPT result
    existing_gpt = None
    if gemini_only:
        gpt_files = sorted(RESULTS_DIR.glob("gpt54_2*.json"), reverse=True)
        if gpt_files:
            existing_gpt = json.loads(gpt_files[0].read_text())
            print(f"  Usando GPT result existente: {gpt_files[0].name}")

    ts = datetime.now().strftime("%Y%m%d_%H%M%S")
    print(f"\n{'='*70}")
    print(f"  LUMEON LANDING PAGE AUDIT — {datetime.now().strftime('%d/%m/%Y %H:%M')}")
    print(f"{'='*70}\n")

    # ── ETAPA 3: GPT-5.4 ────────────────────────────────────────────────────
    if existing_gpt:
        gpt_analysis = existing_gpt
        print(f"[ETAPA 3] GPT-5.4 (cached) — Overall score: {gpt_analysis.get('summary', {}).get('overall_score', '?')}/10")
    else:
        print(f"[ETAPA 3] Enviando para GPT-5.4...")
    if not existing_gpt:
        gpt_prompt = ANALYSIS_PROMPT_TEMPLATE.format(
            page_representation=PAGE_REPRESENTATION,
            previous_analyses="",
            model_name="gpt-5.4"
        )
        try:
            t0 = time.time()
            gpt_raw = call_openai(gpt_prompt, SYSTEM_PROMPT)
            gpt_elapsed = round(time.time() - t0, 1)
            gpt_analysis = json.loads(gpt_raw)
            gpt_file = RESULTS_DIR / f"gpt54_{ts}.json"
            gpt_file.write_text(json.dumps(gpt_analysis, ensure_ascii=False, indent=2))
            print(f"  ✓ GPT-5.4 concluído em {gpt_elapsed}s → {gpt_file.name}")
            print(f"    Overall score: {gpt_analysis.get('summary', {}).get('overall_score', '?')}/10")
        except Exception as e:
            print(f"  ✗ GPT-5.4 ERRO: {e}")
            gpt_analysis = {"error": str(e), "model": "gpt-5.4"}
            gpt_file = RESULTS_DIR / f"gpt54_error_{ts}.json"
            gpt_file.write_text(json.dumps(gpt_analysis, ensure_ascii=False, indent=2))

    # ── ETAPA 4: Gemini ──────────────────────────────────────────────────────
    print(f"\n[ETAPA 4] Enviando para Gemini ({GEMINI_MODEL})...")
    previous = f"""
=== ANÁLISE DO GPT-5.4 (para referência — faça sua própria análise independente) ===
{json.dumps(gpt_analysis, ensure_ascii=False, indent=2)}
=== FIM DA ANÁLISE DO GPT-5.4 ===

Agora faça sua própria análise INDEPENDENTE da página. Você pode concordar ou discordar do GPT — o que importa é sua avaliação genuína.
"""
    gemini_prompt = ANALYSIS_PROMPT_TEMPLATE.format(
        page_representation=PAGE_REPRESENTATION,
        previous_analyses=previous,
        model_name=GEMINI_MODEL
    )
    try:
        t0 = time.time()
        gemini_raw = call_gemini(gemini_prompt, SYSTEM_PROMPT)
        gemini_elapsed = round(time.time() - t0, 1)
        gemini_analysis = json.loads(gemini_raw)
        gemini_file = RESULTS_DIR / f"gemini_{ts}.json"
        gemini_file.write_text(json.dumps(gemini_analysis, ensure_ascii=False, indent=2))
        print(f"  ✓ Gemini concluído em {gemini_elapsed}s → {gemini_file.name}")
        print(f"    Overall score: {gemini_analysis.get('summary', {}).get('overall_score', '?')}/10")
    except Exception as e:
        print(f"  ✗ Gemini ERRO: {e}")
        gemini_analysis = {"error": str(e), "model": GEMINI_MODEL}
        gemini_file = RESULTS_DIR / f"gemini_error_{ts}.json"
        gemini_file.write_text(json.dumps(gemini_analysis, ensure_ascii=False, indent=2))

    # ── SALVAR COMBINADO ─────────────────────────────────────────────────────
    combined = {
        "timestamp": ts,
        "page_url": "https://lumeonapp.com/",
        "gpt_analysis": gpt_analysis,
        "gemini_analysis": gemini_analysis
    }
    combined_file = RESULTS_DIR / f"combined_{ts}.json"
    combined_file.write_text(json.dumps(combined, ensure_ascii=False, indent=2))

    print(f"\n{'='*70}")
    print(f"  ANÁLISES CONCLUÍDAS")
    print(f"  Arquivo combinado: {combined_file}")
    print(f"{'='*70}\n")
    print("  → Claude irá ler os resultados e gerar o relatório final consolidado.")

    return combined_file


if __name__ == "__main__":
    result_file = main()
    print(f"\nARQUIVO_RESULTADO: {result_file}")
