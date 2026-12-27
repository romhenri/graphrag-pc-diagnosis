// Perguntas de acompanhamento para relatos vagos. O grafo escolhe o que perguntar; o LLM não participa.
// Cada pergunta confirma um sintoma do catálogo: "sim" soma esse sintoma ao percurso, "não" baixa as causas
// que ele indicaria e "não sei" não muda nada.
import { run } from "./db";

export const VAGO = 0.5;         // relato vago: nenhuma causa chega a este score
export const MAX_PERGUNTAS = 3;
// Força do "não": score × Π(1 − PESO_NAO · prob). Menor que 1 porque a causa pode existir sem mostrar o sintoma.
// ponytail: valor escolhido, não calibrado; ajustar quando houver casos reais com respostas (npm run eval:perguntas).
export const PESO_NAO = 0.5;

// Sintomas sem texto aqui (genéricos demais, como "Não funciona") nunca viram pergunta.
export const PERGUNTAS: Record<string, string> = {
  S02: "As luzes ou ventoinhas ligam, mas a tela fica preta?",
  S03: "O computador apita ou pisca luzes em sequência ao ligar?",
  S04: "Ele desliga de repente durante o uso?",
  S05: "Ele reinicia sozinho?",
  S06: "Aparece uma tela azul com código de erro?",
  S08: "Ele demora muitos minutos para chegar à área de trabalho?",
  S09: "Ele fica muito quente?",
  S10: "A ventoinha faz muito barulho?",
  S11: "Você ouve estalos ou cliques repetidos vindos do disco?",
  S12: "Aparece uma mensagem de que não há sistema ou disco para iniciar?",
  S13: "Ele fica preso em \"reparo automático\"?",
  S14: "Aparecem listras, quadrados ou cores estranhas na imagem?",
  S15: "Com uma lanterna, dá para ver uma imagem fraca na tela escura?",
  S16: "A imagem pisca ou some e volta?",
  S17: "A bateria não carrega ou fica parada na mesma porcentagem?",
  S18: "A bateria descarrega muito rápido?",
  S19: "O notebook só funciona ligado na tomada?",
  S20: "O touchpad ou a carcaça do notebook está levantando?",
  S21: "A data e a hora voltam ao padrão quando você liga?",
  S22: "O Wi-Fi não aparece ou não conecta?",
  S23: "O problema aparece em jogos ou programas pesados?",
  S24: "Há arquivos que somem ou dão erro ao abrir?",
  S25: "Aparecem anúncios, pop-ups ou programas que você não instalou?",
  S26: "Começou depois de uma atualização do Windows ou de um driver?",
  S27: "O Gerenciador de Tarefas mostra o disco sempre em 100%?",
  S28: "Você sentiu cheiro de queimado?",
  S30: "Ele congela mesmo em uso leve?",
  S31: "Começou depois de ativar overclock ou XMP?",
  S33: "O disco está quase sem espaço livre?",
  S34: "Alguma tecla falha, gruda ou digita errado?",
  S35: "O touchpad falha ou o cursor se move sozinho?",
  S36: "O som falha ou não sai?",
  S37: "Alguma porta USB, de fone ou de vídeo está solta ou sem funcionar?",
  S38: "O encaixe do carregador está frouxo ou só carrega em certa posição?",
  S39: "A tela está rachada ou manchada?",
  S40: "Caiu algum líquido no equipamento?",
  S41: "Ele caiu ou levou uma pancada antes do problema?",
  S42: "Só um programa ou site falha, e o resto funciona?",
  S43: "Ele conecta à rede, mas não navega?",
  S44: "A dobradiça ou a carcaça está quebrada ou solta?",
};

