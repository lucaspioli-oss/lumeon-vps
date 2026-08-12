import type { Metadata } from "next"
import Link from "next/link"
import { Archivo, IBM_Plex_Mono } from "next/font/google"

const display = Archivo({
  subsets: ["latin"],
  weight: ["500", "600", "700"],
  variable: "--vd-display",
  display: "swap",
})

const mono = IBM_Plex_Mono({
  subsets: ["latin"],
  weight: ["400", "500"],
  variable: "--vd-mono",
  display: "swap",
})

/* ─────────────────────────────────────────────────────────────
   DADOS DA EMPRESA
   Campos em branco simplesmente não aparecem na página — preencha
   conforme o cartão CNPJ / contrato social para que a página bata
   com os documentos enviados na verificação de negócio.
   ───────────────────────────────────────────────────────────── */
type DadosEmpresa = {
  nomeFantasia: string
  razaoSocial: string
  cnpj: string
  inscricaoEstadual: string
  naturezaJuridica: string
  situacao: string
  atividades: string
  endereco: string
  bairro: string
  cidadeUf: string
  cep: string
  pais: string
  telefone: string
  /** Telefone exatamente como consta no comprovante de inscrição no CNPJ. */
  telefoneCadastral: string
  email: string
  site: string
  siteUrl: string
  responsavel: string
}

const EMPRESA: DadosEmpresa = {
  nomeFantasia: "Vivid Digital",
  razaoSocial: "Vivid Digital Ltda",
  cnpj: "50.313.798/0001-08",
  inscricaoEstadual: "206.855.310.110",
  naturezaJuridica: "Sociedade Empresária Limitada",
  situacao: "Ativa desde 13/04/2023",
  atividades:
    "Treinamento em desenvolvimento profissional e gerencial · Edição de livros · Comércio varejista de livros · Promoção de vendas · Marketing direto · Pesquisas de mercado e de opinião pública · Intermediação e agenciamento de serviços e negócios em geral, exceto imobiliários · Serviços combinados de escritório e apoio administrativo · Comércio varejista de outros produtos",
  endereco: "Rua Caldas Novas, 50 — Conj. 85, Cond. Beta Trade",
  bairro: "Bethaville I",
  cidadeUf: "Barueri/SP",
  cep: "CEP 06404-301",
  pais: "Brasil",
  telefone: "+55 11 98115-3200",
  telefoneCadastral: "(11) 8103-3200",
  email: "contato@lumeonapp.com",
  site: "lumeonapp.com",
  siteUrl: "https://lumeonapp.com",
  responsavel: "",
}

const ATUACAO = [
  {
    titulo: "Método em forma de produto",
    texto:
      "Transformamos práticas de desenvolvimento pessoal e profissional em ferramentas de uso diário, criadas e mantidas por nós.",
  },
  {
    titulo: "Plataforma própria",
    texto:
      "Mantemos nossa plataforma no ar em servidor próprio, com backup diário, monitoramento e responsabilidade direta sobre os dados de quem usa.",
  },
  {
    titulo: "Relacionamento com o assinante",
    texto:
      "Atendemos por e-mail, telefone e canal público de suporte, com política de privacidade e termos de uso publicados e acessíveis.",
  },
]

/** Identificação legível por máquina — usada por buscadores e verificações. */
const JSON_LD = {
  "@context": "https://schema.org",
  "@type": "Organization",
  name: EMPRESA.nomeFantasia,
  legalName: EMPRESA.razaoSocial,
  taxID: EMPRESA.cnpj,
  url: `${EMPRESA.siteUrl}/institucional`,
  email: EMPRESA.email,
  telephone: EMPRESA.telefone,
  description:
    "Empresa brasileira dedicada ao desenvolvimento pessoal e profissional. Cria e opera produtos digitais próprios, distribuídos por assinatura.",
  contactPoint: {
    "@type": "ContactPoint",
    contactType: "customer support",
    telephone: EMPRESA.telefone,
    email: EMPRESA.email,
    areaServed: "BR",
    availableLanguage: ["Portuguese", "English", "Spanish"],
  },
  address: {
    "@type": "PostalAddress",
    streetAddress: EMPRESA.endereco,
    addressLocality: "Barueri",
    addressRegion: "SP",
    postalCode: "06404-301",
    addressCountry: "BR",
  },
  makesOffer: {
    "@type": "Offer",
    itemOffered: {
      "@type": "SoftwareApplication",
      name: "Lumeon",
      applicationCategory: "LifestyleApplication",
      operatingSystem: "Web, iOS",
      url: EMPRESA.siteUrl,
    },
  },
}

