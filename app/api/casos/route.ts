import { appendFileSync, existsSync } from "node:fs";
import { PARAMETROS } from "@/lib/graphrag";
import { respostasValidas } from "@/lib/perguntas";
import { lerCsv } from "@/lib/vazamento";

// Casos reais com causa confirmada, para `npm run eval:perguntas`. Grava num arquivo do projeto, então só funciona em `npm run dev`.
const ARQ = `${process.cwd()}/data/casos_reais.csv`;
const local = () => process.env.NODE_ENV === "development";
const causas = () => lerCsv("causas").map(({ id, nome }) => ({ id, nome }));

export async function GET() {
  return Response.json({ causas: local() ? causas() : [] });
}

export async function POST(request: Request) {
  if (!local()) return Response.json({ erro: "O registro só funciona em npm run dev." }, { status: 403 });
  const { pergunta, respostas, causa } = await request.json();
  if (typeof pergunta !== "string" || !pergunta.trim() || pergunta.length > PARAMETROS.maxRelato || !respostasValidas(respostas) ||
      (causa !== "FORA" && !causas().some((c) => c.id === causa)))
    return Response.json({ erro: "Caso inválido." }, { status: 400 });
  // ";" e quebras de linha separam campos e registros do CSV
  const relato = pergunta.replace(/;/g, ",").replace(/\s+/g, " ").trim();
  if (!existsSync(ARQ)) appendFileSync(ARQ, "relato;causa_esperada;respostas;quando\n");
  appendFileSync(ARQ, [relato, causa, Object.entries(respostas).map(([id, v]) => `${id}=${v}`).join(","), new Date().toISOString()].join(";") + "\n");
  return Response.json({ ok: true });
}