// Só dá para observar com o sistema funcionando: não perguntar a quem disse que o computador não liga ou não inicia.
const SEM_SISTEMA = ["S01", "S02", "S12", "S13", "S32"];
const EXIGE_SISTEMA = new Set(["S04", "S08", "S18", "S22", "S23", "S24", "S25", "S27", "S30", "S33", "S34", "S35", "S36", "S37", "S42", "S43"]);
// Dependem de algo que o aparelho sem energia não mostra.
const EXIGE_ENERGIA = new Set(["S02", "S03", "S05", "S06", "S09", "S10", "S11", "S12", "S13", "S14", "S15", "S16", "S21"]);

export type Pergunta = { id: string; texto: string };
export type Aresta = { id: string; causa: string; prob: number };
export type Resposta = "sim" | "nao" | "nao_sei";
export type Respostas = Record<string, Resposta>; // id do sintoma perguntado -> resposta

// Corpo da requisição vem do navegador: só aceita perguntas que existem e respostas conhecidas.
export const respostasValidas = (r: unknown): r is Respostas =>
  typeof r === "object" && r !== null && !Array.isArray(r) && Object.keys(r).length <= MAX_PERGUNTAS &&
  Object.entries(r).every(([id, v]) => Object.hasOwn(PERGUNTAS, id) && ["sim", "nao", "nao_sei"].includes(v));

// Formato do CSV de casos reais: "S25=nao,S33=sim"; vazio = sem perguntas ou puladas.
export function lerRespostas(t: string): Respostas {
  const r = Object.fromEntries(t.split(",").filter(Boolean).map((p) => p.split("=")));
  if (!respostasValidas(r)) throw new Error(`Respostas inválidas: ${t}`);
  return r;
}

const FALA = { sim: "sim", nao: "não", nao_sei: "não sei" };
// Relato + respostas, para a síntese não contradizer o que o usuário já respondeu.
export const comRespostas = (relato: string, r: Respostas) =>
  Object.keys(r).length ? `${relato}\nPerguntas respondidas pelo usuário:\n${Object.entries(r).map(([id, v]) => `- ${PERGUNTAS[id]} ${FALA[v]}`).join("\n")}` : relato;

type Suspeita = { id: string; score: number };

export const ehVago = (causas: Suspeita[]) => causas.length > 1 && causas[0].score < VAGO;

// Aplica os "não": cada aresta INDICA de um sintoma negado baixa o score da causa. Guarda o motivo em `contra` e reordena.
export type Contra = { causa: string; sintoma: string; prob: number };
export function rebaixar<T extends Suspeita>(causas: T[], negados: Contra[]): (T & { contra?: { sintoma: string; fator: number }[] })[] {
  return causas.map((c) => {
    const contra = negados.filter((n) => n.causa === c.id).map(({ sintoma, prob }) => ({ sintoma, fator: 1 - PESO_NAO * prob }));
    return contra.length ? { ...c, contra, score: contra.reduce((s, n) => s * n.fator, c.score) } : c;
  }).sort((a, b) => b.score - a.score || a.id.localeCompare(b.id));
}
export const CYPHER_NAO = `MATCH (s:Sintoma)-[i:INDICA]->(c:Causa) WHERE s.id IN $negados
RETURN c.id AS causa, s.nome AS sintoma, i.prob AS prob`;

