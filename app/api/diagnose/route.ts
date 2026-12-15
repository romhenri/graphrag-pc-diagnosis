import { PARAMETROS, diagnosticar } from "@/lib/graphrag";

// Responde em NDJSON: um evento por linha ({tipo:"fase"} ao vivo), terminando com {tipo:"resultado"} ou {tipo:"erro"}.
export async function POST(request: Request) {
  const { pergunta } = await request.json();
  if (typeof pergunta !== "string" || !pergunta.trim() || pergunta.length > PARAMETROS.maxRelato)
    return Response.json({ erro: "Descreva o problema (até 2000 caracteres)." }, { status: 400 });

  const enc = new TextEncoder();
  const stream = new ReadableStream({
    async start(ctrl) {
      const send = (o: object) => ctrl.enqueue(enc.encode(JSON.stringify(o) + "\n"));
      try {
        send({ tipo: "resultado", ...(await diagnosticar(pergunta, send)) });
      } catch (e) {
        console.error(e);
        send({ tipo: "erro", erro: "Falha ao consultar o grafo ou o LLM." });
      }
      ctrl.close();
    },
  });
  return new Response(stream, { headers: { "Content-Type": "application/x-ndjson", "Cache-Control": "no-cache" } });
}