export const metadata: Metadata = {
  title: "Vivid Digital Ltda — Institucional",
  description:
    "Vivid Digital Ltda (CNPJ 50.313.798/0001-08), Barueri/SP. Empresa brasileira dedicada ao desenvolvimento pessoal e profissional, responsável pelo aplicativo Lumeon. Dados cadastrais e canais de contato.",
  openGraph: {
    title: "Vivid Digital Ltda — Institucional",
    description:
      "Empresa brasileira dedicada ao desenvolvimento pessoal e profissional. Dados cadastrais, produtos e canais de contato.",
    url: "https://lumeonapp.com/institucional",
    siteName: "Vivid Digital",
    locale: "pt_BR",
    type: "website",
  },
}

export default function InstitucionalPage() {
  return (
    <div className={`vd-root ${display.variable} ${mono.variable}`}>
      <style dangerouslySetInnerHTML={{ __html: CSS }} />
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(JSON_LD) }}
      />

      {/* Régua espectral — assinatura da marca */}
      <div className="vd-spectrum" aria-hidden="true" />

      <header className="vd-header">
        <div className="vd-shell vd-header-inner">
          <Link href="/institucional" className="vd-wordmark" aria-label="Vivid Digital">
            <span className="vd-wordmark-a">Vivid</span>
            <span className="vd-wordmark-b">Digital</span>
          </Link>
          <nav className="vd-nav" aria-label="Seções desta página">
            <a href="#empresa">Empresa</a>
            <a href="#produtos">Produtos</a>
            <a href="#dados">Dados cadastrais</a>
            <a href="#contato">Contato</a>
          </nav>
        </div>
      </header>

      <main className="vd-shell">
        {/* ── Hero ─────────────────────────────────────────── */}
        <section className="vd-hero">
          <p className="vd-eyebrow vd-fade" style={{ animationDelay: "60ms" }}>
            Desenvolvimento pessoal e profissional · {EMPRESA.cidadeUf} · {EMPRESA.pais}
          </p>
          <h1 className="vd-h1 vd-fade" style={{ animationDelay: "140ms" }}>
            Ferramentas de desenvolvimento pessoal, usadas todos os dias.
          </h1>
          <p className="vd-lead vd-fade" style={{ animationDelay: "220ms" }}>
            A {EMPRESA.nomeFantasia} cria e opera produtos digitais próprios voltados ao
            desenvolvimento pessoal e profissional. Entregamos esse trabalho por assinatura,
            em um aplicativo que mantemos de ponta a ponta: da infraestrutura ao atendimento
            de quem escreve para nós.
          </p>

          <dl className="vd-facts vd-fade" style={{ animationDelay: "300ms" }}>
            <div>
              <dt>CNPJ</dt>
              <dd>{EMPRESA.cnpj}</dd>
            </div>
            <div>
              <dt>Produtos no ar</dt>
              <dd>1</dd>
            </div>
            <div>
              <dt>Plataformas</dt>
              <dd>Web · iOS</dd>
            </div>
            <div>
              <dt>Site oficial</dt>
              <dd>
                <a href={EMPRESA.siteUrl} className="vd-link">
                  {EMPRESA.site}
                </a>
              </dd>
            </div>
          </dl>
        </section>

        <Prisma />

        {/* ── Empresa ──────────────────────────────────────── */}
        <Bloco id="empresa" indice={0} rotulo="Quem somos" titulo="A empresa">
          <p className="vd-body">
            A {EMPRESA.razaoSocial} é uma empresa brasileira dedicada ao desenvolvimento
            pessoal e profissional. Em vez de conteúdo solto, entregamos método em forma de
            produto: uma ferramenta que acompanha a pessoa no dia a dia — hábitos, rotina,
            metas, finanças e progresso — publicada como aplicativo próprio.
          </p>
          <p className="vd-body">
            Trabalhamos com um número pequeno de produtos e cuidamos deles de ponta a ponta:
            concepção, desenvolvimento, publicação nas lojas, cobrança e suporte. Nossa
            receita vem da assinatura paga pelos próprios usuários — não vendemos dados nem
            veiculamos publicidade de terceiros dentro dos produtos.
          </p>

          <div className="vd-grid-3">
            {ATUACAO.map((item) => (
              <article key={item.titulo} className="vd-cell">
                <h3>{item.titulo}</h3>
                <p>{item.texto}</p>
              </article>
            ))}
          </div>
        </Bloco>

        {/* ── Produtos ─────────────────────────────────────── */}
        <Bloco
          id="produtos"
          indice={1}
          rotulo="O que operamos"
          titulo="Produtos"
        >
          <p className="vd-body">
            Todo aplicativo listado abaixo é desenvolvido, publicado e mantido pela{" "}
            {EMPRESA.nomeFantasia}.
          </p>

          <article className="vd-produto">
            <div className="vd-produto-faixa" aria-hidden="true" />
            <div className="vd-produto-topo">
              <div>
                <h3 className="vd-produto-nome">Lumeon</h3>
                <p className="vd-produto-tag">
                  Desenvolvimento pessoal com acompanhamento diário
                </p>
              </div>
              <span className="vd-status">
                <span className="vd-status-ponto" aria-hidden="true" />
                No ar
              </span>
            </div>

            <p className="vd-body">
              Aplicativo de rotina e evolução pessoal. Reúne acompanhamento de hábitos,
              tarefas, agenda, controle financeiro, registro de alimentação, treinos e
              estudos em um só lugar, com um sistema de progressão que transforma a
              constância do usuário em evolução visível.
            </p>

            <ul className="vd-chips">
              <li>Web</li>
              <li>iOS</li>
              <li>Assinatura</li>
              <li>Português · Inglês · Espanhol</li>
            </ul>

            <div className="vd-produto-links">
              <a href={EMPRESA.siteUrl} className="vd-btn vd-btn-primario">
                lumeonapp.com
              </a>
              <a
                href="https://apps.apple.com/app/id6764142153"
                className="vd-btn"
                rel="noopener"
              >
                App Store
              </a>
              <Link href="/termos" className="vd-btn">
                Termos de uso
              </Link>
              <Link href="/privacidade" className="vd-btn">
                Privacidade
              </Link>
              <Link href="/suporte" className="vd-btn">
                Suporte
              </Link>
            </div>
          </article>
        </Bloco>

        {/* ── Dados cadastrais ─────────────────────────────── */}
        <Bloco
          id="dados"
          indice={2}
          rotulo="Identificação"
          titulo="Dados cadastrais"
        >
          <p className="vd-body">
            Informações de registro da empresa responsável pelos produtos acima.
          </p>

          <dl className="vd-registro">
            <Registro rotulo="Nome empresarial" valor={EMPRESA.razaoSocial} />
            <Registro rotulo="Nome fantasia" valor={EMPRESA.nomeFantasia} />
            <Registro rotulo="CNPJ" valor={EMPRESA.cnpj} />
            <Registro rotulo="Inscrição estadual" valor={EMPRESA.inscricaoEstadual} />
            <Registro rotulo="Natureza jurídica" valor={EMPRESA.naturezaJuridica} />
            <Registro rotulo="Situação cadastral" valor={EMPRESA.situacao} />
            <Registro
              rotulo="Endereço"
              valor={[EMPRESA.endereco, EMPRESA.bairro].filter(Boolean).join(" · ")}
            />
            <Registro
              rotulo="Município"
              valor={[EMPRESA.cidadeUf, EMPRESA.cep, EMPRESA.pais]
                .filter(Boolean)
                .join(" · ")}
            />
            <Registro
              rotulo="Atividades registradas"
              valor={EMPRESA.atividades}
            />
            <Registro rotulo="Responsável" valor={EMPRESA.responsavel} />
            {/* Reproduz o comprovante de inscrição no CNPJ tal como registrado —
                sem link, porque o número consta lá sem o nono dígito. */}
            <Registro
              rotulo="Telefone no cadastro CNPJ"
              valor={EMPRESA.telefoneCadastral}
            />
            <Registro
              rotulo="Telefone comercial"
              valor={EMPRESA.telefone}
              href={`tel:${EMPRESA.telefone.replace(/[^\d+]/g, "")}`}
            />
            <Registro
              rotulo="E-mail"
              valor={EMPRESA.email}
              href={`mailto:${EMPRESA.email}`}
            />
            <Registro rotulo="Site" valor={EMPRESA.site} href={EMPRESA.siteUrl} />
          </dl>
        </Bloco>

        {/* ── Contato ──────────────────────────────────────── */}
        <Bloco id="contato" indice={3} rotulo="Fale conosco" titulo="Contato">
          <p className="vd-body">
            Para assuntos comerciais, imprensa, parcerias ou questões legais, escreva para o
            endereço abaixo. Usuários dos aplicativos são atendidos pelo mesmo canal.
          </p>

          <div className="vd-contato">
            <div>
              <p className="vd-contato-rotulo">E-mail</p>
              <a href={`mailto:${EMPRESA.email}`} className="vd-contato-valor">
                {EMPRESA.email}
              </a>
            </div>
            {EMPRESA.telefone ? (
              <div>
                <p className="vd-contato-rotulo">Telefone</p>
                <a
                  href={`tel:${EMPRESA.telefone.replace(/[^\d+]/g, "")}`}
                  className="vd-contato-valor"
                >
                  {EMPRESA.telefone}
                </a>
              </div>
            ) : null}
            <div>
              <p className="vd-contato-rotulo">Suporte ao usuário</p>
              <Link href="/suporte" className="vd-contato-valor">
                Central de ajuda
              </Link>
            </div>
            <div className="vd-contato-endereco">
              <p className="vd-contato-rotulo">Endereço</p>
              <address>
                {EMPRESA.endereco}
                <br />
                {EMPRESA.bairro} · {EMPRESA.cidadeUf}
                <br />
                {EMPRESA.cep} · {EMPRESA.pais}
              </address>
            </div>
          </div>
        </Bloco>
      </main>

      <footer className="vd-footer">
        <div className="vd-shell vd-footer-inner">
          <p className="vd-footer-marca">
            {EMPRESA.razaoSocial || EMPRESA.nomeFantasia}
            {EMPRESA.cnpj ? ` · CNPJ ${EMPRESA.cnpj}` : ""}
          </p>
          <div className="vd-footer-links">
            <Link href="/termos">Termos</Link>
            <Link href="/privacidade">Privacidade</Link>
            <Link href="/suporte">Suporte</Link>
            <Link href="/">Lumeon</Link>
          </div>
        </div>
      </footer>
    </div>
  )
}

