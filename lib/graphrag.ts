import { linhas } from "./linhas";
// GraphRAG em 3 etapas: (1) LLM mapeia texto -> sintomas do grafo,
// (2) Cypher percorre o grafo e ranqueia causas, (3) LLM sintetiza só a partir do subgrafo.
import neo4j from "neo4j-driver";
import { run } from "./db";
import { CYPHER_NAO, comRespostas, perguntar, rebaixar, type Contra, type Respostas } from "./perguntas";

type Sintoma = { id: string; nome: string; descricao: string };
export type Causa = {
  id: string; nome: string; componente: string; componenteId: string; alerta: string; score: number;
  evidencias: { sintoma: string; prob: number }[];
  contra?: { sintoma: string; fator: number }[]; // sintomas negados pelo usuário; cada fator (< 1) multiplica o score
  testes: { nome: string; como: string }[];
  solucoes: { nome: string; custo: number; dificuldade: number }[];
  fonte: { titulo: string; url: string };
};

export const MODELO = process.env.OPENROUTER_MODEL ?? "deepseek/deepseek-v4.1-flash-1214";
// Modelo usado até 15/12/2026. Trocado pelo DeepSeek porque o eval de modelos (npm run eval:modelos) deu o mesmo
// acerto e nenhum item fora do grafo, custando menos. Resultado atual em data/evals/modelos.json.
export const MODELO_ANTERIOR = "anthropic/claude-haiku-5.5";

// O chat pode usar outro modelo (papel diferente: conversa, não extração/síntese). Sem a variável, usa o mesmo do pipeline.
export const modeloChat = () => process.env.OPENROUTER_CHAT_MODEL || process.env.OPENROUTER_MODEL || MODELO;

// Parâmetros do GraphRAG, num lugar só: o código usa estes valores e a página /rag os exibe.
export const PARAMETROS = {
  temperatura: 0,         // determinístico: mesmo relato, mesmo resultado
  limitePercurso: 50,     // causas trazidas pelo Cypher (todas as alcançáveis cabem; usadas na suspeita por componente)
  topCausas: 5,           // causas enviadas à síntese e mostradas nos cards
  maxPassos: 6,           // testes no plano gerado pela síntese
  maxRelato: 2000,        // caracteres do relato (validado em /api/diagnose)
  chat: { topCausas: 5, maxMensagens: 30, maxCaracteres: 2000 },
};

export type Mensagens = { role: string; content: string }[];

// Requisição e resposta HTTP cruas de uma chamada ao LLM (para o debug da aba Arquitetura). A chave nunca entra aqui.
export type Http = { requisicao: object; resposta: object; ms: number };

export async function llm(messages: Mensagens, json = false, dbg?: (h: Http) => void, modelo?: string, stream?: { signal: AbortSignal; texto: (delta: string) => void }): Promise<string> {
  // Modelo lido a cada chamada: o eval de modelos troca a variável em tempo de execução.
  const corpo = { model: modelo ?? process.env.OPENROUTER_MODEL ?? MODELO, messages,
    ...(stream && { stream: true }),
    ...(stream && modelo === "openai/gpt-5-mini" && { reasoning: { effort: "minimal" } }),
    temperature: PARAMETROS.temperatura, ...(json && { response_format: { type: "json_object" } }) };
  const t0 = Date.now();
  const res = await fetch("https://openrouter.ai/api/v1/chat/completions", {
    method: "POST",
    headers: { Authorization: `Bearer ${process.env.OPENROUTER_API_KEY}`, "Content-Type": "application/json" },
    body: JSON.stringify(corpo), signal: stream?.signal,
  });
  if (!res.ok) throw new Error(`OpenRouter ${res.status}: ${await res.text()}`);
  if (stream && res.body) {
    let texto = "";
    for await (const linha of linhas(res.body)) {
      if (!linha.startsWith("data:")) continue;
      const payload = linha.slice(5).trim();
      if (payload === "[DONE]") {
        if (!texto.trim()) throw new Error("Resposta vazia");
        dbg?.({ requisicao: corpo, resposta: { texto }, ms: Date.now() - t0 });
        return texto;
      }
      const evento = JSON.parse(payload);
      if (evento.error) throw new Error("Falha no stream do OpenRouter");
      const parte = evento.choices?.[0]?.delta?.content;
      if (parte) {
        texto += parte;
        stream.texto(parte);
      }
    }
    throw new Error("Resposta incompleta");
  }
  const data = await res.json();
  dbg?.({ requisicao: corpo, resposta: data, ms: Date.now() - t0 });
  return data.choices[0].message.content;
}

