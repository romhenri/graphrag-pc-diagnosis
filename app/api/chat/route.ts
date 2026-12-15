import { CYPHER, buscarCausas, llm, modeloChat, type Http, type Mensagens } from "@/lib/graphrag";

// Escalas ordinais das arestas RESOLVIDA_POR (o grafo guarda níveis, não valores em reais).
const CUSTO = ["grátis", "baixo", "médio", "alto"];
const DIFIC = ["", "leigo", "intermediário", "técnico"];

// Chat do mascote. O contexto vem sempre do grafo (re-consultado a partir dos IDs de sintomas), nunca de texto enviado pelo cliente.
export async function POST(request: Request) {
  const { pergunta, sintomas, mensagens } = await request.json();
  const ok =
    typeof pergunta === "string" && pergunta.length <= 2000 &&
    Array.isArray(sintomas) && sintomas.length <= 31 && sintomas.every((s) => typeof s === "string" && /^S\d{2}$/.test(s)) &&
    Array.isArray(mensagens) && mensagens.length > 0 && mensagens.length <= 30 &&
    mensagens.every((m) => (m?.role === "user" || m?.role === "assistant") && typeof m.content === "string" && m.content.length <= 2000);
  if (!ok) return Response.json({ erro: "Mensagem inválida (até 2000 caracteres)." }, { status: 400 });

  try {
    // Passos desta pergunta para o mapa/debug da aba Arquitetura (mesmo formato do fluxo do diagnóstico, sem numeração).
    const t0 = Date.now();
    const fluxo: { de: string; para: string; rotulo: string; conteudo: string; t: number }[] = [];
    const troca = (de: string, para: string, rotulo: string, conteudo: string, t = Date.now() - t0) => fluxo.push({ de, para, rotulo, conteudo, t });
    const json = (o: unknown) => JSON.stringify(o, null, 2);
    troca("navegador", "chatapi", "POST /api/chat", json({ pergunta, sintomas, mensagens }));
    if (sintomas.length) troca("chatapi", "memgraph", "Cypher: mesmo percurso, top 5", `// $ids = ${JSON.stringify(sintomas)}, $limite = 5\n${CYPHER.split("\n").map((l) => l.trim()).join("\n")}`);
    const causas = sintomas.length ? await buscarCausas(sintomas, 5) : [];
    if (sintomas.length) troca("memgraph", "chatapi", `Subgrafo: ${causas.length} linha(s)`, json(causas));
    const contexto = causas.map((c) => ({
      id: c.id, causa: c.nome, componente: c.componente, score: Number(c.score.toFixed(2)), alerta: c.alerta || undefined,
      evidencias: c.evidencias, testes: c.testes, solucoes: c.solucoes.map((s) => ({ nome: s.nome, custo: CUSTO[s.custo], dificuldade: DIFIC[s.dificuldade] })), fonte: c.fonte.titulo,
    }));
    const sistema = `Você é o Mouseilton, um rato robô, mascote de um sistema especialista de diagnóstico de PCs e notebooks. Fale em português, com simpatia e de forma direta, em texto simples (sem markdown), em no máximo 6 frases. Você já se apresentou ao usuário: não cumprimente nem se apresente de novo, vá direto à resposta.
Use o subgrafo abaixo, recuperado do grafo de conhecimento para o relato do usuário, como fonte principal, e cite as causas pelo ID (ex.: C12). Você também pode usar seu conhecimento geral de hardware e software para explicar, detalhar passos ou responder o que o subgrafo não cobre: nesse caso, deixe claro que a informação não vem do grafo (ex.: "fora do grafo, ..."). Repita os alertas de segurança quando forem relevantes.
Relato original: ${JSON.stringify(pergunta)}
Subgrafo (causas ranqueadas por noisy-OR):
${JSON.stringify(contexto)}`;
    const modelo = modeloChat();
    let http!: Http;
    const resposta = await llm([{ role: "system", content: sistema }, ...(mensagens as Mensagens)], false, (h) => (http = h), modelo);
    const agora = Date.now() - t0;
    troca("chatapi", "llmchat", `Prompt do chat (${modelo})`,
      `POST https://openrouter.ai/api/v1/chat/completions\nAuthorization: Bearer ••••••••  (omitida)\nContent-Type: application/json\n\n${json(http.requisicao)}`, agora - http.ms);
    troca("llmchat", "chatapi", `Resposta HTTP do LLM (${http.ms} ms)`, json(http.resposta), agora);
    const corpo = { resposta: resposta.trim(), causas: causas.map((c) => c.id), modelo };
    troca("chatapi", "navegador", "Resposta JSON", json(corpo));
    return Response.json({ ...corpo, fluxo });
  } catch (e) {
    console.error(e);
    return Response.json({ erro: "Falha ao consultar o grafo ou o LLM." }, { status: 500 });
  }
}
