// Mede o efeito das perguntas em casos reais: o mesmo relato ranqueado sem e com as respostas do usuário.
// Lê data/casos_reais.csv (registrado na tela, com a causa confirmada no conserto). Nunca use esses casos para calibrar pesos.
// Uso: npm run eval:perguntas
import { existsSync, writeFileSync } from "node:fs";
import { MODELO, mapearSintomas, ranquear } from "../lib/graphrag";
import { MAX_PERGUNTAS, PESO_NAO, VAGO, lerRespostas } from "../lib/perguntas";
import { lerCsv } from "../lib/vazamento";
import { driver } from "../lib/db";

const MINIMO = 30;
// Intervalo de Wilson de 95%: com poucos casos, mostra o quanto o acerto pode variar.
const faixa = (k: number, n: number) => {
  const z = 1.96, p = k / n, d = 1 + (z * z) / n, m = p + (z * z) / (2 * n), e = z * Math.sqrt((p * (1 - p)) / n + (z * z) / (4 * n * n));
  return `${Math.round((100 * (m - e)) / d)} a ${Math.round((100 * (m + e)) / d)}%`;
};

async function main() {
  const casos = existsSync("data/casos_reais.csv") ? lerCsv("casos_reais") : [];
  if (!casos.length) return console.log("Nenhum caso em data/casos_reais.csv. Registre pela tela: diagnóstico > Já descobriu a causa?");
  const avaliar = async (c: (typeof casos)[number]) => {
    const ids = (await mapearSintomas(c.relato)).map((s) => s.id), respostas = lerRespostas(c.respostas);
    const [sem, com] = await Promise.all([ranquear(ids, {}, 3), ranquear(ids, respostas, 3)]);
    return { relato: c.relato, esperada: c.causa_esperada, sintomas: ids, respostas, sem: sem.map((x) => x.id), com: com.map((x) => x.id) };
  };
  const r: Awaited<ReturnType<typeof avaliar>>[] = [];
  for (let i = 0; i < casos.length; i += 6) r.push(...(await Promise.all(casos.slice(i, i + 6).map(avaliar))));
  for (const c of r) console.log(`${c.esperada} sem=[${c.sem.join(", ")}] com=[${c.com.join(", ")}] | ${c.relato.slice(0, 60)}`);
  const n = r.length, resumo: Record<string, number> = { responderam: r.filter((c) => Object.keys(c.respostas).length).length };
  console.log(`\n${n} caso(s), ${resumo.responderam} com perguntas respondidas`);
  for (const v of ["sem", "com"] as const) for (const k of [1, 3]) {
    const t = (resumo[`${v}_top${k}`] = r.filter((c) => c[v].slice(0, k).includes(c.esperada)).length);
    console.log(`${v} perguntas, top-${k}: ${t}/${n} (${Math.round((100 * t) / n)}%, faixa de 95%: ${faixa(t, n)})`);
  }
  if (n < MINIMO) console.log(`Atenção: menos de ${MINIMO} casos. Não use como resultado.`);
  writeFileSync("data/evals/perguntas.json", JSON.stringify({ quando: new Date().toISOString(), modelo: MODELO, parametros: { VAGO, PESO_NAO, MAX_PERGUNTAS }, n, ...resumo, casos: r }, null, 1) + "\n");
}
main().finally(() => driver.close());
