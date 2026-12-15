import { diagnosticar } from "@/lib/graphrag";

export async function POST(request: Request) {
  const { pergunta } = await request.json();
  if (typeof pergunta !== "string" || !pergunta.trim() || pergunta.length > 2000)
    return Response.json({ erro: "Descreva o problema (até 2000 caracteres)." }, { status: 400 });
  try {
    return Response.json(await diagnosticar(pergunta));
  } catch (e) {
    console.error(e);
    return Response.json({ erro: "Falha ao consultar o grafo ou o LLM." }, { status: 500 });
  }
}
