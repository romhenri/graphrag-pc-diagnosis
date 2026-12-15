// GraphRAG em 3 etapas: (1) LLM mapeia texto -> sintomas do grafo,
// (2) Cypher percorre o grafo e ranqueia causas, (3) LLM sintetiza só a partir do subgrafo.
import neo4j from "neo4j-driver";
import { run } from "./db";

type Sintoma = { id: string; nome: string; descricao: string };
export type Causa = {
  id: string; nome: string; componente: string; alerta: string; score: number;
  evidencias: { sintoma: string; prob: number }[];
  testes: { nome: string; como: string }[];
  solucoes: { nome: string; custo: number; dificuldade: number }[];
  fonte: { titulo: string; url: string };
};

async function llm(messages: { role: string; content: string }[], json = false): Promise<string> {
  const res = await fetch("https://openrouter.ai/api/v1/chat/completions", {
    method: "POST",
    headers: { Authorization: `Bearer ${process.env.OPENROUTER_API_KEY}`, "Content-Type": "application/json" },
    body: JSON.stringify({
      model: process.env.OPENROUTER_MODEL ?? "anthropic/claude-haiku-5.5",
      messages,
      temperature: 0,
      ...(json && { response_format: { type: "json_object" } }),
    }),
  });
  if (!res.ok) throw new Error(`OpenRouter ${res.status}: ${await res.text()}`);
  return (await res.json()).choices[0].message.content;
}

// Etapa 1: o LLM só escolhe IDs de um catálogo fechado vindo do grafo.
export async function mapearSintomas(pergunta: string): Promise<Sintoma[]> {
  const catalogo = await run<Sintoma>("MATCH (s:Sintoma) RETURN s.id AS id, s.nome AS nome, s.descricao AS descricao ORDER BY id");
  const lista = catalogo.map((s) => `${s.id}: ${s.nome} (${s.descricao})`).join("\n");
  const out = await llm([
    {
      role: "system",
      content: `Você mapeia o relato de um usuário sobre defeito em PC/notebook para sintomas de um catálogo.
Responda só JSON: {"sintomas": ["S01", ...]}. Use apenas IDs do catálogo que o relato descreve de fato. Nenhum = lista vazia.
Catálogo:\n${lista}`,
    },
    { role: "user", content: pergunta },
  ], true);
  const ids: string[] = JSON.parse(out.replace(/```(json)?/g, "")).sintomas ?? [];
  return catalogo.filter((s) => ids.includes(s.id)); // descarta qualquer ID inventado
}

// Etapa 2: percurso no grafo. Score = noisy-OR das probabilidades: 1 - Π(1 - p).
export async function buscarCausas(ids: string[], limite = 5): Promise<Causa[]> {
  const rows = await run<Causa>(
    `MATCH (s:Sintoma)-[i:INDICA]->(c:Causa) WHERE s.id IN $ids
     WITH c, collect({sintoma: s.nome, prob: i.prob}) AS evidencias, collect(i.prob) AS ps
     WITH c, evidencias, 1 - reduce(a = 1.0, p IN ps | a * (1 - p)) AS score
     ORDER BY score DESC LIMIT $limite
     MATCH (c)-[:AFETA]->(comp:Componente), (c)-[:BASEADO_EM]->(f:Fonte)
     OPTIONAL MATCH (c)-[:CONFIRMADA_POR]->(t:Teste)
     WITH c, evidencias, score, comp, f, collect({nome: t.nome, como: t.como}) AS testes
     OPTIONAL MATCH (c)-[r:RESOLVIDA_POR]->(x:Solucao)
     RETURN c.id AS id, c.nome AS nome, comp.nome AS componente, c.alerta AS alerta, score, evidencias, testes,
            collect({nome: x.nome, custo: r.custo, dificuldade: r.dificuldade}) AS solucoes,
            {titulo: f.titulo, url: f.url} AS fonte
     ORDER BY score DESC`,
    { ids, limite: neo4j.int(limite) },
  );
  return rows.map((c) => ({
    ...c,
    solucoes: c.solucoes.map((s) => ({ ...s, custo: Number(s.custo), dificuldade: Number(s.dificuldade) }))
      .sort((a, b) => a.custo - b.custo || a.dificuldade - b.dificuldade),
  }));
}

// Etapa 3: síntese ancorada no subgrafo.
export async function sintetizar(pergunta: string, sintomas: Sintoma[], causas: Causa[]): Promise<string> {
  const contexto = JSON.stringify({ sintomas_reconhecidos: sintomas.map((s) => s.nome), causas }, null, 1);
  return llm([
    {
      role: "system",
      content: `Você é um técnico de manutenção de PCs. Responda em português, em texto simples (sem markdown, sem asteriscos).
Use SOMENTE o contexto do grafo de conhecimento abaixo; não acrescente causas, testes ou soluções que não estejam nele.
Estrutura: 1) causas mais prováveis em ordem de score, citando o ID entre colchetes (ex.: [C07]) e quais sintomas apontam para ela;
2) ordem de testes sugerida, dos mais simples e baratos primeiro; 3) solução para cada causa (custo 0=grátis, 1=baixo, 2=médio, 3=alto).
Se alguma causa tiver "alerta" não vazio, destaque-o no início; se nenhuma tiver, não mencione alertas. Se não houver causas, diga que o relato não bate com nenhum sintoma conhecido e peça mais detalhes.
Contexto:\n${contexto}`,
    },
    { role: "user", content: pergunta },
  ]);
}

export async function diagnosticar(pergunta: string) {
  const sintomas = await mapearSintomas(pergunta);
  const causas = sintomas.length ? await buscarCausas(sintomas.map((s) => s.id)) : [];
  const resposta = await sintetizar(pergunta, sintomas, causas);
  return { sintomas, causas, resposta };
}
