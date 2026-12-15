// Visualização do grafo inteiro numa versão reduzida em camadas: Sintoma -[INDICA]-> Causa -[AFETA]-> Componente.
// Testes, soluções e fontes (os outros rótulos) aparecem no painel ao selecionar uma causa. Lido do Memgraph a cada visita.
import type { Metadata } from "next";
import Link from "next/link";
import { connection } from "next/server";
import { Suspense } from "react";
import { run } from "@/lib/db";
import { Card } from "../ui";
import { GrafoInterativo, type Dados } from "./grafo";

export const metadata: Metadata = { title: "Grafo · Diagnóstico de PCs" };

export default function Graph() {
  return (
    <main className="mx-auto w-full max-w-6xl space-y-6 px-4 py-10">
      <div>
        <Link href="/" className="text-sm text-stone-500 hover:text-stone-900">← Diagnóstico</Link>
        <h1 className="mt-2 text-3xl font-semibold tracking-tight">Grafo de conhecimento</h1>
        <p className="mt-1 max-w-3xl text-stone-600">
          Todos os nós e arestas do grafo, em camadas a partir das causas: à esquerda os sintomas que as indicam; à direita,
          à escolha, os componentes que afetam, os testes que as confirmam, as soluções que as resolvem ou as fontes em que se baseiam.
          Clique num nó para destacar os vizinhos e ver os detalhes.
        </p>
      </div>
      <Suspense fallback={<Card><p className="text-sm text-stone-500">Lendo o grafo no Memgraph…</p></Card>}>
        <Conteudo />
      </Suspense>
    </main>
  );
}

async function Conteudo() {
  await connection();
  const consultas = Promise.all([
    run<{ id: string; nome: string; descricao: string }>("MATCH (s:Sintoma) RETURN s.id AS id, s.nome AS nome, s.descricao AS descricao"),
    run<{ id: string; nome: string; alerta: string | null; comp: string; testes: { nome: string; como: string }[]; solucoes: { nome: string; custo: unknown; dificuldade: unknown }[]; fonte: { id: string; titulo: string; url: string } }>(
      `MATCH (c:Causa)-[:AFETA]->(k:Componente), (c)-[:BASEADO_EM]->(f:Fonte)
       OPTIONAL MATCH (c)-[:CONFIRMADA_POR]->(t:Teste)
       WITH c, k, f, collect({nome: t.nome, como: t.como}) AS testes
       OPTIONAL MATCH (c)-[r:RESOLVIDA_POR]->(x:Solucao)
       RETURN c.id AS id, c.nome AS nome, c.alerta AS alerta, k.id AS comp, testes,
              collect({nome: x.nome, custo: r.custo, dificuldade: r.dificuldade}) AS solucoes, {id: f.id, titulo: f.titulo, url: f.url} AS fonte`),
    run<{ id: string; nome: string; pai: string | null }>("MATCH (k:Componente) OPTIONAL MATCH (k)-[:PARTE_DE]->(p:Componente) RETURN k.id AS id, k.nome AS nome, p.id AS pai"),
    run<{ s: string; c: string; p: number }>("MATCH (s:Sintoma)-[i:INDICA]->(c:Causa) RETURN s.id AS s, c.id AS c, i.prob AS p"),
    run<{ id: string; nome: string; como: string; fonte: string; causas: string[] }>(
      "MATCH (t:Teste)-[:BASEADO_EM]->(f:Fonte) OPTIONAL MATCH (c:Causa)-[:CONFIRMADA_POR]->(t) RETURN t.id AS id, t.nome AS nome, t.como AS como, f.id AS fonte, collect(c.id) AS causas"),
    run<{ id: string; nome: string; fonte: string; causas: { c: string; custo: unknown; dificuldade: unknown }[] }>(
      "MATCH (x:Solucao)-[:BASEADO_EM]->(f:Fonte) OPTIONAL MATCH (c:Causa)-[r:RESOLVIDA_POR]->(x) RETURN x.id AS id, x.nome AS nome, f.id AS fonte, collect({c: c.id, custo: r.custo, dificuldade: r.dificuldade}) AS causas"),
    run<{ id: string; titulo: string; url: string }>("MATCH (f:Fonte) RETURN f.id AS id, f.titulo AS titulo, f.url AS url ORDER BY id"),
  ]);
  let r: Awaited<typeof consultas>;
  try {
    r = await consultas;
  } catch (e) {
    console.error(e);
    return <Card><p className="text-sm text-red-800">Não foi possível ler o Memgraph. Confira se o Docker está rodando (docker compose up -d) e se o grafo foi carregado (npm run load).</p></Card>;
  }
  const [sintomas, causas, componentes, indica, testes, solucoes, fontes] = r;

  // Ordem das camadas para reduzir cruzamentos: componentes por nº de causas, causas agrupadas pelo componente,
  // sintomas pelo baricentro (posição média) das causas que indicam.
  const nCausas = (k: string) => causas.filter((c) => c.comp === k).length;
  componentes.sort((a, b) => nCausas(b.id) - nCausas(a.id) || a.id.localeCompare(b.id));
  const posComp = new Map(componentes.map((k, i) => [k.id, i]));
  causas.sort((a, b) => posComp.get(a.comp)! - posComp.get(b.comp)! || a.id.localeCompare(b.id));
  const posCausa = new Map(causas.map((c, i) => [c.id, i]));
  const bari = (s: string) => {
    const ps = indica.filter((e) => e.s === s).map((e) => posCausa.get(e.c)!);
    return ps.length ? ps.reduce((a, b) => a + b, 0) / ps.length : 0;
  };
  sintomas.sort((a, b) => bari(a.id) - bari(b.id));

  const dados: Dados = {
    sintomas,
    causas: causas.map((c) => ({
      ...c, alerta: c.alerta ?? "",
      solucoes: c.solucoes.map((s) => ({ nome: s.nome, custo: Number(s.custo), dificuldade: Number(s.dificuldade) })),
    })),
    componentes,
    indica,
    testes,
    solucoes: solucoes.map((x) => ({ ...x, causas: x.causas.map((k) => ({ c: k.c, custo: Number(k.custo), dificuldade: Number(k.dificuldade) })) })),
    fontes,
  };
  return <GrafoInterativo dados={dados} />;
}
