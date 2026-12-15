// Avaliação: para cada relato, a causa esperada aparece no top-1 / top-3 do ranqueamento do grafo?
// Mede as etapas 1 (mapeamento) e 2 (percurso); a síntese não altera o ranking.
import { readFileSync } from "node:fs";
import { mapearSintomas, buscarCausas } from "../lib/graphrag";
import { driver } from "../lib/db";

async function main() {
  const casos = readFileSync("data/casos_teste.csv", "utf8").trim().split("\n").slice(1).map((l) => l.split(";"));
  let top1 = 0, top3 = 0;
  for (const [relato, esperada] of casos) {
    const sintomas = await mapearSintomas(relato);
    const causas = await buscarCausas(sintomas.map((s) => s.id), 3);
    const ids = causas.map((c) => c.id);
    if (ids[0] === esperada) top1++;
    if (ids.includes(esperada)) top3++;
    console.log(`${ids.includes(esperada) ? "OK  " : "FALHA"} ${esperada} -> [${ids.join(", ")}] sintomas=${sintomas.map((s) => s.id).join(",")} | ${relato.slice(0, 60)}`);
  }
  console.log(`\nAcerto top-1: ${top1}/${casos.length} (${((100 * top1) / casos.length).toFixed(0)}%)`);
  console.log(`Acerto top-3: ${top3}/${casos.length} (${((100 * top3) / casos.length).toFixed(0)}%)`);
  await driver.close();
}
main();
