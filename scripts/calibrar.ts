// Calibra os pesos INDICA com os casos de treino (data/casos_dev.csv) e grava data/indica.csv.
// Peso = (K * peso da curadoria + casos de treino do sintoma com a causa) / (K + casos de treino do sintoma).
// Cada caso pesa pela frequência do seu tipo de defeito no CompCat, porque o treino não segue essa proporção.
// O acerto impresso é "deixa um de fora": cada caso é julgado por pesos calculados sem ele. Nunca lê casos_teste.csv.
// Uso: npm run calibrar   (grafo já carregado; depois rode npm run load)
import { writeFileSync } from "node:fs";
import { mapearSintomas } from "../lib/graphrag";
import { driver } from "../lib/db";
import { lerCsv } from "../lib/vazamento";

const MIN_CASOS = 2; // aresta nova só com pelo menos 2 casos de treino
const FREQ: Record<string, number> = { // registros por tipo no CompCat (scripts/amostra-compcat.py)
  Performance: 433, "Power/battery": 389, Configuration: 337, "Integrated screen": 277, "Internal storage": 210, "Operating system": 209,
  Boot: 201, "Ports/slots/connectors": 138, Overheating: 115, "Integrated keyboard": 112, "System board": 95, "Case/chassis": 80,
  "Internal damage": 67, "Virus/malware": 60,
};
type Caso = { esperada: string; sintomas: string[]; peso: number; relato: string };

function pesos(casos: Caso[], k: number, base: Map<string, number>) {
  const total = new Map<string, number>(), junto = new Map<string, number>(), n = new Map<string, number>();
  const soma = (m: Map<string, number>, c: string, v: number) => m.set(c, (m.get(c) ?? 0) + v);
  for (const c of casos) for (const s of c.sintomas) {
    soma(total, s, c.peso);
    if (c.esperada !== "FORA") { soma(junto, `${s};${c.esperada}`, c.peso); soma(n, `${s};${c.esperada}`, 1); }
  }
  const r = new Map<string, number>();
  for (const e of new Set([...base.keys(), ...junto.keys()])) {
    if (!base.has(e) && (n.get(e) ?? 0) < MIN_CASOS) continue;
    r.set(e, (k * (base.get(e) ?? 0) + (junto.get(e) ?? 0)) / (k + (total.get(e.split(";")[0]) ?? 0)));
  }
  return r;
}

function ranking(sintomas: string[], p: Map<string, number>) {
  const resto = new Map<string, number>();
  for (const [e, v] of p) { const [s, c] = e.split(";"); if (sintomas.includes(s)) resto.set(c, (resto.get(c) ?? 1) * (1 - v)); }
  return [...resto].sort((a, b) => a[1] - b[1] || a[0].localeCompare(b[0])).map(([c]) => c);
}

async function main() {
  const linhas = lerCsv("casos_dev");
  const nTipo = new Map<string, number>();
  for (const l of linhas) nTipo.set(l.tipo_defeito, (nTipo.get(l.tipo_defeito) ?? 0) + 1);
  const totalFreq = Object.values(FREQ).reduce((a, b) => a + b, 0);
  const casos: Caso[] = [];
  for (let i = 0; i < linhas.length; i += 12)
    casos.push(...(await Promise.all(linhas.slice(i, i + 12).map(async (l) => ({
      relato: l.relato, esperada: l.causa_esperada, sintomas: (await mapearSintomas(l.relato)).map((s) => s.id),
      peso: ((FREQ[l.tipo_defeito] / totalFreq) * linhas.length) / nTipo.get(l.tipo_defeito)!,
    })))));
  if (process.env.MAPA) writeFileSync(process.env.MAPA, JSON.stringify(casos));
  const base = new Map(lerCsv("indica_base").map((l) => [`${l.sintoma};${l.causa}`, Number(l.prob)]));
  const pesoTotal = casos.reduce((a, c) => a + c.peso, 0);
  const medir = (f: (c: Caso) => string[]) => [1, 3].map((n) => casos.reduce((a, c) => a + (f(c).slice(0, n).includes(c.esperada) ? c.peso : 0), 0) / pesoTotal);
  const mostra = (nome: string, [a, b]: number[]) => console.log(`${nome}: top-1 ${(100 * a).toFixed(0)}%  top-3 ${(100 * b).toFixed(0)}%`);
  mostra("curadoria (sem calibrar)", medir((c) => ranking(c.sintomas, base)));
  let melhor = { k: 0, v: -1 };
  for (const k of [1, 2, 4, 8, 16]) {
    const r = medir((c) => ranking(c.sintomas, pesos(casos.filter((x) => x !== c), k, base)));
    mostra(`K=${k}, deixa um de fora`, r);
    if (r[1] > melhor.v) melhor = { k, v: r[1] };
  }
  const final = pesos(casos, melhor.k, base);
  writeFileSync("data/indica.csv", "sintoma;causa;prob\n" + [...final].filter(([, v]) => v >= 0.005).sort(([a], [b]) => a.localeCompare(b)).map(([e, v]) => `${e};${v.toFixed(2)}`).join("\n") + "\n");
  console.log(`gravado data/indica.csv com K=${melhor.k}`);
  await driver.close();
}
main();
