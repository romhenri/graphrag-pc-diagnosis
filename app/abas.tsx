"use client";
// Abas extras do resultado: Grafo (subgrafo acionado), Soluções (tabela ordenável) e Arquitetura (componentes + fluxo real).
import { linhas } from "@/lib/linhas";
import { useVozChat } from "./voz-chat";
import { useEffect, useRef, useState, type RefObject } from "react";
import type { Causa } from "@/lib/graphrag";
import { COMPONENTES, calor } from "./pc";
import { CUSTO, DIFIC, Card, Chip, Codigo, pct, type PassoChat, type Resultado } from "./ui";

const corta = (t: string, n: number) => (t.length > n ? t.slice(0, n - 1) + "…" : t);

/* ───────────── Grafo: Sintoma -[INDICA p]-> Causa -[AFETA]-> Componente ───────────── */
export function Grafo({ res }: { res: Resultado }) {
  const W = 210, H = 54, GAP = 72, X = [20, 345, 670], TOPO = 40;
  const comps = [...new Set(res.causas.map((c) => c.componenteId))];
  const n = Math.max(res.sintomas.length, res.causas.length, comps.length, 1);
  const altura = TOPO + n * GAP + 10;
  const y = (i: number, total: number) => TOPO + ((n - total) * GAP) / 2 + i * GAP;
  const ySint = Object.fromEntries(res.sintomas.map((s, i) => [s.nome, y(i, res.sintomas.length)]));
  const yComp = Object.fromEntries(comps.map((c, i) => [c, y(i, comps.length)]));
  // Para cada sintoma, as causas que ele alcança (na ordem do ranking): define onde cada aresta sai do nó.
  const saidasPor: Record<string, string[]> = {};
  for (const c of res.causas) for (const e of c.evidencias) (saidasPor[e.sintoma] ??= []).push(c.id);
  const curva = (x1: number, y1: number, x2: number, y2: number) =>
    `M${x1} ${y1} C ${(x1 + x2) / 2} ${y1}, ${(x1 + x2) / 2} ${y2}, ${x2} ${y2}`;

  return (
    <Card titulo="Subgrafo acionado">
      <p className="mb-4 text-sm text-stone-600">
        {res.modelo === "Mocked" ? "Sintomas, causas e componentes deste exemplo." : `Os nós e arestas que o percurso Cypher tocou nesta consulta (top ${res.causas.length} causas).`}
        A espessura e a cor de cada aresta <span className="font-mono">INDICA</span> são proporcionais à probabilidade.
      </p>
      <svg viewBox={`0 0 900 ${altura}`} role="img" aria-label="Subgrafo acionado" className="h-auto w-full">
        {["Sintoma", "Causa", "Componente"].map((t, i) => (
          <text key={t} x={X[i] + W / 2} y={18} textAnchor="middle" fontSize={12} fontWeight={600} fill="#78716c">{t.toUpperCase()}</text>
        ))}

        {/* Arestas INDICA (espessura = prob). As pontas se distribuem pela altura de cada nó para não se sobreporem. */}
        {res.causas.map((c, ci) => {
          const yc = y(ci, res.causas.length);
          const k = c.evidencias.length;
          return c.evidencias.map((e, ei) => {
            const ys = ySint[e.sintoma];
            if (ys == null) return null;
            const saidas = saidasPor[e.sintoma];
            const y1 = ys + (H * (saidas.indexOf(c.id) + 1)) / (saidas.length + 1);
            const y2 = yc + (H * (ei + 1)) / (k + 1);
            const x1 = X[0] + W, x2 = X[1];
            return (
              <g key={`${c.id}-${e.sintoma}`}>
                <path d={curva(x1, y1, x2 - 26, y2)} fill="none" stroke={calor(e.prob)} strokeWidth={1 + e.prob * 9} strokeOpacity={0.85}>
                  <title>{`(${e.sintoma}) -[INDICA ${e.prob}]→ (${c.id})`}</title>
                </path>
                <path d={`M${x2 - 26} ${y2} H${x2}`} stroke={calor(e.prob)} strokeWidth={1 + e.prob * 9} strokeOpacity={0.85} />
                <text x={x2 - 30} y={y2 + 3} fontSize={9} fontFamily="monospace" fill="#57534e" textAnchor="end">{e.prob}</text>
              </g>
            );
          });
        })}

        {/* Arestas AFETA */}
        {res.causas.map((c, ci) => (
          <path key={c.id} d={curva(X[1] + W, y(ci, res.causas.length) + H / 2, X[2], yComp[c.componenteId] + H / 2)}
            fill="none" stroke="#a8a29e" strokeWidth={1.2} strokeDasharray="4 3" />
        ))}
        <text x={(X[1] + W + X[2]) / 2} y={altura - 4} textAnchor="middle" fontSize={10} fill="#78716c">AFETA</text>
        <text x={(X[0] + W + X[1]) / 2} y={altura - 4} textAnchor="middle" fontSize={10} fill="#78716c">INDICA (espessura = prob)</text>

        {/* Nós */}
        {res.sintomas.map((s) => (
          <g key={s.id}>
            <rect x={X[0]} y={ySint[s.nome]} width={W} height={H} rx={8} fill="#fef3c7" stroke="#d97706" />
            <text x={X[0] + 10} y={ySint[s.nome] + 32} fontSize={12} fill="#78350f">
              <tspan fontFamily="monospace" fontSize={10}>{s.id} </tspan>{corta(s.nome, 24)}
            </text>
            <title>{`${s.id} ${s.nome}: ${s.descricao}`}</title>
          </g>
        ))}
        {res.causas.map((c, ci) => {
          const yc = y(ci, res.causas.length);
          const branco = c.score > 0.6;
          return (
            <g key={c.id}>
              <rect x={X[1]} y={yc} width={W} height={H} rx={8} fill={calor(c.score)} stroke="#b91c1c" strokeWidth={c.score >= 0.5 ? 2 : 1} />
              <text x={X[1] + 10} y={yc + 22} fontSize={10} fontFamily="monospace" fill={branco ? "white" : "#1c1b19"}>{c.id} · {pct(c.score)}</text>
              <text x={X[1] + 10} y={yc + 40} fontSize={11.5} fill={branco ? "white" : "#1c1b19"}>{corta(c.nome, 30)}</text>
              <title>{`${c.id} ${c.nome}: score ${c.score.toFixed(2)}`}</title>
            </g>
          );
        })}
        {comps.map((id) => (
          <g key={id}>
            <rect x={X[2]} y={yComp[id]} width={W} height={H} rx={8} fill="white" stroke={calor(res.componentes[id])} strokeWidth={3} />
            <text x={X[2] + 10} y={yComp[id] + 32} fontSize={12} fill="#1c1b19">{COMPONENTES[id]}</text>
            <text x={X[2] + W - 10} y={yComp[id] + 32} fontSize={11} textAnchor="end" fontFamily="monospace" fill="#78716c">{pct(res.componentes[id] ?? 0)}</text>
          </g>
        ))}
      </svg>
    </Card>
  );
}

