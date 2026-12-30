import { falar } from "@/lib/narracao";
import { CYPHER, PARAMETROS, llm, modeloChat, promptChat, ranquear, type Http, type Mensagens } from "@/lib/graphrag";
import { comRespostas, respostasValidas } from "@/lib/perguntas";

// Escalas ordinais das arestas RESOLVIDA_POR (o grafo guarda níveis, não valores em reais).
const CUSTO = ["grátis", "baixo", "médio", "alto"];
const DIFIC = ["", "leigo", "intermediário", "técnico"];

// Chat do mascote. O contexto vem sempre do grafo (re-consultado a partir dos IDs de sintomas), nunca de texto enviado pelo cliente.
export async function POST(request: Request) {
  const { pergunta, sintomas, respostas = {}, mensagens, voz } = await request.json();
  const ok =
    typeof pergunta === "string" && pergunta.length <= PARAMETROS.maxRelato &&
    Array.isArray(sintomas) && sintomas.length <= 31 && sintomas.every((s) => typeof s === "string" && /^S\d{2}$/.test(s)) &&
    respostasValidas(respostas) &&
    Array.isArray(mensagens) && mensagens.length > 0 && mensagens.length <= PARAMETROS.chat.maxMensagens &&
    mensagens.every((m) => (m?.role === "user" || m?.role === "assistant") && typeof m.content === "string" && m.content.length <= PARAMETROS.chat.maxCaracteres);
  if (!ok) return Response.json({ erro: "Mensagem inválida (até 2000 caracteres)." }, { status: 400 });

  try {
    // Passos desta pergunta para o mapa/debug da aba Arquitetura (mesmo formato do fluxo do diagnóstico, sem numeração).
    const t0 = Date.now();
    const fluxo: { de: string; para: string; rotulo: string; conteudo: string; t: number }[] = [];
    const troca = (de: string, para: string, rotulo: string, conteudo: string, t = Date.now() - t0) => fluxo.push({ de, para, rotulo, conteudo, t });
    const json = (o: unknown) => JSON.stringify(o, null, 2);
    troca("navegador", "chatapi", "POST /api/chat", json({ pergunta, sintomas, respostas, mensagens }));
    if (sintomas.length) troca("chatapi", "memgraph", "Cypher: mesmo percurso, top 5", `// $ids = ${JSON.stringify(sintomas)}, $limite = ${PARAMETROS.chat.topCausas}\n${CYPHER.split("\n").map((l) => l.trim()).join("\n")}`);
    const causas = await ranquear(sintomas, respostas, PARAMETROS.chat.topCausas);
    if (sintomas.length) troca("memgraph", "chatapi", `Subgrafo: ${causas.length} linha(s)`, json(causas));
    const contexto = causas.map((c) => ({
      id: c.id, causa: c.nome, componente: c.componente, score: Number(c.score.toFixed(2)), alerta: c.alerta || undefined,
      evidencias: c.evidencias, negado_pelo_usuario: c.contra?.map((n) => n.sintoma), testes: c.testes, solucoes: c.solucoes.map((s) => ({ nome: s.nome, custo: CUSTO[s.custo], dificuldade: DIFIC[s.dificuldade] })), fonte: c.fonte.titulo,
    }));
    let sistema = promptChat(comRespostas(pergunta, respostas), JSON.stringify(contexto));
    if (voz === true) sistema += "\nA resposta será falada. Comece com uma frase curta e direta. Use português brasileiro, sem Markdown. Preserve os alertas de segurança.";
    const modelo = modeloChat();
    async function responder(stream?: { signal: AbortSignal; texto: (delta: string) => void }) {
      let http!: Http;
      const resposta = await llm([{ role: "system", content: sistema }, ...(mensagens as Mensagens)], false, (h) => (http = h), modelo, stream);
      const agora = Date.now() - t0;
      troca("chatapi", "llmchat", `Prompt do chat (${modelo})`,
        `POST https://openrouter.ai/api/v1/chat/completions\nAuthorization: Bearer ••••••••  (omitida)\nContent-Type: application/json\n\n${json(http.requisicao)}`, agora - http.ms);
      troca("llmchat", "chatapi", `${stream ? "Texto do stream" : "Resposta HTTP do LLM"} (${http.ms} ms)`, json(http.resposta), agora);
      const corpo = { resposta: resposta.trim(), causas: causas.map((c) => c.id), modelo };
      troca("chatapi", "navegador", stream ? "Resposta em fluxo" : "Resposta JSON", json(corpo));
      return { ...corpo, fluxo };
    }
    if (voz !== true && !request.headers.get("accept")?.includes("application/x-ndjson")) return Response.json(await responder());

    const encoder = new TextEncoder();
    const controle = new AbortController();
    const signal = AbortSignal.any([request.signal, controle.signal]);
    const stream = new ReadableStream({
      cancel() { controle.abort(); },
      async start(ctrl) {
        function emitir(evento: object) {
          if (!signal.aborted) ctrl.enqueue(encoder.encode(JSON.stringify(evento) + "\n"));
        }
        // A leitura do LLM continua enquanto o ElevenLabs fala as frases em ordem.
        let fila = Promise.resolve();
        let falhou = false;
        let pendente = "";
        function enfileirar(texto: string) {
          const frase = texto.replaceAll("**", "").trim();
          if (!frase) return;
          fila = fila.then(async () => {
            if (signal.aborted || falhou) return;
            await falar(frase, signal, (pcm) => emitir({ pcm }));
          }).catch(() => { falhou = true; });
        }
        try {
          emitir({ fase: "pensando" });
          const resultado = await responder({ signal, texto(delta) {
            emitir({ delta });
            if (voz !== true) return;
            pendente += delta;
            const partes = pendente.split(/(?<=[.!?])\s+|\n+/);
            pendente = partes.pop()!;
            partes.forEach(enfileirar);
            // Uma frase longa pode começar a tocar na primeira pausa natural.
            if (pendente.length >= 55 && /[,;:]\s*$/.test(pendente)) {
              enfileirar(pendente);
              pendente = "";
            }
          } });
          enfileirar(pendente);
          emitir({ fluxo: resultado.fluxo });
          await fila;
          if (falhou) emitir({ erro: "Não foi possível gerar a voz do Mouseilton." });
        } catch {
          emitir({ erro: "A resposta do Mouseilton foi interrompida." });
          controle.abort();
        } finally {
          if (ctrl.desiredSize !== null) ctrl.close();
        }
      },
    });
    return new Response(stream, { headers: { "Content-Type": "application/x-ndjson", "Cache-Control": "no-store", "X-Accel-Buffering": "no" } });
  } catch (e) {
    console.error(e);
    return Response.json({ erro: "Falha ao consultar o grafo ou o LLM." }, { status: 500 });
  }
}