// Prompts de sistema (exportados para a página /rag mostrar o texto exato).
export const promptMapear = (catalogo: string) => `Você mapeia o relato de um usuário sobre defeito em PC/notebook para sintomas de um catálogo.
Responda só JSON: {"sintomas": ["S01", ...]}. Use apenas IDs do catálogo.
- Escolha todos os sintomas que o relato descreve, e só esses: não deduza causas nem sintomas que o usuário não citou.
- Relatos costumam ser curtos e vagos. Sem correspondência exata, escolha o sintoma mais próximo.
- Lista vazia só quando o relato não descreve defeito nenhum.
Catálogo:\n${catalogo}`;

export const promptSintese = (contexto: string) => `Você é um técnico de manutenção de PCs. Escreva em português, frases curtas, sem markdown.
Use SOMENTE o contexto do grafo abaixo; não acrescente causas, testes ou soluções que não estejam nele.
Responda só JSON neste formato:
{"resumo": "1 ou 2 frases com o quadro geral",
 "explicacoes": {"<id da causa>": "1 frase: por que essa causa é provável, citando os sintomas"},
 "passos": [{"acao": "nome de um teste do contexto", "causas": ["<ids que o teste verifica>"], "motivo": "1 frase"}],
 "recomendacao": "1 ou 2 frases: por onde começar"}
Em "passos" use no máximo ${PARAMETROS.maxPassos} testes, do mais simples e barato ao mais caro. Se não houver causas, explique no resumo que o relato
não bate com nenhum sintoma conhecido e peça mais detalhes, com explicacoes {} e passos [].
Contexto:\n${contexto}`;

export const promptChat = (pergunta: string, subgrafo: string) => `Você é o Mouseilton, um rato robô, mascote de um sistema especialista de diagnóstico de PCs e notebooks. Fale em português, com simpatia e de forma direta, em texto simples (sem markdown), em no máximo 6 frases. Você já se apresentou ao usuário: não cumprimente nem se apresente de novo, vá direto à resposta.
Use o subgrafo abaixo, recuperado do grafo de conhecimento para o relato do usuário, como fonte principal, e cite as causas pelo ID (ex.: C12). Você também pode usar seu conhecimento geral de hardware e software para explicar, detalhar passos ou responder o que o subgrafo não cobre: nesse caso, deixe claro que a informação não vem do grafo (ex.: "fora do grafo, ..."). Repita os alertas de segurança quando forem relevantes.
Relato original: ${JSON.stringify(pergunta)}
Subgrafo (causas ranqueadas por noisy-OR):
${subgrafo}`;