/* ── Componentes ────────────────────────────────────────────── */

/**
 * Assinatura visual da marca: um prisma. A luz da empresa entra inteira e sai
 * decomposta — cada comprimento de onda é um produto. Hoje um deles tem nome.
 */
function Prisma() {
  // Dispersão real: todo comprimento de onda desvia para o mesmo lado,
  // o violeta mais que o vermelho.
  const raios = [
    { cor: "#FF6B4A", y: 84 },
    { cor: "#FFB84D", y: 98 },
    { cor: "#4ADE9B", y: 114 },
    { cor: "#55A8FF", y: 132 },
    { cor: "#A78BFA", y: 154 },
  ]

  return (
    <div className="vd-prisma">
      <svg
        viewBox="0 0 1080 178"
        role="img"
        aria-label="Diagrama: a Vivid Digital como luz que se decompõe em produtos; um deles é o Lumeon."
      >
        <defs>
          <linearGradient id="vd-fade" x1="0" x2="1" y1="0" y2="0">
            <stop offset="0%" stopColor="#fff" stopOpacity="1" />
            <stop offset="72%" stopColor="#fff" stopOpacity="1" />
            <stop offset="100%" stopColor="#fff" stopOpacity="0" />
          </linearGradient>
          <mask id="vd-mask">
            <rect x="500" y="0" width="580" height="178" fill="url(#vd-fade)" />
          </mask>
        </defs>

        {/* Feixe de entrada */}
        <line
          className="vd-feixe"
          x1="0"
          y1="75"
          x2="455"
          y2="75"
          stroke="#EDEFF4"
          strokeOpacity="0.5"
          strokeWidth="1"
        />
        <text className="vd-prisma-label" x="0" y="63" fill="#767E92">
          Vivid Digital
        </text>

        {/* Prisma */}
        <path
          className="vd-cristal"
          d="M476 26 L516 116 L436 116 Z"
          fill="rgba(255,255,255,0.035)"
          stroke="rgba(255,255,255,0.22)"
          strokeWidth="1"
          strokeLinejoin="round"
        />

        {/* Espectro de saída */}
        <g mask="url(#vd-mask)">
          {raios.map((raio, i) => (
            <line
              key={raio.cor}
              className="vd-raio"
              x1="500"
              y1="80"
              x2="1080"
              y2={raio.y}
              stroke={raio.cor}
              strokeWidth="1.25"
              strokeOpacity="0.85"
              style={{ animationDelay: `${420 + i * 110}ms` }}
            />
          ))}
        </g>
        <text
          className="vd-prisma-label vd-prisma-produto"
          x="1064"
          y="145"
          textAnchor="end"
          fill="#A78BFA"
        >
          Lumeon
        </text>
      </svg>
    </div>
  )
}

