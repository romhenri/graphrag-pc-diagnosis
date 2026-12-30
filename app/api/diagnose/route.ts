import { narrar } from "@/lib/narracao";
import { PARAMETROS, diagnosticar } from "@/lib/graphrag";
import { respostasValidas } from "@/lib/perguntas";

// Responde em NDJSON: um evento por linha ({tipo:"fase"} ao vivo), terminando com {tipo:"resultado"}, {tipo:"perguntas"} ou {tipo:"erro"}.
// Depois de {tipo:"perguntas"}, o navegador reenvia o relato com `respostas`; {} significa que o usuário pulou.
export async function POST(request: Request) {
  const { pergunta, respostas, narracao } = await request.json();
  if (typeof pergunta !== "string" || !pergunta.trim() || pergunta.length > PARAMETROS.maxRelato)
    return Response.json({ erro: "Descreva o problema (até 2000 caracteres)." }, { status: 400 });

  if (respostas !== undefined && !respostasValidas(respostas)) return Response.json({ erro: "Respostas inválidas." }, { status: 400 });

  const enc = new TextEncoder();
  const stream = new ReadableStream({
    async start(ctrl) {
      const send = (o: object) => ctrl.enqueue(enc.encode(JSON.stringify(o) + "\n"));
      try {
        const r = await diagnosticar(pergunta, send, respostas);
        send({ tipo: "perguntas" in r ? "perguntas" : "resultado", ...r });
        if (narracao === true && !("perguntas" in r) && !request.signal.aborted) {
          const voz = await narrar(r.sintese.resumo, request.signal);
          if (!request.signal.aborted) send({ tipo: "narracao", ...voz });
        }
      } catch (e) {
        if (request.signal.aborted) return;
        console.error(e);
        send({ tipo: "erro", erro: "Falha ao consultar o grafo ou o LLM." });
      }
      ctrl.close();
    },
  });
  return new Response(stream, { headers: { "Content-Type": "application/x-ndjson", "Cache-Control": "no-cache" } });
}
