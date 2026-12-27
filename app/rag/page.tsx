// Explica o GraphRAG e mostra todos os valores que ele usa. Prompts, parâmetros e Cypher vêm do próprio código (lib/graphrag.ts);
// contagens, catálogo, pesos INDICA e o exemplo vêm do Memgraph a cada visita. Abrir a página não chama nenhum LLM.
import type { Metadata } from "next";
import Link from "next/link";
import { connection } from "next/server";
import { Suspense } from "react";
import { CYPHER, MODELO, PARAMETROS, buscarCausas, modeloChat, promptChat, promptMapear, promptSintese } from "@/lib/graphrag";
import { run } from "@/lib/db";
import { CYPHER_PERGUNTAS, CYPHER_NAO, MAX_PERGUNTAS, PESO_NAO, VAGO } from "@/lib/perguntas";
import { calor } from "../pc";
import { CUSTO, Card, Chip, Codigo, DIFIC, pct } from "../ui";

export const metadata: Metadata = { title: "GraphRAG · Diagnóstico de PCs" };

const EXEMPLO = ["S02", "S03"]; // "liga mas sem imagem" + "bipes ao ligar"
const num = (x: unknown) => (typeof x === "number" ? x : (x as { toNumber(): number }).toNumber());

function Secao({ n, titulo, children }: { n: number; titulo: string; children: React.ReactNode }) {
  return (
    <section className="space-y-4" id={`s${n}`}>
      <h2 className="text-xl font-semibold tracking-tight"><span className="mr-2 font-mono text-stone-400">{n}.</span>{titulo}</h2>
      {children}
    </section>
  );
}