function Bloco({
  id,
  indice,
  rotulo,
  titulo,
  children,
}: {
  id: string
  indice: number
  rotulo: string
  titulo: string
  children: React.ReactNode
}) {
  // Cada seção recebe um comprimento de onda do espectro da marca.
  const cor = ["#FF6B4A", "#FFB84D", "#4ADE9B", "#55A8FF"][indice] ?? "#A78BFA"

  return (
    <section id={id} className="vd-bloco">
      <div className="vd-bloco-lado">
        <span className="vd-marcador" style={{ background: cor }} aria-hidden="true" />
        <p className="vd-eyebrow">{rotulo}</p>
        <h2 className="vd-h2">{titulo}</h2>
      </div>
      <div className="vd-bloco-conteudo">{children}</div>
    </section>
  )
}

function Registro({
  rotulo,
  valor,
  href,
}: {
  rotulo: string
  valor?: string
  href?: string
}) {
  if (!valor) return null
  return (
    <div className="vd-registro-linha">
      <dt>{rotulo}</dt>
      <dd>
        {href ? (
          <a href={href} className="vd-link">
            {valor}
          </a>
        ) : (
          valor
        )}
      </dd>
    </div>
  )
}

/* ── Estilos ────────────────────────────────────────────────── */

const CSS = `
.vd-root {
  --ink: #07090F;
  --panel: #0D1017;
  --line: rgba(255,255,255,0.09);
  --line-forte: rgba(255,255,255,0.16);
  --texto: #EDEFF4;
  --corpo: #AFB6C6;
  --fraco: #767E92;
  --spectrum: linear-gradient(90deg,#FF6B4A 0%,#FFB84D 26%,#4ADE9B 52%,#55A8FF 76%,#A78BFA 100%);

  position: relative;
  min-height: 100vh;
  background: var(--ink);
  color: var(--texto);
  font-family: var(--font-inter), system-ui, sans-serif;
  -webkit-font-smoothing: antialiased;
  overflow-x: hidden;
}
.vd-root::before {
  content: "";
  position: absolute;
  inset: 0 0 auto 0;
  height: 520px;
  background: radial-gradient(80% 100% at 50% 0%, rgba(85,168,255,0.07) 0%, rgba(167,139,250,0.05) 38%, transparent 72%);
  pointer-events: none;
}
.vd-shell {
  width: 100%;
  max-width: 1080px;
  margin: 0 auto;
  padding-left: 28px;
  padding-right: 28px;
}

/* Régua espectral */
.vd-spectrum {
  position: relative;
  height: 3px;
  background: var(--spectrum);
  transform-origin: left center;
  animation: vd-reveal 1100ms cubic-bezier(0.16,1,0.3,1) both;
  z-index: 2;
}
@keyframes vd-reveal { from { transform: scaleX(0); } to { transform: scaleX(1); } }

/* Header */
.vd-header {
  position: sticky;
  top: 0;
  z-index: 20;
  background: rgba(7,9,15,0.82);
  backdrop-filter: blur(14px);
  border-bottom: 1px solid var(--line);
}
.vd-header-inner {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 24px;
  height: 66px;
}
.vd-wordmark {
  display: inline-flex;
  align-items: baseline;
  gap: 9px;
  text-decoration: none;
  white-space: nowrap;
}
.vd-wordmark-a {
  font-family: var(--vd-display), system-ui, sans-serif;
  font-weight: 700;
  font-size: 19px;
  letter-spacing: 0.14em;
  text-transform: uppercase;
  color: var(--texto);
}
.vd-wordmark-b {
  font-family: var(--vd-mono), ui-monospace, monospace;
  font-size: 11px;
  letter-spacing: 0.34em;
  text-transform: uppercase;
  color: var(--fraco);
}
.vd-nav {
  display: flex;
  gap: 26px;
  font-family: var(--vd-mono), ui-monospace, monospace;
  font-size: 11.5px;
  letter-spacing: 0.11em;
  text-transform: uppercase;
}
.vd-nav a {
  color: var(--fraco);
  text-decoration: none;
  padding-bottom: 2px;
  border-bottom: 1px solid transparent;
  transition: color 160ms ease, border-color 160ms ease;
}
.vd-nav a:hover { color: var(--texto); border-bottom-color: var(--line-forte); }

/* Hero */
.vd-hero {
  position: relative;
  padding: clamp(72px, 12vw, 132px) 0 clamp(56px, 8vw, 88px);
  max-width: 860px;
}
.vd-eyebrow {
  font-family: var(--vd-mono), ui-monospace, monospace;
  font-size: 11.5px;
  letter-spacing: 0.16em;
  text-transform: uppercase;
  color: var(--fraco);
  margin: 0;
}
.vd-h1 {
  font-family: var(--vd-display), system-ui, sans-serif;
  font-weight: 700;
  font-size: clamp(2.35rem, 6vw, 4.15rem);
  line-height: 0.99;
  letter-spacing: -0.032em;
  margin: 22px 0 0;
  text-wrap: balance;
}
.vd-lead {
  font-size: clamp(1.02rem, 1.6vw, 1.18rem);
  line-height: 1.62;
  color: var(--corpo);
  margin: 26px 0 0;
  max-width: 62ch;
}

/* Ficha rápida do hero */
.vd-facts {
  display: grid;
  grid-template-columns: repeat(4, minmax(0,1fr));
  gap: 1px;
  margin: 52px 0 0;
  background: var(--line);
  border: 1px solid var(--line);
}
.vd-facts > div { background: var(--ink); padding: 18px 20px; }
.vd-facts dt {
  font-family: var(--vd-mono), ui-monospace, monospace;
  font-size: 10.5px;
  letter-spacing: 0.14em;
  text-transform: uppercase;
  color: var(--fraco);
}
.vd-facts dd {
  margin: 9px 0 0;
  font-size: 15px;
  color: var(--texto);
}

/* Prisma — assinatura da marca */
.vd-prisma { padding: 4px 0 clamp(40px, 6vw, 64px); }
.vd-prisma svg { display: block; width: 100%; height: auto; overflow: visible; }
.vd-prisma-label {
  font-family: var(--vd-mono), ui-monospace, monospace;
  font-size: 11px;
  letter-spacing: 0.22em;
  text-transform: uppercase;
}
.vd-feixe {
  stroke-dasharray: 460;
  stroke-dashoffset: 460;
  animation: vd-traco 900ms cubic-bezier(0.4,0,0.2,1) 200ms forwards;
}
.vd-cristal { opacity: 0; animation: vd-surge 600ms ease 900ms forwards; }
.vd-raio {
  stroke-dasharray: 600;
  stroke-dashoffset: 600;
  animation: vd-traco 1100ms cubic-bezier(0.22,1,0.36,1) forwards;
}
.vd-prisma-produto { opacity: 0; animation: vd-surge 700ms ease 1500ms forwards; }
@keyframes vd-traco { to { stroke-dashoffset: 0; } }
@keyframes vd-surge { to { opacity: 1; } }

/* Blocos em formato de dossiê */
.vd-bloco {
  display: grid;
  grid-template-columns: 216px minmax(0,1fr);
  gap: 56px;
  padding: clamp(48px, 6vw, 72px) 0;
  border-top: 1px solid var(--line);
}
.vd-bloco-lado { position: sticky; top: 96px; align-self: start; }
.vd-marcador {
  display: block;
  width: 22px;
  height: 3px;
  margin-bottom: 16px;
}
.vd-h2 {
  font-family: var(--vd-display), system-ui, sans-serif;
  font-weight: 600;
  font-size: 1.55rem;
  letter-spacing: -0.018em;
  margin: 10px 0 0;
}
.vd-body {
  font-size: 1rem;
  line-height: 1.72;
  color: var(--corpo);
  margin: 0 0 18px;
  max-width: 68ch;
}
.vd-body:last-child { margin-bottom: 0; }

/* Três células de atuação */
.vd-grid-3 {
  display: grid;
  grid-template-columns: repeat(3, minmax(0,1fr));
  gap: 1px;
  margin-top: 34px;
  background: var(--line);
  border: 1px solid var(--line);
}
.vd-cell { background: var(--ink); padding: 22px 20px 24px; }
.vd-cell h3 {
  font-family: var(--vd-display), system-ui, sans-serif;
  font-size: 0.95rem;
  font-weight: 600;
  letter-spacing: -0.008em;
  margin: 0 0 10px;
  color: var(--texto);
}
.vd-cell p {
  font-size: 0.885rem;
  line-height: 1.62;
  color: var(--corpo);
  margin: 0;
}

/* Card de produto */
.vd-produto {
  position: relative;
  margin-top: 30px;
  padding: 30px 28px 28px;
  background: var(--panel);
  border: 1px solid var(--line);
  overflow: hidden;
}
.vd-produto-faixa {
  position: absolute;
  top: 0; left: 0; right: 0;
  height: 2px;
  background: #A78BFA;
}
.vd-produto-topo {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 20px;
  margin-bottom: 20px;
}
.vd-produto-nome {
  font-family: var(--vd-display), system-ui, sans-serif;
  font-size: 1.6rem;
  font-weight: 700;
  letter-spacing: -0.022em;
  margin: 0;
}
.vd-produto-tag {
  font-size: 0.9rem;
  color: var(--fraco);
  margin: 5px 0 0;
}
.vd-status {
  display: inline-flex;
  align-items: center;
  gap: 8px;
  font-family: var(--vd-mono), ui-monospace, monospace;
  font-size: 10.5px;
  letter-spacing: 0.14em;
  text-transform: uppercase;
  color: #4ADE9B;
  border: 1px solid rgba(74,222,155,0.3);
  border-radius: 999px;
  padding: 5px 12px;
  white-space: nowrap;
}
.vd-status-ponto {
  width: 6px; height: 6px;
  border-radius: 50%;
  background: #4ADE9B;
}
.vd-chips {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
  list-style: none;
  padding: 0;
  margin: 20px 0 0;
}
.vd-chips li {
  font-family: var(--vd-mono), ui-monospace, monospace;
  font-size: 10.5px;
  letter-spacing: 0.1em;
  text-transform: uppercase;
  color: var(--fraco);
  border: 1px solid var(--line);
  padding: 5px 10px;
}
.vd-produto-links {
  display: flex;
  flex-wrap: wrap;
  gap: 10px;
  margin-top: 26px;
}
.vd-btn {
  font-family: var(--vd-mono), ui-monospace, monospace;
  font-size: 11px;
  letter-spacing: 0.1em;
  text-transform: uppercase;
  color: var(--corpo);
  text-decoration: none;
  border: 1px solid var(--line-forte);
  padding: 10px 15px;
  transition: color 160ms ease, border-color 160ms ease, background 160ms ease;
}
.vd-btn:hover { color: var(--texto); border-color: rgba(255,255,255,0.4); }
.vd-btn-primario {
  color: var(--ink);
  background: var(--texto);
  border-color: var(--texto);
}
.vd-btn-primario:hover { color: var(--ink); background: #fff; border-color: #fff; }

/* Registro cadastral */
.vd-registro { margin: 30px 0 0; }
.vd-registro-linha {
  display: grid;
  grid-template-columns: 190px minmax(0,1fr);
  gap: 24px;
  padding: 15px 0;
  border-top: 1px solid var(--line);
}
.vd-registro-linha:last-child { border-bottom: 1px solid var(--line); }
.vd-registro-linha dt {
  font-family: var(--vd-mono), ui-monospace, monospace;
  font-size: 11px;
  letter-spacing: 0.13em;
  text-transform: uppercase;
  color: var(--fraco);
  padding-top: 2px;
}
.vd-registro-linha dd {
  margin: 0;
  font-size: 0.97rem;
  color: var(--texto);
}

/* Contato */
.vd-contato {
  display: grid;
  /* 4 itens em 2×2: a técnica de hairline (gap sobre fundo) deixaria
     célula vazia visível se a última linha não fechasse. */
  grid-template-columns: repeat(2, minmax(0,1fr));
  gap: 1px;
  margin-top: 30px;
  background: var(--line);
  border: 1px solid var(--line);
}
.vd-contato > div { background: var(--ink); padding: 20px; }
.vd-contato-rotulo {
  font-family: var(--vd-mono), ui-monospace, monospace;
  font-size: 10.5px;
  letter-spacing: 0.14em;
  text-transform: uppercase;
  color: var(--fraco);
  margin: 0 0 10px;
}
.vd-contato-valor {
  font-size: 1rem;
  color: var(--texto);
  text-decoration: none;
  border-bottom: 1px solid var(--line-forte);
  padding-bottom: 2px;
  transition: border-color 160ms ease;
}
.vd-contato-valor:hover { border-bottom-color: #A78BFA; }
.vd-contato-endereco address {
  font-style: normal;
  font-size: 0.93rem;
  line-height: 1.6;
  color: var(--corpo);
}

.vd-link {
  color: var(--texto);
  text-decoration: none;
  border-bottom: 1px solid var(--line-forte);
  transition: border-color 160ms ease;
}
.vd-link:hover { border-bottom-color: #A78BFA; }

/* Footer */
.vd-footer {
  border-top: 1px solid var(--line);
  margin-top: 8px;
}
.vd-footer-inner {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 16px;
  padding-top: 30px;
  padding-bottom: 44px;
}
.vd-footer-marca {
  font-family: var(--vd-mono), ui-monospace, monospace;
  font-size: 11px;
  letter-spacing: 0.1em;
  text-transform: uppercase;
  color: var(--fraco);
  margin: 0;
}
.vd-footer-links {
  display: flex;
  flex-wrap: wrap;
  gap: 22px;
  font-family: var(--vd-mono), ui-monospace, monospace;
  font-size: 11px;
  letter-spacing: 0.1em;
  text-transform: uppercase;
}
.vd-footer-links a {
  color: var(--fraco);
  text-decoration: none;
  transition: color 160ms ease;
}
.vd-footer-links a:hover { color: var(--texto); }

/* Foco visível */
.vd-root a:focus-visible {
  outline: 2px solid #A78BFA;
  outline-offset: 3px;
  border-radius: 2px;
}

/* Entrada */
.vd-fade {
  animation: vd-up 700ms cubic-bezier(0.16,1,0.3,1) both;
}
@keyframes vd-up {
  from { opacity: 0; transform: translateY(14px); }
  to { opacity: 1; transform: none; }
}

/* Responsivo */
@media (max-width: 900px) {
  .vd-bloco { grid-template-columns: 1fr; gap: 26px; }
  .vd-bloco-lado { position: static; }
  .vd-grid-3 { grid-template-columns: 1fr; }
  .vd-facts { grid-template-columns: repeat(2, minmax(0,1fr)); }
}
@media (max-width: 700px) {
  /* Em telas estreitas o SVG encolhe e os rótulos ficariam ilegíveis:
     o desenho continua, a informação está no texto da página. */
  .vd-prisma-label { display: none; }
}
@media (max-width: 640px) {
  .vd-shell { padding-left: 20px; padding-right: 20px; }
  .vd-nav { display: none; }
  .vd-facts { grid-template-columns: 1fr; }
  .vd-registro-linha { grid-template-columns: 1fr; gap: 6px; }
  .vd-contato { grid-template-columns: 1fr; }
  .vd-produto { padding: 26px 20px 24px; }
  .vd-produto-topo { flex-direction: column; align-items: flex-start; gap: 14px; }
}

@media (prefers-reduced-motion: reduce) {
  .vd-spectrum, .vd-fade, .vd-feixe, .vd-cristal, .vd-raio, .vd-prisma-produto {
    animation: none !important;
    stroke-dashoffset: 0 !important;
    opacity: 1;
  }
}
`