// Etapa 1: o LLM só escolhe IDs de um catálogo fechado vindo do grafo.
export async function mapearSintomas(
  pergunta: string,
  info?: (d: { catalogo: Sintoma[]; propostos: number; descartados: number; bruto: string; mensagens: Mensagens; http: Http }) => void,
): Promise<Sintoma[]> {
  const catalogo = await run<Sintoma>("MATCH (s:Sintoma) RETURN s.id AS id, s.nome AS nome, s.descricao AS descricao ORDER BY id");
  const lista = catalogo.map((s) => `${s.id}: ${s.nome} (${s.descricao})`).join("\n");
  const mensagens: Mensagens = [{ role: "system", content: promptMapear(lista) }, { role: "user", content: pergunta }];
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
     ORDER BY score DESC, c.id LIMIT $limite
     MATCH (c)-[:AFETA]->(comp:Componente), (c)-[:BASEADO_EM]->(f:Fonte)
     OPTIONAL MATCH (c)-[:CONFIRMADA_POR]->(t:Teste)
     WITH c, evidencias, score, comp, f, collect({nome: t.nome, como: t.como}) AS testes
     OPTIONAL MATCH (c)-[r:RESOLVIDA_POR]->(x:Solucao)
     RETURN c.id AS id, c.nome AS nome, comp.nome AS componente, comp.id AS componenteId, c.alerta AS alerta, score, evidencias, testes,
            collect({nome: x.nome, custo: r.custo, dificuldade: r.dificuldade}) AS solucoes,
            {titulo: f.titulo, url: f.url} AS fonte
     ORDER BY score DESC, id`;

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
  const mensagens: Mensagens = [{ role: "system", content: promptSintese(contexto) }, { role: "user", content: pergunta }];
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

// Ranking final: etapa 2 com os sintomas do relato mais os "sim", rebaixado pelos "não". A resposta do usuário vale mais que o mapeamento.
export async function ranquear(ids: string[], respostas: Respostas = {}, limite = 5): Promise<Causa[]> {
  const com = (v: string) => Object.keys(respostas).filter((id) => respostas[id] === v);
  const negados = com("nao");
  const entrada = [...new Set([...ids, ...com("sim")])].filter((id) => !negados.includes(id));
  if (!entrada.length) return [];
  const causas = await buscarCausas(entrada, PARAMETROS.limitePercurso);
  return rebaixar(causas, negados.length ? await run<Contra>(CYPHER_NAO, { negados }) : []).slice(0, limite);
}

// Participação de cada componente na suspeita: noisy-OR dos scores das suas causas, dividido pela soma de todos.
// Arredonda pelos maiores restos em pontos percentuais inteiros, então o que a tela mostra soma exatamente 100%.
export function porComponente(causas: Pick<Causa, "componenteId" | "score">[]): Record<string, number> {
  const resto: Record<string, number> = {};
  for (const c of causas) resto[c.componenteId] = (resto[c.componenteId] ?? 1) * (1 - c.score);
  const soma = Object.values(resto).reduce((a, r) => a + 1 - r, 0);
  if (!soma) return {};
  const partes = Object.entries(resto).map(([id, r]) => ({ id, exato: (100 * (1 - r)) / soma }));
  let falta = 100 - partes.reduce((a, p) => a + Math.floor(p.exato), 0);
  partes.sort((a, b) => (b.exato % 1) - (a.exato % 1));
  return Object.fromEntries(partes.map((p) => [p.id, (Math.floor(p.exato) + (falta-- > 0 ? 1 : 0)) / 100]));
}

// Evento de observabilidade: o que cada fase está fazendo, sobre quais dados, resultado, tempo e um trecho de código.
export type Evento = {
  tipo: "fase"; fase: number; estado: "rodando" | "ok";
  titulo: string; detalhe: string; codigo?: string; resultado?: string; ms?: number;
  itens?: string[]; // resumo legível para leigos (nomes de sintomas, peças)
};

const corta = (t: string, linhas = 14) => {
  const l = t.split("\n");
  return l.length > linhas ? [...l.slice(0, linhas), `… (+${l.length - linhas} linhas)`].join("\n") : t;
};

// Uma troca de mensagens entre os componentes da arquitetura, com o conteúdo real desta consulta.
export type Troca = { n: number; de: string; para: string; rotulo: string; conteudo: string; t: number };
const OPENROUTER = "POST https://openrouter.ai/api/v1/chat/completions\nAuthorization: Bearer ••••••••  (omitida)\nContent-Type: application/json\n\n";
const json = (o: unknown) => JSON.stringify(o, null, 2);
const fmtMsgs = (m: Mensagens) => m.map((x) => `[${x.role}]\n${x.content}`).join("\n\n");

// Sem `respostas`, um relato vago devolve { perguntas } antes da síntese. Com `respostas` (mesmo vazio), vai até o fim.
// ponytail: a segunda chamada mapeia o relato de novo (uma chamada curta ao LLM); guardar o estado evitaria isso.
export async function diagnosticar(pergunta: string, emit: (e: Evento) => void = () => {}, respostas?: Respostas) {
  const com = (v: string) => Object.entries(respostas ?? {}).filter(([, r]) => r === v).map(([id]) => id);
  const confirmados = com("sim"), negados = com("nao");
  const fluxo: Troca[] = [];
  const t0 = Date.now();
  // t = ms desde o início da consulta em que a mensagem partiu.
  const troca = (de: string, para: string, rotulo: string, conteudo: string, t = Date.now() - t0) =>
    fluxo.push({ n: fluxo.length + 1, de, para, rotulo, conteudo, t });
  troca("navegador", "api", "POST /api/diagnose", JSON.stringify({ pergunta, respostas }, null, 2));
  troca("api", "pipeline", "diagnosticar(pergunta)", `diagnosticar(${JSON.stringify(pergunta)}, emit)`);
  troca("pipeline", "memgraph", "Lê o catálogo de sintomas", "MATCH (s:Sintoma) RETURN s.id AS id, s.nome AS nome, s.descricao AS descricao ORDER BY id");
  async function fase<T>(
    n: number, titulo: string, detalhe: string, codigo: string,
    fn: () => Promise<T>, resumo: (r: T) => string, codigoFim: (r: T) => string, itens?: (r: T) => string[],
  ) {
    emit({ tipo: "fase", fase: n, estado: "rodando", titulo, detalhe, codigo });
    const t0 = Date.now();
    const r = await fn();
    emit({ tipo: "fase", fase: n, estado: "ok", titulo, detalhe, codigo: codigoFim(r), resultado: resumo(r), itens: itens?.(r), ms: Date.now() - t0 });
    return r;
  }

  let extra = "", bruto = "";
  const sintomas = await fase(1, "Mapear relato para sintomas",
    `LLM ${MODELO} recebe o relato (${pergunta.length} caracteres) e o catálogo de sintomas lido do Memgraph`,
    `POST https://openrouter.ai/api/v1/chat/completions\n{\n  "model": "${MODELO}",\n  "response_format": { "type": "json_object" },\n  "messages": [\n    { "role": "system", "content": "Mapeie o relato para IDs do catálogo… MATCH (s:Sintoma) RETURN s.id, s.nome" },\n    { "role": "user", "content": ${JSON.stringify(pergunta)} }\n  ]\n}`,
    async () => {
      const mapeados = (await mapearSintomas(pergunta, (d) => {
        bruto = d.bruto;
        const agora = Date.now() - t0;
        troca("memgraph", "pipeline", `Catálogo: ${d.catalogo.length} linhas`, json(d.catalogo), agora - d.http.ms);
        troca("pipeline", "llm", `Prompt de mapeamento (${MODELO})`,
          `// mensagens (legível)\n${fmtMsgs(d.mensagens)}\n\n// requisição HTTP exata\n${OPENROUTER}${json(d.http.requisicao)}`, agora - d.http.ms);
        troca("llm", "pipeline", `Resposta HTTP do LLM (${d.http.ms} ms)`, `// conteúdo da mensagem\n${d.bruto}\n\n// resposta HTTP completa\n${json(d.http.resposta)}`, agora);
        extra = ` · catálogo com ${d.catalogo.length} sintomas · LLM propôs ${d.propostos} ID(s)` +
          (d.descartados ? `, ${d.descartados} descartado(s) por não existir` : "");
        if (confirmados.length) extra += ` · ${confirmados.join(", ")} confirmado(s) nas perguntas`;
      })).filter((s) => !negados.includes(s.id));
      const novos = confirmados.filter((id) => !mapeados.some((s) => s.id === id));
      return novos.length ? [...mapeados, ...await run<Sintoma>("MATCH (s:Sintoma) WHERE s.id IN $novos RETURN s.id AS id, s.nome AS nome, s.descricao AS descricao ORDER BY id", { novos })] : mapeados;
    },
    (r) => (r.length ? r.map((s) => `${s.id} ${s.nome}`).join(", ") : "nenhum sintoma reconhecido") + extra,
    () => `// resposta do LLM\n${bruto}`,
    (r) => r.map((s) => s.nome));

  const ids = sintomas.map((s) => s.id);
  const todas = await fase(2, "Percorrer o grafo",
    ids.length
      ? `Cypher no Memgraph a partir de [${ids.join(", ")}]: segue INDICA, combina os pesos com noisy-OR 1 − Π(1 − p) e traz testes, soluções, componente e fonte${negados.length ? `. Depois baixa as causas ligadas aos sintomas negados [${negados.join(", ")}]` : ""}`
      : "Sem sintomas: nada a percorrer",
    `// $ids = ${JSON.stringify(ids)}\n${CYPHER.split("\n").map((l) => l.trim()).join("\n")}`,
    async () => {
      if (!ids.length) return [];
      troca("pipeline", "memgraph", "Cypher: percurso + noisy-OR", `// $ids = ${JSON.stringify(ids)}\n${CYPHER.split("\n").map((l) => l.trim()).join("\n")}`);
      if (negados.length) troca("pipeline", "memgraph", `Cypher: causas a baixar pelos "não"`, `// $negados = ${JSON.stringify(negados)}\n${CYPHER_NAO}`);
      const r = await ranquear(ids, respostas, PARAMETROS.limitePercurso);
      troca("memgraph", "pipeline", `Subgrafo: ${r.length} linha(s)`, json(r));
      return r;
    },
    (r) => r.length
      ? `${r.length} causa(s) alcançada(s) · top: ${r.slice(0, 3).map((c) => `${c.id} ${Math.round(c.score * 100)}%`).join(", ")} · ${new Set(r.map((c) => c.componenteId)).size} componente(s) com evidência`
      : "nenhuma causa alcançada",
    (r) => corta(["id    score  componente", ...r.map((c) => `${c.id}   ${c.score.toFixed(2)}   ${c.componente}`)].join("\n"), 8),
    (r) => [...new Set(r.slice(0, 5).map((c) => c.componente))]);
  const causas = todas.slice(0, PARAMETROS.topCausas);

  if (!respostas) {
    const perguntas = await perguntar(ids, todas);
    if (perguntas.length) return { perguntas };
  }

  const nTestes = causas.reduce((a, c) => a + c.testes.length, 0);
  const nSol = causas.reduce((a, c) => a + c.solucoes.length, 0);
  const contexto = JSON.stringify(causas.map(({ id, nome, score, testes, solucoes }) => ({ id, nome, score: +score.toFixed(2), testes: testes.map((t) => t.nome), solucoes: solucoes.map((s) => s.nome) })), null, 2);
  const sintese = await fase(3, "Sintetizar diagnóstico",
    `LLM ${MODELO} recebe só o subgrafo: ${causas.length} causa(s), ${nTestes} teste(s), ${nSol} solução(ões) (${JSON.stringify(causas).length} caracteres de contexto)`,
    `// contexto enviado ao LLM (subgrafo)\n${corta(contexto)}`,
    () => sintetizar(comRespostas(pergunta, respostas ?? {}), sintomas, causas, (d) => {
      const agora = Date.now() - t0;
      troca("pipeline", "llm", `Prompt de síntese + subgrafo (${MODELO})`,
        `// mensagens (legível)\n${fmtMsgs(d.mensagens)}\n\n// requisição HTTP exata\n${OPENROUTER}${json(d.http.requisicao)}`, agora - d.http.ms);
      troca("llm", "pipeline", `Resposta HTTP do LLM (${d.http.ms} ms)`, `// conteúdo da mensagem\n${d.bruto}\n\n// resposta HTTP completa\n${json(d.http.resposta)}`, agora);
    }),
    (r) => `resumo, ${Object.keys(r.explicacoes).length} explicação(ões) e plano com ${r.passos.length} passo(s)`,
    (r) => `// resposta estruturada\n${corta(JSON.stringify(r, null, 2), 10)}`);

  const grafo = {
    sintomas: ids.length,
    causas: todas.length,
    componentes: new Set(todas.map((c) => c.componenteId)).size,
    arestasIndica: todas.reduce((a, c) => a + c.evidencias.length, 0),
  };
  // Conteúdo destes dois passos é o próprio resultado e o stream: o navegador preenche com o que recebeu de fato.
  troca("pipeline", "api", "Resultado (objeto completo)", "");
  troca("api", "navegador", "Stream NDJSON (linhas recebidas)", "");
  return { sintomas, respostas: respostas ?? {}, causas, componentes: porComponente(todas), sintese, grafo, cypher: CYPHER, fluxo, modelo: MODELO, modeloChat: modeloChat() };
}