function Tabela({ cab, linhas }: { cab: string[]; linhas: React.ReactNode[][] }) {
  return (
    <div className="overflow-x-auto">
      <table className="w-full text-left text-sm">
        <thead>
          <tr className="border-b border-stone-200 text-xs uppercase tracking-wide text-stone-500">
            {cab.map((c) => <th key={c} className="py-2 pr-4 font-semibold">{c}</th>)}
          </tr>
        </thead>
        <tbody>
          {linhas.map((l, i) => (
            <tr key={i} className="border-b border-stone-100 align-top last:border-0">
              {l.map((v, j) => <td key={j} className="py-2 pr-4">{v}</td>)}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

const Prob = ({ p }: { p: number }) => (
  <span className="rounded px-1.5 py-0.5 font-mono text-xs" style={{ background: calor(p), color: p > 0.6 ? "white" : "#1c1b19" }}>{p.toFixed(2)}</span>
);

export default function Rag() {
  return (
    <main className="mx-auto w-full max-w-5xl space-y-10 px-4 py-10">
      <div>
        <Link href="/" className="text-sm text-stone-500 hover:text-stone-900">← Diagnóstico</Link>
        <h1 className="mt-2 text-3xl font-semibold tracking-tight">GraphRAG: como funciona e com quais valores</h1>
        <p className="mt-2 max-w-3xl text-stone-600">
          GraphRAG é recuperação aumentada por grafo: em vez de buscar trechos de texto parecidos com a pergunta, o sistema
          recupera um <b>subgrafo</b> do grafo de conhecimento e entrega só ele ao LLM. Aqui o LLM tem dois papéis estreitos:
          traduzir o relato em nós do grafo e redigir a resposta a partir do subgrafo. Quem decide as causas e a ordem é o grafo.
          Tudo nesta página é lido do código e do Memgraph agora.
        </p>
      </div>

      <Secao n={1} titulo="Visão geral">
        <Card>
          <ol className="grid gap-4 md:grid-cols-3">
            {[
              ["LLM", "Mapear relato → sintomas", "Recebe o relato e o catálogo fechado de sintomas lido do grafo; devolve só IDs em JSON. IDs fora do catálogo são descartados."],
              ["Memgraph", "Percorrer o grafo", "Cypher parte dos sintomas, segue INDICA e combina os pesos com noisy-OR. Traz componente, testes, soluções e fonte de cada causa."],
              ["LLM", "Sintetizar", `Recebe só o subgrafo (top ${PARAMETROS.topCausas} causas) e escreve resumo, explicações e plano de testes em JSON, sem acrescentar nada.`],
            ].map(([tipo, titulo, texto], i) => (
              <li key={titulo} className="rounded-lg bg-stone-50 p-4">
                <p className="font-mono text-xs text-stone-500">Etapa {i + 1} · {tipo}</p>
                <p className="mt-1 font-semibold">{titulo}</p>
                <p className="mt-2 text-sm text-stone-600">{texto}</p>
              </li>
            ))}
          </ol>
          <p className="mt-4 text-sm text-stone-600">
            <b>Relato vago:</b> se nenhuma causa chega a {VAGO.toFixed(2)} depois da etapa 2, a interface faz até {MAX_PERGUNTAS} perguntas de sim ou não
            antes da síntese. O grafo escolhe sintomas ainda não citados que levariam ao top 3 causas que ficaram fora dele e, se sobrar vaga, os que mais separam as suspeitas; o LLM não participa. Um &ldquo;sim&rdquo; soma
            o sintoma ao percurso; um &ldquo;não&rdquo; multiplica o score das causas ligadas a ele por 1 − {PESO_NAO} × prob; &ldquo;não sei&rdquo; não muda nada. O ganho de acerto ainda não foi medido.
          </p>
          <Codigo texto={`${CYPHER_PERGUNTAS}\n\n${CYPHER_NAO}`} />
          <p className="mt-4 text-sm text-stone-600">
            Fora do pipeline, a interface calcula a <b>suspeita por componente</b> (seção 7) e o <b>chat</b> (seção 8) repete a
            etapa 2 para conversar sobre o mesmo subgrafo. Não há base vetorial nem embeddings: o vocabulário de sintomas é fechado e
            pequeno, e escolher num catálogo é mais auditável que similaridade.
          </p>
        </Card>
      </Secao>

      <Secao n={2} titulo="Parâmetros">
        <Card>
          <Tabela cab={["Parâmetro", "Valor", "Onde e por quê"]} linhas={[
            ["Modelo do pipeline", <code key="m" className="font-mono text-xs">{process.env.OPENROUTER_MODEL ?? MODELO}</code>, "OPENROUTER_MODEL; etapas 1 e 3, via OpenRouter (HTTP direto, sem LangChain)"],
            ["Modelo do chat", <code key="c" className="font-mono text-xs">{modeloChat()}</code>, "OPENROUTER_CHAT_MODEL; vazio = mesmo do pipeline"],
            ["Temperatura", PARAMETROS.temperatura, "Todas as chamadas: mesmo relato, mesma resposta"],
            ["Formato da resposta", <code key="f" className="font-mono text-xs">json_object</code>, "Etapas 1 e 3 (response_format); o chat responde em texto livre"],
            ["Limite do percurso", PARAMETROS.limitePercurso, "$limite do Cypher na etapa 2: traz todas as causas alcançáveis, usadas na suspeita por componente"],
            ["Causas na síntese", PARAMETROS.topCausas, "Top N por score enviadas à etapa 3 e mostradas nos cards"],
            ["Testes no plano", PARAMETROS.maxPassos, "Máximo de passos pedidos no prompt de síntese"],
            ["Tamanho do relato", `${PARAMETROS.maxRelato} caracteres`, "Validado em /api/diagnose"],
            ["Causas no chat", PARAMETROS.chat.topCausas, "Subgrafo re-consultado em /api/chat"],
            ["Histórico do chat", `${PARAMETROS.chat.maxMensagens} mensagens de até ${PARAMETROS.chat.maxCaracteres} caracteres`, "Validado em /api/chat"],
          ]} />
        </Card>
      </Secao>

      <Suspense fallback={<Card><p className="text-sm text-stone-500">Lendo o grafo no Memgraph…</p></Card>}>
        <DoGrafo />
      </Suspense>
    </main>
  );
}

// Tudo que depende do Memgraph: renderizado por requisição (connection), dentro do Suspense.
async function DoGrafo() {
  await connection();
  const consultas = Promise.all([
      run<{ rotulo: string; n: unknown }>("MATCH (n) RETURN labels(n)[0] AS rotulo, count(*) AS n ORDER BY n DESC"),
      run<{ tipo: string; n: unknown }>("MATCH ()-[r]->() RETURN type(r) AS tipo, count(*) AS n ORDER BY n DESC"),
      run<{ id: string; nome: string; descricao: string }>("MATCH (s:Sintoma) RETURN s.id AS id, s.nome AS nome, s.descricao AS descricao ORDER BY id"),
      run<{ sid: string; sintoma: string; cid: string; causa: string; prob: number }>(
        "MATCH (s:Sintoma)-[i:INDICA]->(c:Causa) RETURN s.id AS sid, s.nome AS sintoma, c.id AS cid, c.nome AS causa, i.prob AS prob ORDER BY sid, prob DESC"),
      buscarCausas(EXEMPLO, PARAMETROS.topCausas),
    ]);
  let dados: Awaited<typeof consultas>;
  try {
    dados = await consultas;
  } catch (e) {
    console.error(e);
    return <Card><p className="text-sm text-red-800">Não foi possível ler o Memgraph. Confira se o Docker está rodando (docker compose up -d) e se o grafo foi carregado (npm run load).</p></Card>;
  }
  const [rotulos, relacoes, catalogo, indica, exemplo] = dados;
    const listaCatalogo = catalogo.map((s) => `${s.id}: ${s.nome} (${s.descricao})`).join("\n");
    const nomes = Object.fromEntries(catalogo.map((s) => [s.id, s.nome]));
    const porSintoma = Object.entries(Object.groupBy(indica, (r) => r.sid));
    const probs = indica.map((r) => r.prob);

    // Suspeita por componente no exemplo: noisy-OR dos scores das causas de cada componente.
    const comp: Record<string, { nome: string; scores: number[] }> = {};
    for (const c of exemplo) (comp[c.componenteId] ??= { nome: c.componente, scores: [] }).scores.push(c.score);

    return (
      <>
        <Secao n={3} titulo="O grafo de conhecimento">
          <div className="grid gap-6 lg:grid-cols-2">
            <Card titulo="Esquema">
              <Codigo texto={[
                "(:Sintoma)-[:INDICA {prob}]->(:Causa)",
                "(:Causa)-[:AFETA]->(:Componente)-[:PARTE_DE]->(:Componente)",
                "(:Causa)-[:CONFIRMADA_POR]->(:Teste)",
                "(:Causa)-[:RESOLVIDA_POR {custo, dificuldade}]->(:Solucao)",
                "(:Causa|Teste|Solucao)-[:BASEADO_EM]->(:Fonte {titulo, url})",
              ].join("\n")} />
              <p className="mt-3 text-sm text-stone-600">
                O peso fica na aresta INDICA porque o mesmo sintoma aponta para várias causas com forças diferentes. São fatores de
                certeza de curadoria (entre 0 e 1), não frequências medidas.
              </p>
            </Card>
            <Card titulo="Volume (ao vivo)">
              <div className="grid grid-cols-2 gap-6">
                <Tabela cab={["Rótulo", "Nós"]} linhas={rotulos.map((r) => [r.rotulo, num(r.n)])} />
                <Tabela cab={["Relação", "Arestas"]} linhas={relacoes.map((r) => [r.tipo, num(r.n)])} />
              </div>
            </Card>
          </div>
          <Card titulo="Escalas de RESOLVIDA_POR">
            <div className="flex flex-wrap gap-6 text-sm">
              <div className="flex flex-wrap items-center gap-2"><span className="text-stone-500">custo</span>
                {CUSTO.map((c, i) => <Chip key={c.t} className={c.c}>{i} · {c.t}</Chip>)}</div>
              <div className="flex flex-wrap items-center gap-2"><span className="text-stone-500">dificuldade</span>
                {DIFIC.slice(1).map((d, i) => <Chip key={d} className="bg-stone-100 text-stone-700">{i + 1} · {d}</Chip>)}</div>
            </div>
            <p className="mt-3 text-sm text-stone-600">As soluções de cada causa são ordenadas por custo e depois por dificuldade, como um técnico faria.</p>
          </Card>
        </Secao>

        <Secao n={4} titulo="Etapa 1 · Mapear o relato para sintomas (LLM)">
          <Card titulo={`Catálogo fechado: ${catalogo.length} sintomas`}>
            <p className="mb-3 text-sm text-stone-600">
              Lido do grafo a cada consulta e colado no prompt. O LLM devolve <code className="font-mono">{`{"sintomas": [...]}`}</code>;
              o código mantém só os IDs que existem no catálogo, então o LLM não consegue inventar sintomas.
            </p>
            <Tabela cab={["ID", "Sintoma", "Descrição"]} linhas={catalogo.map((s) => [<span key="i" className="font-mono text-xs">{s.id}</span>, s.nome, <span key="d" className="text-stone-600">{s.descricao}</span>])} />
          </Card>
          <Card titulo="Prompt de sistema exato (o relato vai como mensagem do usuário)">
            <div className="max-h-96 overflow-y-auto"><Codigo texto={promptMapear(listaCatalogo)} quebrar /></div>
          </Card>
        </Secao>

        <Secao n={5} titulo="Etapa 2 · Percorrer o grafo (Cypher + noisy-OR)">
          <Card titulo="Fórmula do score">
            <p className="text-sm text-stone-600">
              Cada sintoma reconhecido que aponta para uma causa é tratado como uma evidência independente que, sozinha, a
              explicaria com probabilidade p. A causa só não é a origem se nenhuma das evidências a explica. É o <b>noisy-OR</b> [Pearl 1988]:
            </p>
            <p className="my-4 text-center font-mono text-lg">score(c) = 1 − ∏ (1 − pᵢ)</p>
            <p className="text-sm text-stone-600">
              Com um sintoma, score = p. Cada evidência extra só aumenta o score, sem passar de 1, e causas apontadas por vários
              sintomas sobem no ranking. O Cypher calcula isso com <code className="font-mono">reduce</code>.
            </p>
          </Card>
          <Card titulo={`Exemplo ao vivo: $ids = ${JSON.stringify(EXEMPLO)} (${EXEMPLO.map((id) => nomes[id]).join(" + ")})`}>
            <Tabela cab={["Causa", "Evidências (prob)", "Conta", "Score"]} linhas={exemplo.map((c) => [
              <span key="c"><span className="font-mono text-xs text-stone-500">{c.id}</span> {c.nome}</span>,
              <span key="e" className="flex flex-wrap gap-1">{c.evidencias.map((e) => <span key={e.sintoma}>{e.sintoma} <Prob p={e.prob} /></span>)}</span>,
              <code key="f" className="font-mono text-xs">1 − {c.evidencias.map((e) => `(1 − ${e.prob})`).join("·")} = {c.score.toFixed(3)}</code>,
              <span key="s" className="rounded px-2 py-0.5 font-mono text-xs font-bold" style={{ background: calor(c.score), color: c.score > 0.6 ? "white" : "#1c1b19" }}>{pct(c.score)}</span>,
            ])} />
          </Card>
          <Card titulo="Consulta Cypher exata">
            <Codigo texto={CYPHER.split("\n").map((l) => l.trim()).join("\n")} />
          </Card>
          <Card titulo={`Todos os pesos INDICA (${indica.length} arestas · min ${Math.min(...probs)} · média ${(probs.reduce((a, b) => a + b, 0) / probs.length).toFixed(2)} · max ${Math.max(...probs)})`}>
            <Tabela cab={["Sintoma", "Causas indicadas (prob)"]} linhas={porSintoma.map(([sid, rs]) => [
              <span key="s"><span className="font-mono text-xs text-stone-500">{sid}</span> {rs![0].sintoma}</span>,
              <span key="c" className="flex flex-wrap gap-x-3 gap-y-1">{rs!.map((r) => <span key={r.cid}><span className="font-mono text-xs text-stone-500">{r.cid}</span> {r.causa} <Prob p={r.prob} /></span>)}</span>,
            ])} />
          </Card>
        </Secao>

        <Secao n={6} titulo="Etapa 3 · Sintetizar a partir do subgrafo (LLM)">
          <Card titulo="O que entra e o que sai">
            <ul className="list-disc space-y-1 pl-5 text-sm text-stone-700">
              <li>Entra: os nomes dos sintomas reconhecidos e as top {PARAMETROS.topCausas} causas com score, evidências, testes, soluções e fonte, em JSON.</li>
              <li>Sai: <code className="font-mono">{"{resumo, explicacoes{idCausa}, passos[{acao, causas, motivo}], recomendacao}"}</code>.</li>
              <li>O LLM só escreve texto. IDs, scores, testes e soluções exibidos continuam vindo do grafo.</li>
              <li>IDs de causa nos passos que não estão no subgrafo são descartados pelo código antes de chegar à interface.</li>
            </ul>
          </Card>
          <Card titulo="Prompt de sistema exato">
            <Codigo texto={promptSintese("<subgrafo da consulta em JSON>")} quebrar />
          </Card>
        </Secao>

        <Secao n={7} titulo="Suspeita por componente (Visualização)">
          <Card>
            <p className="text-sm text-stone-600">
              Um componente é a origem se pelo menos uma das suas causas for. Aplicando noisy-OR de novo, agora sobre os scores de
              todas as causas alcançadas (até {PARAMETROS.limitePercurso}): <span className="font-mono">suspeita(comp) = 1 − ∏ (1 − score(c))</span>.
              É essa probabilidade que pinta as peças da ilustração. No exemplo:
            </p>
            <div className="mt-4">
              <Tabela cab={["Componente", "Conta", "Suspeita"]} linhas={Object.values(comp).map((c) => {
                const s = 1 - c.scores.reduce((a, x) => a * (1 - x), 1);
                return [c.nome, <code key="f" className="font-mono text-xs">1 − {c.scores.map((x) => `(1 − ${x.toFixed(2)})`).join("·")}</code>, <Prob key="p" p={s} />];
              })} />
            </div>
          </Card>
        </Secao>

        <Secao n={8} titulo="Chat ancorado no subgrafo">
          <Card>
            <p className="mb-3 text-sm text-stone-600">
              /api/chat recebe só os IDs dos sintomas reconhecidos e roda o mesmo Cypher com $limite = {PARAMETROS.chat.topCausas}:
              o contexto sempre vem do grafo, nunca de texto do navegador. O subgrafo é a fonte principal; conhecimento geral do
              modelo é permitido, mas tem de ser sinalizado como fora do grafo.
            </p>
            <Codigo texto={promptChat("<relato original>", "<subgrafo: causas com score, evidências, testes, soluções com custo e dificuldade, alerta e fonte>")} quebrar />
          </Card>
        </Secao>

        <Secao n={9} titulo="Salvaguardas">
          <Card>
            <Tabela cab={["Risco", "Como o sistema trata"]} linhas={[
              ["LLM inventar um sintoma", "Catálogo fechado no prompt + filtro dos IDs devolvidos contra o grafo"],
              ["LLM inventar uma causa ou teste", "Prompt proíbe; IDs de causa fora do subgrafo são removidos dos passos; cards e scores vêm do Cypher"],
              ["Resposta variar entre execuções", `Temperatura ${PARAMETROS.temperatura} e saída em JSON nas etapas 1 e 3`],
              ["Contexto forjado no chat", "O navegador envia só IDs no formato S00; o servidor re-consulta o grafo"],
              ["Situação perigosa", "A propriedade alerta da causa vira um aviso no topo do diagnóstico e o chat é instruído a repeti-la"],
              ["Procedência", "Toda causa, teste e solução tem aresta BASEADO_EM para uma Fonte com URL"],
            ]} />
          </Card>
        </Secao>
      </>
    );
}