/* ───────────── Soluções: tabela ordenável ───────────── */
type Linha = { solucao: string; causa: Causa; custo: number; dificuldade: number };
const COLUNAS: { chave: "solucao" | "score" | "custo" | "dificuldade"; titulo: string }[] = [
  { chave: "solucao", titulo: "Solução" },
  { chave: "score", titulo: "Score da causa" },
  { chave: "custo", titulo: "Custo" },
  { chave: "dificuldade", titulo: "Dificuldade" },
];

export function Solucoes({ res }: { res: Resultado }) {
  const [ordem, setOrdem] = useState<{ chave: (typeof COLUNAS)[number]["chave"]; asc: boolean }>({ chave: "score", asc: false });
  const linhas: Linha[] = res.causas.flatMap((c) => c.solucoes.map((s) => ({ solucao: s.nome, causa: c, custo: s.custo, dificuldade: s.dificuldade })));
  const valor = (l: Linha) => (ordem.chave === "score" ? l.causa.score : ordem.chave === "solucao" ? l.solucao : l[ordem.chave]);
  linhas.sort((a, b) => {
    const va = valor(a), vb = valor(b);
    const d = typeof va === "string" ? va.localeCompare(vb as string) : (va as number) - (vb as number);
    return ordem.asc ? d : -d;
  });

  return (
    <Card titulo={`Todas as soluções (${linhas.length})`}>
      <div className="overflow-x-auto">
        <table className="w-full text-left text-sm">
          <thead>
            <tr className="border-b border-stone-200 text-xs uppercase tracking-wide text-stone-500">
              {COLUNAS.map(({ chave, titulo }) => (
                <th key={chave} className="py-2 pr-4 font-semibold"
                  aria-sort={ordem.chave === chave ? (ordem.asc ? "ascending" : "descending") : "none"}>
                  <button className="flex items-center gap-1 hover:text-stone-900"
                    onClick={() => setOrdem((o) => ({ chave, asc: o.chave === chave ? !o.asc : chave !== "score" }))}>
                    {titulo}<span className="w-3 text-stone-900">{ordem.chave === chave ? (ordem.asc ? "▲" : "▼") : ""}</span>
                  </button>
                </th>
              ))}
              <th className="py-2 font-semibold">Causa</th>
            </tr>
          </thead>
          <tbody>
            {linhas.map((l) => (
              <tr key={`${l.causa.id}-${l.solucao}`} className="border-b border-stone-100 last:border-0">
                <td className="py-2.5 pr-4 font-medium">{l.solucao}</td>
                <td className="py-2.5 pr-4">
                  <span className="rounded px-2 py-0.5 font-mono text-xs font-bold"
                    style={{ background: calor(l.causa.score), color: l.causa.score > 0.6 ? "white" : "#1c1b19" }}>{pct(l.causa.score)}</span>
                </td>
                <td className="py-2.5 pr-4"><Chip className={CUSTO[l.custo].c}>{CUSTO[l.custo].t}</Chip></td>
                <td className="py-2.5 pr-4"><Chip className="bg-stone-100 text-stone-700">{DIFIC[l.dificuldade]}</Chip></td>
                <td className="py-2.5 text-stone-600"><span className="font-mono text-xs text-stone-500">{l.causa.id}</span> {l.causa.nome}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p className="mt-3 text-xs text-stone-500">Clique no título de uma coluna para ordenar; clique de novo para inverter.</p>
    </Card>
  );
}

/* ───────────── Arquitetura: componentes do sistema + fluxo real desta consulta ───────────── */
const NOS: Record<string, { x: number; y: number; titulo: string; sub: string; offline?: boolean }> = {
  navegador: { x: 100, y: 180, titulo: "Navegador", sub: "Next.js · React" },
  api: { x: 320, y: 180, titulo: "API", sub: "/api/diagnose (NDJSON)" },
  pipeline: { x: 550, y: 180, titulo: "Pipeline GraphRAG", sub: "lib/graphrag.ts" },
  llm: { x: 800, y: 70, titulo: "LLM", sub: "OpenRouter" },
  memgraph: { x: 800, y: 290, titulo: "Knowledge Graph", sub: "Memgraph · Bolt :7687" },
  chatapi: { x: 320, y: 400, titulo: "API do chat", sub: "/api/chat (NDJSON)" },
  llmchat: { x: 100, y: 400, titulo: "LLM do chat", sub: "OpenRouter" },
  dados: { x: 550, y: 510, titulo: "Base curada", sub: "data/*.csv → load.ts", offline: true },
  lab: { x: 800, y: 510, titulo: "Memgraph Lab", sub: "localhost:3001", offline: true },
};
const LIGACOES: [string, string, boolean?][] = [
  ["navegador", "api"], ["api", "pipeline"], ["pipeline", "llm"], ["pipeline", "memgraph"],
  ["navegador", "chatapi"], ["chatapi", "memgraph"], ["chatapi", "llmchat"],
  ["dados", "memgraph", true], ["lab", "memgraph", true],
];
// Papel de cada LLM: aparece na lista de passos para deixar claro que são usos diferentes.
const PAPEL: Record<string, string> = { llm: "extração de sintomas + síntese (JSON, temperatura 0)", llmchat: "conversa com o usuário (texto livre)" };
const BW = 170, BH = 60;

// Ponto na borda do retângulo do nó, na direção de (dx, dy).
function borda(c: { x: number; y: number }, dx: number, dy: number) {
  const t = Math.min(BW / 2 / Math.abs(dx || 1e-9), BH / 2 / Math.abs(dy || 1e-9));
  return { x: c.x + dx * t, y: c.y + dy * t };
}

export function Arquitetura({ res, fluxoChat }: { res: Resultado; fluxoChat: PassoChat[][] }) {
  const [sel, setSel] = useState(res.fluxo.find((t) => t.para === "llm")?.n ?? 1);
  const [copiado, setCopiado] = useState(false);
  // Os dois últimos passos têm o conteúdo que só o navegador conhece: o stream cru e o resultado que veio nele.
  const linhas = res.stream ?? [];
  const fluxo = res.fluxo.map((t) =>
    t.para === "navegador" && t.de === "api"
      ? { ...t, conteudo: linhas.map((x) => `// +${(x.t / 1000).toFixed(3)} s · ${x.linha.length} bytes\n${x.linha}`).join("\n\n") }
      : t.de === "pipeline" && t.para === "api"
        ? { ...t, conteudo: JSON.stringify(JSON.parse(linhas.at(-1)?.linha ?? "{}"), null, 2) }
        : t)
    .map((t) => ({ ...t, grupo: "Diagnóstico" }))
    // Cada pergunta do chat vira um grupo de passos, numerado em sequência ao diagnóstico; t é relativo ao início daquela pergunta.
    .concat(fluxoChat.flatMap((g, gi) => g.map((t) => ({ ...t, grupo: `Chat · pergunta ${gi + 1}` }))).map((t, i) => ({ ...t, n: res.fluxo.length + i + 1 })));
  const atual = fluxo.find((t) => t.n === sel)!;
  const copiar = (texto: string) => navigator.clipboard.writeText(texto).then(() => { setCopiado(true); setTimeout(() => setCopiado(false), 1500); });
  const nos: typeof NOS = { ...NOS, llm: { ...NOS.llm, titulo: "LLM do pipeline", sub: res.modelo }, llmchat: { ...NOS.llmchat, sub: res.modeloChat } };

  return (
    <div className="flex flex-col gap-6">
      <Card titulo="Mapa da arquitetura">
        <p className="mb-3 text-sm text-stone-600">
          Cada seta é uma mensagem desta consulta, numerada na ordem em que aconteceu; as perguntas feitas na aba Chat entram em seguida. Clique numa seta ou num passo da lista para ver o conteúdo real.
          Linhas tracejadas são offline (carga do grafo e visualização).
        </p>
        <svg viewBox="0 0 900 560" role="img" aria-label="Mapa da arquitetura do sistema" className="h-auto w-full">
          <defs>
            {["#a8a29e", "#d97757"].map((cor) => (
              <marker key={cor} id={`seta-${cor.slice(1)}`} viewBox="0 0 10 10" refX="9" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse">
                <path d="M0 0 L10 5 L0 10 z" fill={cor} />
              </marker>
            ))}
          </defs>

          {LIGACOES.map(([a, b, offline]) => {
            const A = nos[a], B = nos[b];
            const L = Math.hypot(B.x - A.x, B.y - A.y), dx = (B.x - A.x) / L, dy = (B.y - A.y) / L;
            const nx = -dy * 6, ny = dx * 6; // deslocamento perpendicular: uma linha por sentido
            if (offline) {
              const p1 = borda(A, dx, dy), p2 = borda(B, -dx, -dy);
              return <line key={a + b} x1={p1.x} y1={p1.y} x2={p2.x} y2={p2.y} stroke="#a8a29e" strokeDasharray="5 4" markerEnd="url(#seta-a8a29e)" />;
            }
            return [[a, b, 1], [b, a, -1]].map(([de, para, sentido]) => {
              const passos = fluxo.filter((t) => t.de === de && t.para === para);
              const ativo = atual.de === de && atual.para === para;
              const s = sentido as number;
              const p1 = borda(A, dx, dy), p2 = borda(B, -dx, -dy);
              const o = { x: nx * s, y: ny * s };
              const [ini, fim] = s === 1 ? [p1, p2] : [p2, p1];
              const cor = ativo ? "#d97757" : "#a8a29e";
              const mx = (ini.x + fim.x) / 2 + o.x * 2.6, my = (ini.y + fim.y) / 2 + o.y * 2.6;
              return (
                <g key={`${de}-${para}`} className={passos.length ? "cursor-pointer" : ""} onClick={() => passos.length && setSel(passos[0].n)}>
                  <line x1={ini.x + o.x} y1={ini.y + o.y} x2={fim.x + o.x} y2={fim.y + o.y} stroke="transparent" strokeWidth={14} />
                  <line x1={ini.x + o.x} y1={ini.y + o.y} x2={fim.x + o.x} y2={fim.y + o.y}
                    stroke={cor} strokeWidth={ativo ? 2.5 : 1.5} markerEnd={`url(#seta-${cor.slice(1)})`} />
                  {passos.length > 0 && (
                    <text x={mx} y={my + 4} textAnchor="middle" fontSize={11} fontFamily="monospace" fontWeight={ativo ? 700 : 400} fill={ativo ? "#c2410c" : "#78716c"}>
                      {passos.length > 4 ? `${passos.slice(0, 3).map((p) => p.n).join(", ")} +${passos.length - 3}` : passos.map((p) => p.n).join(", ")}
                    </text>
                  )}
                </g>
              );
            });
          })}

          {Object.entries(nos).map(([id, n]) => {
            const envolvido = atual.de === id || atual.para === id;
            return (
              <g key={id}>
                <rect x={n.x - BW / 2} y={n.y - BH / 2} width={BW} height={BH} rx={10} fill="white"
                  stroke={envolvido ? "#d97757" : "#a8a29e"} strokeWidth={envolvido ? 2.5 : 1.2} strokeDasharray={n.offline ? "5 4" : undefined} />
                <text x={n.x} y={n.y - 3} textAnchor="middle" fontSize={13} fontWeight={600} fill="#1c1b19">{n.titulo}</text>
                <text x={n.x} y={n.y + 15} textAnchor="middle" fontSize={9.5} fontFamily="monospace" fill="#78716c">{corta(n.sub, 28)}</text>
              </g>
            );
          })}
        </svg>
      </Card>

      <div className="grid gap-6 lg:grid-cols-[320px_minmax(0,1fr)]">
        <Card titulo="Fluxo desta consulta">
          <ol className="flex flex-col gap-1">
            {fluxo.map((t, i) => (
              <li key={t.n}>
                {t.grupo !== fluxo[i - 1]?.grupo && (
                  <p className={`mb-1 text-xs font-semibold uppercase tracking-wide text-stone-500 ${i ? "mt-3 border-t border-stone-100 pt-3" : ""}`}>{t.grupo}</p>
                )}
                <button onClick={() => setSel(t.n)}
                  className={`w-full rounded-lg px-2 py-1.5 text-left text-sm ${t.n === sel ? "bg-orange-50 text-orange-900 ring-1 ring-orange-300" : "hover:bg-stone-50"}`}>
                  <span className="font-mono text-xs text-stone-500">{t.n}.</span>{" "}
                  <span className="font-mono text-xs">{nos[t.de].titulo} → {nos[t.para].titulo}</span>
                  <span className="block text-stone-700">{t.rotulo}</span>
                  {PAPEL[t.para] && <span className="block text-xs text-stone-500">Papel: {PAPEL[t.para]}</span>}
                </button>
              </li>
            ))}
          </ol>
        </Card>
        <Card titulo={`Passo ${atual.n}: ${nos[atual.de].titulo} → ${nos[atual.para].titulo}`}>
          <div className="mb-3 flex items-center justify-between gap-3">
            <p className="font-medium">{atual.rotulo}</p>
            <span className="shrink-0 font-mono text-xs text-stone-500">+{(atual.t / 1000).toFixed(3)} s · {atual.conteudo.length.toLocaleString("pt-BR")} caracteres</span>
          </div>
          <div className="max-h-[40rem] overflow-y-auto"><Codigo texto={atual.conteudo} quebrar /></div>
          <div className="mt-3 flex gap-2">
            <button onClick={() => copiar(atual.conteudo)} className="rounded-lg border border-stone-200 px-3 py-1.5 text-xs font-medium hover:bg-stone-50">
              {copiado ? "Copiado ✓" : "Copiar passo"}
            </button>
            <button onClick={() => copiar(fluxo.map((t) => `### ${t.n}. [${t.grupo}] ${t.de} → ${t.para} (+${t.t} ms): ${t.rotulo}\n${t.conteudo}`).join("\n\n"))}
              className="rounded-lg border border-stone-200 px-3 py-1.5 text-xs font-medium hover:bg-stone-50">Copiar debug completo</button>
          </div>
        </Card>
      </div>
    </div>
  );
}

/* ───────────── Chat: conversa com o mascote (Mouseilton, o rato robô) sobre este diagnóstico ───────────── */
type Msg = { role: "user" | "assistant"; content: string };

export function Chat({ res, pergunta, onFluxo, vozAtiva, visivel, playerResumo }: { vozAtiva: boolean; visivel: boolean; playerResumo: RefObject<HTMLAudioElement | null>; res: Resultado; pergunta: string; onFluxo: (f: PassoChat[]) => void }) {
  const top = res.causas[0];
  const inicial: Msg = {
    role: "assistant",
    content: top
      ? `Oi, eu sou o Mouseilton! Pelo seu relato, reconheci ${res.sintomas.length} sintoma(s) e a causa mais provável é ${top.id}, ${top.nome.toLowerCase()} (${pct(top.score)}).`
      : "Oi, eu sou o Mouseilton! Não reconheci sintomas do catálogo no seu relato. Tente descrever o defeito de outro jeito numa nova consulta.",
  };
  const [msgs, setMsgs] = useState<Msg[]>([inicial]);
  const [texto, setTexto] = useState("");
  const [etapa, setEtapa] = useState<"aguardando" | "escrevendo" | "audio" | null>(null);
  const enviando = etapa !== null;
  const envio = useRef<AbortController | null>(null);
  const campo = useRef<HTMLFormElement>(null);
  const acompanhar = useRef(true);
  useEffect(() => {
    const aoRolar = () => {
      if (campo.current?.offsetHeight) acompanhar.current = campo.current.getBoundingClientRect().bottom <= window.innerHeight + 80;
    };
    window.addEventListener("scroll", aoRolar, { passive: true });
    return () => {
      window.removeEventListener("scroll", aoRolar);
      envio.current?.abort();
    };
  }, []);
  useEffect(() => {
    if (visivel && acompanhar.current && msgs.length > 1)
      campo.current?.scrollIntoView({ block: "nearest" });
  }, [msgs, visivel, etapa]);
  const [erro, setErro] = useState("");
  const voz = useVozChat(vozAtiva && visivel, playerResumo, enviar, setErro);
  async function enviar(t = texto, signal?: AbortSignal, audio?: (pcm?: string) => void) {
    if (!t.trim() || envio.current || enviando) return;
    acompanhar.current = true;
    const controle = new AbortController();
    envio.current = controle;
    const cancelar = signal ? AbortSignal.any([signal, controle.signal]) : controle.signal;
    const nova = [...msgs, { role: "user" as const, content: t.trim() }];
    setMsgs(nova);
    if (!signal) setTexto("");
    setErro("");
    setEtapa("aguardando");
    try {
      const r = await fetch("/api/chat", {
        method: "POST", signal: cancelar,
        headers: { "Content-Type": "application/json", Accept: "application/x-ndjson" },
        // A saudação inicial é local; o servidor só recebe a conversa a partir da 1ª pergunta.
        body: JSON.stringify({ pergunta, voz: !!signal, sintomas: res.sintomas.map((s) => s.id), respostas: res.respostas, mensagens: nova.slice(1).slice(-30) }),
      });
      if (!r.ok) throw new Error((await r.json()).erro);
      if (!r.body) throw new Error("Resposta vazia do servidor.");
      let resposta = "";
      let completo = false;
      for await (const linha of linhas(r.body)) {
        if (cancelar.aborted) return;
        const evento = JSON.parse(linha);
        if (evento.erro) throw new Error(evento.erro);
        if (evento.delta) {
          if (!resposta) {
            setEtapa("escrevendo");
            audio?.();
          }
          resposta += evento.delta;
          setMsgs([...nova, { role: "assistant", content: resposta }]);
        }
        if (evento.pcm) audio?.(evento.pcm);
        if (evento.fluxo) {
          completo = true;
          if (signal) setEtapa("audio");
          onFluxo(evento.fluxo);
        }
      }
      if (!completo) throw new Error("A transmissão foi interrompida.");
      return true;
    } catch (e) {
      if (!cancelar.aborted) setErro(e instanceof Error && e.message ? e.message : "Falha de conexão com o servidor.");
    } finally {
      envio.current = null;
      setEtapa(null);
    }
  }

  return (
    <Card className="flex flex-col">
      <div className="mb-6 flex flex-wrap items-center gap-3 border-b border-stone-100 pb-4">
        {/* Versão favicon do mascote: o desenho completo já aparece no cabeçalho da página */}
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src="/icon.svg" alt="" width={40} height={40} className="shrink-0" />
        <div className="min-w-36 flex-1">
          <p className="font-semibold">Mouseilton</p>
          <p className="text-xs text-stone-500">Responde com o subgrafo desta consulta ({res.causas.map((c) => c.id).join(", ") || "vazio"}) + conhecimento próprio</p>
        </div>
        {vozAtiva && <button type="button" aria-label="Modo de voz" aria-pressed={voz.ativo} onClick={voz.alternar}
          disabled={enviando && !voz.ativo} title={voz.ativo ? "Encerrar modo de voz" : "Conversar por voz com o Mouseilton"}
          className={`flex min-h-11 items-center gap-2 rounded-full px-4 text-sm font-medium disabled:opacity-50 ${voz.ativo ? "bg-emerald-800 text-white" : "bg-stone-100 text-stone-800 hover:bg-stone-200"}`}>
          <svg aria-hidden="true" width="18" height="18" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="2" strokeLinecap="round" fill="none">
            {voz.ativo ? <rect x="5" y="5" width="14" height="14" rx="2" fill="currentColor" /> : <path d="M3 10v4m4-8v12m5-15v18m5-14v10m4-7v4" />}
          </svg>
          <span role="status">{voz.fase || "Modo de voz"}</span>
        </button>}
      </div>

      <div className="flex flex-col gap-5" aria-live="polite" aria-busy={etapa === "escrevendo"}>
        {msgs.map((m, i) =>
          m.role === "assistant" ? (
            <p key={i} className="whitespace-pre-wrap text-[15px] leading-relaxed text-stone-800">
              {/* O modelo às vezes usa **negrito** mesmo instruído a não usar: renderiza em vez de mostrar os asteriscos */}
              {m.content.split(/\*\*(.+?)\*\*/g).map((t, k) => (k % 2 ? <strong key={k}>{t}</strong> : t))}
              {etapa === "escrevendo" && i === msgs.length - 1 && <span aria-hidden="true" className="ml-1 inline-block h-4 w-0.5 align-middle bg-emerald-700" />}
            </p>
          ) : (
            <p key={i} className="ml-auto max-w-[80%] whitespace-pre-wrap rounded-3xl bg-stone-200/70 px-4 py-2.5 text-[15px] leading-relaxed">{m.content}</p>
          ))}
        {etapa === "aguardando" && (
          <div role="status" className="flex min-h-6 items-center gap-2 text-sm text-stone-500">
            <span aria-hidden="true" className="flex gap-1">
              {[0, 1, 2].map((n) => <span key={n} className="size-1.5 rounded-full bg-emerald-700 motion-safe:animate-bounce" style={{ animationDelay: `${n * 120}ms` }} />)}
            </span>
            Preparando resposta…
          </div>
        )}
        {erro && <p className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-800">{erro}</p>}
      </div>

      <form ref={campo} onSubmit={(e) => { e.preventDefault(); enviar(); }}
        className="mt-8 flex items-center gap-2 rounded-3xl border border-stone-300 bg-white py-2 pl-5 pr-2 focus-within:border-stone-500">
        <input disabled={voz.ativo} value={texto} onChange={(e) => setTexto(e.target.value)} maxLength={2000} aria-label="Pergunta para o Mouseilton"
          placeholder="Pergunte sobre as causas, testes ou soluções" className="min-w-0 flex-1 bg-transparent text-[15px] outline-none" />
        {enviando && !voz.ativo ? (
          <button type="button" key="parar" onClick={() => envio.current?.abort()} aria-label="Parar resposta" title="Parar resposta"
            className="grid size-9 shrink-0 place-items-center rounded-full bg-stone-900">
            <span className="size-3 rounded-sm bg-white" />
          </button>
        ) : <button type="submit" disabled={voz.ativo || !texto.trim()} aria-label="Enviar"
          className="flex h-9 w-9 items-center justify-center rounded-full bg-stone-900 text-white disabled:bg-stone-300">↑</button>}
      </form>
    </Card>
  );
}
