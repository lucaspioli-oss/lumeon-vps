/**
 * `POST /api/finance/investments/notes` — importa uma nota de corretagem (PDF).
 *
 * O arquivo atravessa esta rota em memória e vai direto para o fin-core. O
 * Lumeon não grava o PDF em disco em momento algum: nota de corretagem tem CPF,
 * nome e o patrimônio inteiro de quem a emitiu.
 *
 * ⚠️ A nota nunca vai para LLM. O parser do fin-core é determinístico e
 * geométrico, conferido contra o checksum impresso na própria nota — o oposto
 * do caminho de extrato bancário (`statement-parser.ts`), que usa IA.
 *
 * Uma nota por requisição, de propósito: o parser é CPU-bound e o serviço é um
 * processo só. A tela envia em fila.
 */
import { NextRequest, NextResponse } from "next/server";
import { requireAuthWithPlan, serverError } from "@/lib/api-helpers";
import { investmentsEnabledFor } from "@/lib/feature-flags";
import {
  ensureSubject,
  entered,
  finCoreConfigured,
  notesOf,
  uploadNote,
} from "@/lib/fin-core-client";
import { syncPortfolio } from "@/lib/investments";

/** Mesmo teto do fin-core. Nota tem dezenas de KB; o limite é folga, não expectativa. */
const MAX_BYTES = 10 * 1024 * 1024;

const PDF_MAGIC = "%PDF";

/**
 * Traduz o código do fin-core em instrução acionável. A mensagem do serviço é
 * técnica demais para a tela, e cada código pede uma ação diferente de quem
 * enviou o arquivo.
 */
function friendlyMessage(code: string): string {
  switch (code) {
    case "NOTE_PARSE_FAILED":
      return "Não consegui ler esta nota. Por enquanto só o layout SINACOR (RICO/XP) foi validado — se for de outra corretora, me avise que eu mapeio o layout.";
    case "NOTE_SUBJECT_MISMATCH":
      return "O CPF desta nota é diferente do CPF das notas já importadas. Cada titular precisa da própria carteira.";
    case "FIN_CORE_TIMEOUT":
      return "O serviço de finanças demorou demais para responder. Tente esta nota de novo.";
    case "FIN_CORE_UNREACHABLE":
    case "FIN_CORE_NOT_CONFIGURED":
      return "O serviço de finanças está fora do ar.";
    default:
      return "Não foi possível importar esta nota.";
  }
}

export async function POST(request: NextRequest) {
  // Escrita exige plano ativo — convenção da casa (leitura não exige).
  const authed = await requireAuthWithPlan();
  if (!authed.ok) return authed.response;

  if (!investmentsEnabledFor(authed.session.user.email) || !finCoreConfigured()) {
    return NextResponse.json(
      { error: "Carteira de investimentos indisponível.", code: "INVESTMENTS_DISABLED" },
      { status: 503 },
    );
  }

  try {
    const formData = await request.formData();
    const file = formData.get("file");

    if (!file || typeof file === "string") {
      return NextResponse.json({ error: "Envie o PDF da nota no campo 'file'." }, { status: 400 });
    }
    if (file.size === 0) {
      return NextResponse.json({ error: "Arquivo vazio." }, { status: 400 });
    }
    if (file.size > MAX_BYTES) {
      return NextResponse.json({ error: "Arquivo maior que 10 MB." }, { status: 400 });
    }

    const bytes = new Uint8Array(await file.arrayBuffer());

    // Recusar antes de gastar rede: barato, e mantém fora do parser qualquer
    // coisa que não seja PDF.
    if (Buffer.from(bytes.subarray(0, 4)).toString("latin1") !== PDF_MAGIC) {
      return NextResponse.json(
        { error: "O arquivo enviado não é um PDF.", code: "NOTE_PARSE_FAILED" },
        { status: 422 },
      );
    }

    const userId = authed.session.user.id;
    const subject = await ensureSubject(userId);
    if (!subject.ok) {
      return NextResponse.json(
        { error: friendlyMessage(subject.error.code), code: subject.error.code },
        { status: 503 },
      );
    }

    const filename = typeof file.name === "string" && file.name ? file.name : "nota.pdf";
    const result = await uploadNote(subject.data.id, bytes, filename);

    if (!result.ok) {
      const { code, status } = result.error;
      // 409 (CPF diferente) e 422 (layout desconhecido) são respostas legítimas
      // sobre o arquivo, não falha do serviço — propagar o status original é o
      // que permite a tela dizer o que aconteceu com AQUELA nota.
      const outStatus = status === 409 || status === 422 ? status : 503;
      return NextResponse.json({ error: friendlyMessage(code), code }, { status: outStatus });
    }

    // Só o caminho que muda posição justifica ressincronizar. `duplicate` é
    // no-op por definição, e `needs_review` não grava operação nenhuma.
    //
    // ⚠️ Um arquivo traz VÁRIAS notas: basta uma delas ter entrado. Testar
    // apenas o status do topo ressincronizaria de menos — o arquivo cuja
    // primeira nota é duplicata e as outras seis são novas deixaria a carteira
    // desatualizada na tela até o próximo sync.
    if (notesOf(result.data).some((n) => entered(n.status))) {
      await syncPortfolio(userId);
    }

    return NextResponse.json({ result: result.data });
  } catch (error) {
    return serverError("import brokerage note", error);
  }
}
