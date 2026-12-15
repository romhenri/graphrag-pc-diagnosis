// Eval de escolha de modelo para o agente: roda o pipeline (mapeamento + síntese) com cada modelo
// nos mesmos casos de teste e compara acerto, aderência ao grafo, latência e custo.
// Grava data/evals/modelos.json, lido pela página /evals.
// Uso: npm run eval:modelos [-- provedor/modelo ...]
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { MODELO, MODELO_ANTERIOR, mapearSintomas, buscarCausas, sintetizar, type Http } from "../lib/graphrag";
import { driver } from "../lib/db";

const MODELOS = process.argv.slice(2).length ? process.argv.slice(2) : [
  "anthropic/claude-haiku-5.5",
  "openai/gpt-6-luna",
  "google/gemini-3.8-flash",
  "nvidia/nemotron-3.5-super-vl",
  "deepseek/deepseek-v4.1-flash-1214",
];
const PARALELO = 4; // ponytail: lotes fixos de 4 chamadas; com 18 em paralelo o OpenRouter devolvia erro para o Gemini

const casos = readFileSync("data/casos_teste.csv", "utf8").trim().split("\n").slice(1).map((l) => l.split(";"));
const custo = (h?: Http) => Number((h?.resposta as { usage?: { cost?: number } })?.usage?.cost ?? 0);

async function caso(relato: string, esperada: string) {
  let hMap: Http | undefined, hSin: Http | undefined;
  const r = { top1: false, top3: false, erro: "", etapaErro: "", itens: 0, inventados: 0, ms: 0, custo: 0 };
  let etapa = "mapeamento";
  try {
    const sintomas = await mapearSintomas(relato, (d) => (hMap = d.http));
    const causas = await buscarCausas(sintomas.map((s) => s.id), 3);
    const ids = causas.map((c) => c.id);
    r.top1 = ids[0] === esperada;
    r.top3 = ids.includes(esperada);
    etapa = "síntese";
    const s = await sintetizar(relato, sintomas, causas, (d) => (hSin = d.http));
    // Aderência: todo passo tem que ser um teste que existe no subgrafo; toda explicação, uma causa do ranking.
    const testes = new Set(causas.flatMap((c) => c.testes.map((t) => t.nome.toLowerCase())));
    r.itens = s.passos.length + Object.keys(s.explicacoes).length;
    r.inventados = s.passos.filter((p) => !testes.has(p.acao.toLowerCase())).length
      + Object.keys(s.explicacoes).filter((id) => !ids.includes(id)).length;
  } catch (e) {
    r.etapaErro = etapa;
    r.erro = String(e).slice(0, 300);
  }
  r.ms = (hMap?.ms ?? 0) + (hSin?.ms ?? 0);
  r.custo = custo(hMap) + custo(hSin);
  return r;
}

async function main() {
  const resultados = [];
  for (const modelo of MODELOS) {
    process.env.OPENROUTER_MODEL = modelo; // um modelo por vez: a variável é global
    const rs: Awaited<ReturnType<typeof caso>>[] = [];
    for (let i = 0; i < casos.length; i += PARALELO)
      rs.push(...(await Promise.all(casos.slice(i, i + PARALELO).map(([relato, esperada]) => caso(relato, esperada)))));
    const soma = (f: (r: (typeof rs)[number]) => number) => rs.reduce((a, r) => a + f(r), 0);
    const ms = rs.filter((r) => r.ms).map((r) => r.ms).sort((a, b) => a - b);
    resultados.push({
      modelo,
      atual: modelo === MODELO,
      anterior: modelo === MODELO_ANTERIOR,
      top1: soma((r) => +r.top1),
      top3: soma((r) => +r.top3),
      errosMapeamento: soma((r) => +(r.etapaErro === "mapeamento")),
      errosSintese: soma((r) => +(r.etapaErro === "síntese")),
      erros: [...new Set(rs.filter((r) => r.erro).map((r) => `${r.etapaErro}: ${r.erro}`))],
      itens: soma((r) => r.itens),
      inventados: soma((r) => r.inventados),
      latenciaP50Ms: ms[ms.length >> 1] ?? 0,
      custo: soma((r) => r.custo),
    });
    console.log(`feito: ${modelo}`);
  }
  console.table(resultados.map(({ erros: _, ...r }) => r));
  mkdirSync("data/evals", { recursive: true });
  writeFileSync("data/evals/modelos.json", JSON.stringify({ quando: new Date().toISOString(), casos: casos.length, modelos: resultados }, null, 1));
  await driver.close();
}
main();
