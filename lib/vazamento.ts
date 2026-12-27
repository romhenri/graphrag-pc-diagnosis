// Checagens de separação entre os dados do grafo (e do treino) e os do teste. Usadas pela página /data e por `npm run test:vazamento`.
// Limite: pegam cópia de registro, de fonte ou de texto. Não provam que quem editou o grafo desconhecia os casos.
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import congelado from "../data/evals/congelado.json";

export const ARQUIVOS_GRAFO = ["fontes", "componentes", "sintomas", "causas", "testes", "solucoes", "indica", "confirma", "resolve"];
const texto = (nome: string) => readFileSync(`${process.cwd()}/data/${nome}.csv`, "utf8");

export type Linha = Record<string, string>;
export function lerCsv(nome: string): Linha[] {
  const [cab, ...linhas] = texto(nome).trim().split("\n");
  const cols = cab.split(";");
  return linhas.map((l) => Object.fromEntries(l.split(";").map((v, i) => [cols[i], v.trim()])));
}

// Trechos de lib/graphrag.ts que decidem os sintomas e o ranking: prompt de mapeamento e etapas 1 e 2.
export function codigoIdentificacao() {
  const s = readFileSync(`${process.cwd()}/lib/graphrag.ts`, "utf8");
  const trecho = (de: string, ate: string) => s.slice(s.indexOf(de), s.indexOf(ate));
  return trecho("export const promptMapear", "export const promptSintese") + trecho("// Etapa 1:", "// Etapa 3:");
}
const sha = (t: string) => createHash("sha256").update(t).digest("hex");

const palavras = (t: string) => t.toLowerCase().normalize("NFD").replace(/\p{M}/gu, "").match(/[a-z0-9]+/g) ?? [];
const N = 5; // sequência de palavras que já conta como texto copiado
const sequencias = (t: string) => {
  const p = palavras(t);
  return p.slice(0, Math.max(0, p.length - N + 1)).map((_, i) => p.slice(i, i + N).join(" "));
};

export function checar() {
  const teste = lerCsv("casos_teste"), dev = lerCsv("casos_dev");
  const lidos = new Set(readFileSync(`${process.cwd()}/data/evals/registros_lidos.txt`, "utf8").trim().split("\n"));
  const grafo = ARQUIVOS_GRAFO.map(texto).join("");
  const seqGrafo = new Set(grafo.split(/[;\n]/).flatMap(sequencias));
  const idsDev = new Set(dev.map((c) => c.id_ords));
  const originaisDev = new Set(dev.map((c) => palavras(c.texto_original).join(" ")));
  const achados = (l: Linha[]) => l.map((c) => c.id_ords);
  return [
    { nome: "Nenhum registro do teste tinha sido lido antes do congelamento",
      falhas: achados(teste.filter((c) => lidos.has(c.id_ords))) },
    { nome: "Todo caso de treino saiu dos registros lidos antes do congelamento",
      falhas: achados(dev.filter((c) => !lidos.has(c.id_ords))) },
    { nome: "Nenhum ID de registro do CompCat aparece nos arquivos do grafo",
      falhas: achados([...teste, ...dev].filter((c) => grafo.includes(c.id_ords))) },
    { nome: `Nenhuma sequência de ${N} palavras dos casos de teste (relato ou original) aparece no grafo`,
      falhas: achados(teste.filter((c) => [c.relato, c.texto_original].some((t) => sequencias(t).some((s) => seqGrafo.has(s))))) },
    { nome: "Nenhum registro ou texto original do teste foi usado no treino",
      falhas: achados(teste.filter((c) => idsDev.has(c.id_ords) || originaisDev.has(palavras(c.texto_original).join(" ")))) },
    ...([["O grafo, com os pesos,", grafo, congelado.sha256], ["O código de identificação", codigoIdentificacao(), congelado.identificacao]] as const).map(([o, t, h]) => ({
      nome: `${o} é o mesmo de antes do sorteio do teste (SHA-256)`,
      falhas: sha(t) === h ? [] : [`atual ${sha(t).slice(0, 12)}, congelado ${h.slice(0, 12)}`],
    })),
  ];
}
