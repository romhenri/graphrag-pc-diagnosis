// Reconstrói o grafo do zero a partir de data/*.csv (idempotente).
import { readFileSync } from "node:fs";
import { driver, run } from "../lib/db";

// CSV separado por ";" sem aspas: nenhum campo contém ";".
function csv(name: string): Record<string, string>[] {
  const [head, ...rows] = readFileSync(`data/${name}.csv`, "utf8").trim().split("\n");
  const cols = head.split(";");
  return rows.map((r) => Object.fromEntries(r.split(";").map((v, i) => [cols[i], v.trim()])));
}

async function main() {
  await run("MATCH (n) DETACH DELETE n");
  for (const label of ["Fonte", "Componente", "Sintoma", "Causa", "Teste", "Solucao"])
    await run(`CREATE INDEX ON :${label}(id)`).catch(() => {});

  await run("UNWIND $rows AS r CREATE (:Fonte {id: r.id, titulo: r.titulo, url: r.url})", { rows: csv("fontes") });
  await run("UNWIND $rows AS r CREATE (:Componente {id: r.id, nome: r.nome})", { rows: csv("componentes") });
  await run(
    `UNWIND $rows AS r WITH r WHERE r.parte_de <> ""
     MATCH (a:Componente {id: r.id}), (b:Componente {id: r.parte_de}) CREATE (a)-[:PARTE_DE]->(b)`,
    { rows: csv("componentes") },
  );
  await run("UNWIND $rows AS r CREATE (:Sintoma {id: r.id, nome: r.nome, descricao: r.descricao})", { rows: csv("sintomas") });
  await run(
    `UNWIND $rows AS r MATCH (c:Componente {id: r.componente}), (f:Fonte {id: r.fonte})
     CREATE (x:Causa {id: r.id, nome: r.nome, alerta: r.alerta})-[:AFETA]->(c), (x)-[:BASEADO_EM]->(f)`,
    { rows: csv("causas") },
  );
  await run(
    `UNWIND $rows AS r MATCH (f:Fonte {id: r.fonte})
     CREATE (t:Teste {id: r.id, nome: r.nome, como: r.como})-[:BASEADO_EM]->(f)`,
    { rows: csv("testes") },
  );
  await run(
    `UNWIND $rows AS r MATCH (f:Fonte {id: r.fonte})
     CREATE (s:Solucao {id: r.id, nome: r.nome})-[:BASEADO_EM]->(f)`,
    { rows: csv("solucoes") },
  );
  await run(
    `UNWIND $rows AS r MATCH (s:Sintoma {id: r.sintoma}), (c:Causa {id: r.causa})
     CREATE (s)-[:INDICA {prob: toFloat(r.prob)}]->(c)`,
    { rows: csv("indica") },
  );
  await run(
    `UNWIND $rows AS r MATCH (c:Causa {id: r.causa}), (t:Teste {id: r.teste}) CREATE (c)-[:CONFIRMADA_POR]->(t)`,
    { rows: csv("confirma") },
  );
  await run(
    `UNWIND $rows AS r MATCH (c:Causa {id: r.causa}), (s:Solucao {id: r.solucao})
     CREATE (c)-[:RESOLVIDA_POR {custo: toInteger(r.custo), dificuldade: toInteger(r.dificuldade)}]->(s)`,
    { rows: csv("resolve") },
  );

  const nodes = await run("MATCH (n) RETURN labels(n)[0] AS label, count(*) AS n ORDER BY label");
  const rels = await run("MATCH ()-[r]->() RETURN type(r) AS tipo, count(*) AS n ORDER BY tipo");
  console.table(nodes.map((r) => ({ ...r, n: Number(r.n) })));
  console.table(rels.map((r) => ({ ...r, n: Number(r.n) })));
  // Checagem: toda causa tem teste e solução, toda aresta INDICA foi criada.
  const orfas = await run("MATCH (c:Causa) WHERE NOT (c)-[:RESOLVIDA_POR]->() OR NOT (c)-[:CONFIRMADA_POR]->() RETURN c.id AS id");
  if (orfas.length) throw new Error(`Causas sem teste/solução: ${orfas.map((o) => o.id)}`);
  const esperado = csv("indica").length;
  const criado = Number((await run<{ n: number }>("MATCH ()-[r:INDICA]->() RETURN count(r) AS n"))[0].n);
  if (criado !== esperado) throw new Error(`INDICA: esperado ${esperado}, criado ${criado} (id inválido no CSV?)`);
  await driver.close();
}

main().catch(async (e) => { console.error(e); await driver.close(); process.exit(1); });
