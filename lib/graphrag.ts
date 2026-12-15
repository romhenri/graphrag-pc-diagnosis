// GraphRAG em 3 etapas: (1) LLM mapeia texto -> sintomas do grafo,
// (2) Cypher percorre o grafo e ranqueia causas, (3) LLM sintetiza só a partir do subgrafo.
import neo4j from "neo4j-driver";
import { run } from "./db";

type Sintoma = { id: string; nome: string; descricao: string };
export type Causa = {
  id: string; nome: string; componente: string; componenteId: string; alerta: string; score: number;
  evidencias: { sintoma: string; prob: number }[];
  testes: { nome: string; como: string }[];
  solucoes: { nome: string; custo: number; dificuldade: number }[];
  fonte: { titulo: string; url: string };
};

export const MODELO = process.env.OPENROUTER_MODEL ?? "anthropic/claude-haiku-5.5";

export type Mensagens = { role: string; content: string }[];

// Requisição e resposta HTTP cruas de uma chamada ao LLM (para o debug da aba Arquitetura). A chave nunca entra aqui.
export type Http = { requisicao: object; resposta: object; ms: number };

export async function llm(messages: Mensagens, json = false, dbg?: (h: Http) => void, modelo?: string): Promise<string> {
  // Modelo lido a cada chamada: o eval de modelos troca a variável em tempo de execução.
  const corpo = { model: modelo ?? process.env.OPENROUTER_MODEL ?? MODELO, messages, temperature: 0, ...(json && { response_format: { type: "json_object" } }) };
  const t0 = Date.now();
  const res = await fetch("https://openrouter.ai/api/v1/chat/completions", {
    method: "POST",
    headers: { Authorization: `Bearer ${process.env.OPENROUTER_API_KEY}`, "Content-Type": "application/json" },
    body: JSON.stringify(corpo),
  });
  if (!res.ok) throw new Error(`OpenRouter ${res.status}: ${await res.text()}`);
  const data = await res.json();
  dbg?.({ requisicao: corpo, resposta: data, ms: Date.now() - t0 });
  return data.choices[0].message.content;
}