// Primeiro entram as perguntas que resgatam causas: um "sim" levaria ao top 3 uma suspeita que hoje está fora dele.
// Escolha gulosa pela soma dos scores das causas resgatadas, sem contar duas vezes a mesma causa.
// Se sobrar vaga, ela vai para a pergunta que mais separa as suspeitas (valor abaixo).
const TOPO = 3, PROB_MINIMA = 0.3; // aresta mais fraca que isso não justifica uma pergunta
// Valor de uma pergunta = quanto a resposta mudaria, em média, a distribuição das causas (divergência KL do "sim" e do "não",
// cada uma ponderada pela sua chance). Zero quando o sintoma aponta igualmente para todas as suspeitas.
export function escolher(ids: string[], causas: Suspeita[], arestas: Aresta[]): Pergunta[] {
  const soma = causas.reduce((a, c) => a + c.score, 0);
  const parte = new Map(causas.map((c) => [c.id, c.score / soma]));
  const semSistema = ids.some((id) => SEM_SISTEMA.includes(id));
  const porSintoma = new Map<string, Aresta[]>();
  for (const a of arestas) {
    if (!PERGUNTAS[a.id] || ids.includes(a.id) || !parte.has(a.causa)) continue;
    if ((semSistema && EXIGE_SISTEMA.has(a.id)) || (ids.includes("S01") && EXIGE_ENERGIA.has(a.id))) continue;
    porSintoma.set(a.id, [...(porSintoma.get(a.id) ?? []), a]);
  }
  const candidatos = [...porSintoma].map(([id, as]) => {
    const peso = (a: Aresta) => parte.get(a.causa)! * a.prob;
    const sim = as.reduce((t, a) => t + peso(a), 0);
    const probs = causas.map((c) => ({ p: parte.get(c.id)!, nao: 1 - PESO_NAO * (as.find((a) => a.causa === c.id)?.prob ?? 0) }));
    const z = probs.reduce((t, { p, nao }) => t + p * nao, 0);
    const ganhoSim = as.reduce((t, a) => t + (a.prob ? peso(a) * Math.log(a.prob / sim) : 0), 0);
    const ganhoNao = probs.reduce((t, { p, nao }) => t + ((p * nao) / z) * Math.log(nao / z), 0);
    return {
      id, valor: ganhoSim + (1 - sim) * ganhoNao,
      alvo: as.reduce((m, a) => (peso(a) > peso(m) ? a : m)).causa,
    };
  }).sort((a, b) => b.valor - a.valor || a.id.localeCompare(b.id));

  const ordem = [...causas].sort((a, b) => b.score - a.score || a.id.localeCompare(b.id));
  const corte = ordem[TOPO - 1]?.score ?? 0;
  const fora = new Map(ordem.slice(TOPO).map((c) => [c.id, c.score]));
  const resgata = (id: string) => porSintoma.get(id)!.filter((a) => a.prob >= PROB_MINIMA && fora.has(a.causa) && 1 - (1 - fora.get(a.causa)!) * (1 - a.prob) > corte);
  const ganho = (id: string) => resgata(id).reduce((t, a) => t + fora.get(a.causa)!, 0);
  const escolhidas: typeof candidatos = [];
  while (escolhidas.length < MAX_PERGUNTAS) {
    const melhor = candidatos.filter((c) => !escolhidas.includes(c)).reduce<(typeof candidatos)[number] | null>((m, c) => (ganho(c.id) > (m ? ganho(m.id) : 0) ? c : m), null);
    if (!melhor) break;
    escolhidas.push(melhor);
    for (const a of resgata(melhor.id)) fora.delete(a.causa);
  }
  // Uma pergunta por causa-alvo, para a segunda não repetir a primeira.
  const alvos = new Set(escolhidas.map((c) => c.alvo));
  const resto = candidatos.filter((c) => !escolhidas.includes(c) && !alvos.has(c.alvo) && alvos.add(c.alvo));
  return [...escolhidas, ...resto].slice(0, MAX_PERGUNTAS).map(({ id }) => ({ id, texto: PERGUNTAS[id] }));
}

export const CYPHER_PERGUNTAS = `MATCH (s:Sintoma)-[i:INDICA]->(c:Causa) WHERE c.id IN $causas AND NOT s.id IN $ids
RETURN s.id AS id, c.id AS causa, i.prob AS prob`;

export async function perguntar(ids: string[], causas: Suspeita[]): Promise<Pergunta[]> {
  if (!ehVago(causas)) return [];
  return escolher(ids, causas, await run<Aresta>(CYPHER_PERGUNTAS, { ids, causas: causas.map((c) => c.id) }));
}