// Etapa 1: o LLM só escolhe IDs de um catálogo fechado vindo do grafo.
export async function mapearSintomas(
  pergunta: string,
  info?: (d: { catalogo: Sintoma[]; propostos: number; descartados: number; bruto: string; mensagens: Mensagens; http: Http }) => void,
): Promise<Sintoma[]> {
  const catalogo = await run<Sintoma>("MATCH (s:Sintoma) RETURN s.id AS id, s.nome AS nome, s.descricao AS descricao ORDER BY id");
  const lista = catalogo.map((s) => `${s.id}: ${s.nome} (${s.descricao})`).join("\n");
  const mensagens: Mensagens = [
    {
      role: "system",
      content: `Você mapeia o relato de um usuário sobre defeito em PC/notebook para sintomas de um catálogo.
Responda só JSON: {"sintomas": ["S01", ...]}. Use apenas IDs do catálogo que o relato descreve de fato. Nenhum = lista vazia.
Catálogo:\n${lista}`,
    },
    { role: "user", content: pergunta },
  ];
  let http!: Http;
  const out = await llm(mensagens, true, (h) => (http = h));
  const ids: string[] = JSON.parse(out.replace(/```(json)?/g, "")).sintomas ?? [];
  const validos = catalogo.filter((s) => ids.includes(s.id)); // descarta qualquer ID inventado
  info?.({ catalogo, propostos: ids.length, descartados: ids.length - validos.length, bruto: out.trim(), mensagens, http });
  return validos;
}

export const CYPHER = `MATCH (s:Sintoma)-[i:INDICA]->(c:Causa) WHERE s.id IN $ids
     WITH c, collect({sintoma: s.nome, prob: i.prob}) AS evidencias, collect(i.prob) AS ps
     WITH c, evidencias, 1 - reduce(a = 1.0, p IN ps | a * (1 - p)) AS score
     ORDER BY score DESC LIMIT $limite
     MATCH (c)-[:AFETA]->(comp:Componente), (c)-[:BASEADO_EM]->(f:Fonte)
     OPTIONAL MATCH (c)-[:CONFIRMADA_POR]->(t:Teste)
     WITH c, evidencias, score, comp, f, collect({nome: t.nome, como: t.como}) AS testes
     OPTIONAL MATCH (c)-[r:RESOLVIDA_POR]->(x:Solucao)
     RETURN c.id AS id, c.nome AS nome, comp.nome AS componente, comp.id AS componenteId, c.alerta AS alerta, score, evidencias, testes,
            collect({nome: x.nome, custo: r.custo, dificuldade: r.dificuldade}) AS solucoes,
            {titulo: f.titulo, url: f.url} AS fonte
     ORDER BY score DESC`;

// Etapa 2: percurso no grafo. Score = noisy-OR das probabilidades: 1 - Π(1 - p).
export async function buscarCausas(ids: string[], limite = 5): Promise<Causa[]> {
  const rows = await run<Causa>(
    CYPHER,
    { ids, limite: neo4j.int(limite) },
  );
  return rows.map((c) => ({
    ...c,
    solucoes: c.solucoes.map((s) => ({ ...s, custo: Number(s.custo), dificuldade: Number(s.dificuldade) }))
      .sort((a, b) => a.custo - b.custo || a.dificuldade - b.dificuldade),
  }));
}

// Etapa 3: síntese ancorada no subgrafo, em JSON para a interface montar os cards.
// O LLM só escreve texto; IDs, scores, testes e soluções continuam vindo do grafo.
export type Sintese = {
  resumo: string;
  explicacoes: Record<string, string>; // id da causa -> por que ela é provável
  passos: { acao: string; causas: string[]; motivo: string }[];
  recomendacao: string;
};

export async function sintetizar(
  pergunta: string, sintomas: Sintoma[], causas: Causa[],
  info?: (d: { bruto: string; mensagens: Mensagens; http: Http }) => void,
): Promise<Sintese> {
  const contexto = JSON.stringify({ sintomas_reconhecidos: sintomas.map((s) => s.nome), causas }, null, 1);
  const mensagens: Mensagens = [
    {
      role: "system",
      content: `Você é um técnico de manutenção de PCs. Escreva em português, frases curtas, sem markdown.
Use SOMENTE o contexto do grafo abaixo; não acrescente causas, testes ou soluções que não estejam nele.
Responda só JSON neste formato:
{"resumo": "1 ou 2 frases com o quadro geral",
 "explicacoes": {"<id da causa>": "1 frase: por que essa causa é provável, citando os sintomas"},
 "passos": [{"acao": "nome de um teste do contexto", "causas": ["<ids que o teste verifica>"], "motivo": "1 frase"}],
 "recomendacao": "1 ou 2 frases: por onde começar"}
Em "passos" use no máximo 6 testes, do mais simples e barato ao mais caro. Se não houver causas, explique no resumo que o relato
não bate com nenhum sintoma conhecido e peça mais detalhes, com explicacoes {} e passos [].
Contexto:\n${contexto}`,
    },
    { role: "user", content: pergunta },
  ];
  let http!: Http;
  const out = await llm(mensagens, true, (h) => (http = h));
  info?.({ bruto: out.trim(), mensagens, http });
  const j = JSON.parse(out.replace(/```(json)?/g, ""));
  const ids = new Set(causas.map((c) => c.id));
  return {
    resumo: String(j.resumo ?? ""),
    explicacoes: j.explicacoes ?? {},
    passos: (j.passos ?? []).map((p: Sintese["passos"][number]) => ({ ...p, causas: (p.causas ?? []).filter((id) => ids.has(id)) })),
    recomendacao: String(j.recomendacao ?? ""),
  };
}

// Probabilidade de cada componente ser a origem: noisy-OR dos scores das suas causas.
function porComponente(causas: Causa[]): Record<string, number> {
  const resto: Record<string, number> = {};
  for (const c of causas) resto[c.componenteId] = (resto[c.componenteId] ?? 1) * (1 - c.score);
  return Object.fromEntries(Object.entries(resto).map(([k, r]) => [k, 1 - r]));
}

export async function diagnosticar(pergunta: string) {
  const sintomas = await mapearSintomas(pergunta);
  const todas = sintomas.length ? await buscarCausas(sintomas.map((s) => s.id), 50) : [];
  const causas = todas.slice(0, 5);
  const sintese = await sintetizar(pergunta, sintomas, causas);
  return { sintomas, causas, componentes: porComponente(todas), sintese };
}
