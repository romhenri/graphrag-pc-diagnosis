"use client";
// Desenho em camadas do grafo, centrado nas causas: sintomas à esquerda (INDICA) e, à direita, uma camada escolhida
// entre componentes (AFETA), testes (CONFIRMADA_POR), soluções (RESOLVIDA_POR) e fontes (BASEADO_EM).
// O nó clicado e seus vizinhos ficam em destaque; o painel mostra os detalhes.
import { useState } from "react";
import { calor } from "../pc";
import { CUSTO, DIFIC, Card, Chip } from "../ui";

export type Dados = {
  sintomas: { id: string; nome: string; descricao: string }[];
  causas: {
    id: string; nome: string; alerta: string; comp: string;
    testes: { nome: string; como: string }[];
    solucoes: { nome: string; custo: number; dificuldade: number }[];
    fonte: { id: string; titulo: string; url: string };
  }[];
  componentes: { id: string; nome: string; pai: string | null }[];
  indica: { s: string; c: string; p: number }[];
  testes: { id: string; nome: string; como: string; fonte: string; causas: string[] }[];
  solucoes: { id: string; nome: string; fonte: string; causas: { c: string; custo: number; dificuldade: number }[] }[];
  fontes: { id: string; titulo: string; url: string }[];
};

type Camada = "componentes" | "testes" | "solucoes" | "fontes";
const CAMADAS: { id: Camada; titulo: string; relacao: string; estilo: { fill: string; stroke: string; text: string } }[] = [
  { id: "componentes", titulo: "Componentes", relacao: "AFETA", estilo: { fill: "#e7e5e4", stroke: "#78716c", text: "#1c1b19" } },
  { id: "testes", titulo: "Testes", relacao: "CONFIRMADA_POR", estilo: { fill: "#e0f2fe", stroke: "#0284c7", text: "#0c4a6e" } },
  { id: "solucoes", titulo: "Soluções", relacao: "RESOLVIDA_POR", estilo: { fill: "#dcfce7", stroke: "#16a34a", text: "#14532d" } },
  { id: "fontes", titulo: "Fontes", relacao: "BASEADO_EM", estilo: { fill: "white", stroke: "#78716c", text: "#44403c" } },
];

const W = 1000, PASSO = 27, TOPO = 44, NH = 21;
const COL = { s: { x: 10, w: 250 }, c: { x: 390, w: 270 }, d: { x: 770, w: 220 } };
const corta = (t: string, n: number) => (t.length > n ? t.slice(0, n - 1) + "…" : t);
const curva = (x1: number, y1: number, x2: number, y2: number) => `M${x1} ${y1} C ${(x1 + x2) / 2} ${y1}, ${(x1 + x2) / 2} ${y2}, ${x2} ${y2}`;
const Rotulo = ({ children }: { children: React.ReactNode }) => <p className="pt-2 text-xs font-semibold uppercase tracking-wide text-stone-500">{children}</p>;

export function GrafoInterativo({ dados }: { dados: Dados }) {
  const { sintomas, causas, componentes, indica, testes, solucoes, fontes } = dados;
  const [sel, setSel] = useState<string | null>(null);
  const [camada, setCamada] = useState<Camada>("componentes");
  const cfg = CAMADAS.find((c) => c.id === camada)!;

  // Camada da direita: nós e arestas a partir das causas. Em Fontes, a aresta é direta (Causa-BASEADO_EM->Fonte)
  // ou indireta, tracejada (um teste ou solução da causa se baseia na fonte).
  const nomeF = Object.fromEntries(fontes.map((f) => [f.id, f.titulo]));
  const { nos, arestas } = (() => {
    if (camada === "componentes")
      return { nos: componentes.map((k) => ({ id: k.id, nome: k.nome })), arestas: causas.map((c) => ({ c: c.id, alvo: c.comp, indireta: false })) };
    if (camada === "testes")
      return { nos: testes, arestas: testes.flatMap((t) => t.causas.map((c) => ({ c, alvo: t.id, indireta: false }))) };
    if (camada === "solucoes")
      return { nos: solucoes, arestas: solucoes.flatMap((x) => x.causas.map((k) => ({ c: k.c, alvo: x.id, indireta: false }))) };
    const diretas = causas.map((c) => ({ c: c.id, alvo: c.fonte.id, indireta: false }));
    const vistas = new Set(diretas.map((a) => a.c + a.alvo));
    const indiretas = [...testes.flatMap((t) => t.causas.map((c) => ({ c, alvo: t.fonte }))), ...solucoes.flatMap((x) => x.causas.map((k) => ({ c: k.c, alvo: x.fonte })))]
      .filter((a) => !vistas.has(a.c + a.alvo) && (vistas.add(a.c + a.alvo), true))
      .map((a) => ({ ...a, indireta: true }));
    return { nos: fontes.map((f) => ({ id: f.id, nome: f.titulo })), arestas: [...diretas, ...indiretas] };
  })();

  // Posições: sintomas e causas em linhas fixas; cada nó da direita perto da altura média das suas causas, sem sobrepor.
  const yS = new Map(sintomas.map((s, i) => [s.id, TOPO + i * PASSO]));
  const yC = new Map(causas.map((c, i) => [c.id, TOPO + i * PASSO]));
  const bari = (id: string) => {
    const ys = arestas.filter((a) => a.alvo === id).map((a) => yC.get(a.c)!);
    return ys.length ? ys.reduce((a, b) => a + b, 0) / ys.length : Infinity;
  };
  const yD = new Map<string, number>();
  let ultimo = TOPO - PASSO;
  for (const n of [...nos].sort((a, b) => bari(a.id) - bari(b.id))) {
    const b = bari(n.id);
    ultimo = Math.max(Number.isFinite(b) ? b : ultimo + PASSO, ultimo + PASSO);
    yD.set(n.id, ultimo);
  }
  const altura = Math.max(TOPO + Math.max(sintomas.length, causas.length) * PASSO, ultimo + PASSO);

  // Vizinhança do nó selecionado: sintoma ↔ causa ↔ nó da direita.
  const ativos = new Set<string>();
  if (sel) {
    ativos.add(sel);
    const cs = new Set<string>();
    if (yS.has(sel)) indica.filter((e) => e.s === sel).forEach((e) => cs.add(e.c));
    if (yC.has(sel)) cs.add(sel);
    if (yD.has(sel)) arestas.filter((a) => a.alvo === sel).forEach((a) => cs.add(a.c));
    cs.forEach((c) => ativos.add(c));
    if (!yS.has(sel)) indica.filter((e) => cs.has(e.c)).forEach((e) => ativos.add(e.s));
    if (!yD.has(sel)) arestas.filter((a) => cs.has(a.c)).forEach((a) => ativos.add(a.alvo));
  }
  const on = (...ids: string[]) => !sel || ids.every((id) => ativos.has(id));
  const alternar = (id: string) => setSel((s) => (s === id ? null : id));
  const ir = (c: Camada, id: string) => { setCamada(c); setSel(id); };
  const trocarCamada = (c: Camada) => { setCamada(c); setSel((s) => (s && (yS.has(s) || yC.has(s)) ? s : null)); };

  const no = (id: string, x: number, w: number, y: number, rotulo: React.ReactNode, estilo: { fill: string; stroke: string; text: string }, dica: string) => (
    <g key={id} onClick={() => alternar(id)} className="cursor-pointer" opacity={on(id) ? 1 : 0.18}>
      <rect x={x} y={y - NH / 2} width={w} height={NH} rx={6} fill={estilo.fill} stroke={estilo.stroke} strokeWidth={sel === id ? 2.5 : 1} />
      <text x={x + 8} y={y + 4} fontSize={11} fill={estilo.text}>{rotulo}</text>
      <title>{dica}</title>
    </g>
  );

  const nomeS = Object.fromEntries(sintomas.map((s) => [s.id, s.nome]));
  const nomeC = Object.fromEntries(causas.map((c) => [c.id, c.nome]));
  const nomeK = Object.fromEntries(componentes.map((k) => [k.id, k.nome]));
  const idTeste = Object.fromEntries(testes.map((t) => [t.nome, t.id]));
  const idSol = Object.fromEntries(solucoes.map((x) => [x.nome, x.id]));
  const sintoma = sintomas.find((s) => s.id === sel);
  const causa = causas.find((c) => c.id === sel);
  const comp = componentes.find((k) => k.id === sel);
  const teste = testes.find((t) => t.id === sel);
  const solucao = solucoes.find((x) => x.id === sel);
  const fonte = fontes.find((f) => f.id === sel);
  const listaCausas = (ids: string[]) => (
    <ul className="space-y-1">{ids.map((c) => <li key={c}><Link onClick={() => setSel(c)}><span className="font-mono text-xs text-stone-500">{c}</span> {nomeC[c]}</Link></li>)}</ul>
  );

  return (
    <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_300px]">
      <Card>
        <div role="tablist" aria-label="Camada da direita" className="mb-4 flex flex-wrap items-center gap-2 text-sm">
          <span className="text-stone-500">À direita:</span>
          {CAMADAS.map((c) => (
            <button key={c.id} role="tab" aria-selected={camada === c.id} onClick={() => trocarCamada(c.id)}
              className={`rounded-full border px-3 py-1 ${camada === c.id ? "border-stone-900 bg-stone-900 text-white" : "border-stone-200 hover:bg-stone-50"}`}>
              {c.titulo} <span className="opacity-60">{c.id === "componentes" ? componentes.length : c.id === "testes" ? testes.length : c.id === "solucoes" ? solucoes.length : fontes.length}</span>
            </button>
          ))}
        </div>
        <svg viewBox={`0 0 ${W} ${altura}`} role="img" aria-label="Grafo de conhecimento em camadas" className="h-auto w-full select-none">
          <text x={COL.s.x + COL.s.w / 2} y={16} textAnchor="middle" fontSize={12} fontWeight={600} fill="#78716c">SINTOMA ({sintomas.length})</text>
          <text x={COL.c.x + COL.c.w / 2} y={16} textAnchor="middle" fontSize={12} fontWeight={600} fill="#78716c">CAUSA ({causas.length})</text>
          <text x={COL.d.x + COL.d.w / 2} y={16} textAnchor="middle" fontSize={12} fontWeight={600} fill="#78716c">{cfg.titulo.toUpperCase()} ({nos.length})</text>
          <text x={(COL.s.x + COL.s.w + COL.c.x) / 2} y={16} textAnchor="middle" fontSize={10} fill="#a8a29e">INDICA {indica.length}</text>
          <text x={(COL.c.x + COL.c.w + COL.d.x) / 2} y={16} textAnchor="middle" fontSize={10} fill="#a8a29e">{cfg.relacao} {arestas.filter((a) => !a.indireta).length}</text>

          {/* Arestas primeiro, para os nós ficarem por cima. Espessura e cor de INDICA = prob. */}
          {indica.map((e) => (
            <path key={e.s + e.c} d={curva(COL.s.x + COL.s.w, yS.get(e.s)!, COL.c.x, yC.get(e.c)!)} fill="none"
              stroke={calor(e.p)} strokeWidth={0.6 + e.p * 4} opacity={on(e.s, e.c) ? (sel ? 0.95 : 0.55) : 0.05}>
              <title>{`(${e.s}) -[INDICA ${e.p}]→ (${e.c})`}</title>
            </path>
          ))}
          {arestas.map((a) => (
            <path key={a.c + a.alvo} d={curva(COL.c.x + COL.c.w, yC.get(a.c)!, COL.d.x, yD.get(a.alvo)!)} fill="none"
              stroke={cfg.estilo.stroke} strokeWidth={a.indireta ? 0.8 : 1.2} strokeDasharray={a.indireta ? "3 3" : undefined}
              opacity={on(a.c, a.alvo) ? (sel ? 0.9 : 0.45) : 0.05}>
              <title>{a.indireta ? `${a.c}: um teste ou solução se baseia em ${a.alvo}` : `(${a.c}) -[${cfg.relacao}]→ (${a.alvo})`}</title>
            </path>
          ))}
          {sel && indica.filter((e) => on(e.s, e.c)).map((e) => (
            <text key={"p" + e.s + e.c} x={COL.c.x - 6} y={yC.get(e.c)! - 3 + (yS.get(e.s)! > yC.get(e.c)! ? 9 : 0)} textAnchor="end" fontSize={9} fontFamily="monospace" fill="#57534e">{e.p}</text>
          ))}

          {sintomas.map((s) => no(s.id, COL.s.x, COL.s.w, yS.get(s.id)!,
            <><tspan fontFamily="monospace" fontSize={9.5} fill="#a16207">{s.id} </tspan>{corta(s.nome, 32)}</>,
            { fill: "#fef3c7", stroke: "#d97706", text: "#78350f" }, `${s.id} ${s.nome}: ${s.descricao}`))}
          {causas.map((c) => no(c.id, COL.c.x, COL.c.w, yC.get(c.id)!,
            <><tspan fontFamily="monospace" fontSize={9.5} fill="#78716c">{c.id} </tspan>{c.alerta ? "⚠ " : ""}{corta(c.nome, c.alerta ? 33 : 35)}</>,
            { fill: "white", stroke: c.alerta ? "#dc2626" : "#a8a29e", text: "#1c1b19" }, `${c.id} ${c.nome}`))}
          {nos.map((n) => no(n.id, COL.d.x, COL.d.w, yD.get(n.id)!,
            <>{camada !== "componentes" && <tspan fontFamily="monospace" fontSize={9.5} fill="#78716c">{n.id} </tspan>}{corta(n.nome, camada === "componentes" ? 31 : 28)}</>,
            cfg.estilo, n.nome))}
        </svg>
      </Card>

      <div className="flex flex-col gap-6 lg:sticky lg:top-6 lg:self-start">
        <Card titulo={sel ? "Seleção" : "Como ler"}>
          {!sel && (
            <div className="space-y-3 text-sm text-stone-600">
              <p>Arestas INDICA ficam mais grossas e vermelhas quanto maior a probabilidade.</p>
              <div className="h-2 rounded-full" style={{ background: `linear-gradient(to right, ${[0.1, 0.3, 0.5, 0.7, 0.95].map(calor).join(",")})` }} />
              <div className="flex justify-between font-mono text-xs text-stone-500"><span>prob 0</span><span>1</span></div>
              <p>Causas com <span className="text-red-700">⚠</span> têm alerta de segurança.</p>
              <p>Em Fontes, a linha tracejada liga uma causa à fonte de um dos seus testes ou soluções.</p>
              <p>Clique num nó para ver os detalhes. Clique de novo para limpar.</p>
            </div>
          )}
          {sintoma && (
            <div className="space-y-2 text-sm">
              <p className="font-mono text-xs text-stone-500">Sintoma {sintoma.id}</p>
              <p className="font-semibold">{sintoma.nome}</p>
              <p className="text-stone-600">{sintoma.descricao}</p>
              <Rotulo>Indica</Rotulo>
              <ul className="space-y-1">
                {indica.filter((e) => e.s === sintoma.id).sort((a, b) => b.p - a.p).map((e) => (
                  <li key={e.c}><Link onClick={() => setSel(e.c)}><Prob p={e.p} /> {e.c} {nomeC[e.c]}</Link></li>
                ))}
              </ul>
            </div>
          )}
          {causa && (
            <div className="space-y-2 text-sm">
              <p className="font-mono text-xs text-stone-500">Causa {causa.id}</p>
              <p className="font-semibold">{causa.nome}</p>
              {causa.alerta && <p className="rounded-lg bg-red-50 px-3 py-2 text-red-800">⚠ {causa.alerta}</p>}
              <Rotulo>Indicada por</Rotulo>
              <ul className="space-y-1">
                {indica.filter((e) => e.c === causa.id).sort((a, b) => b.p - a.p).map((e) => (
                  <li key={e.s}><Link onClick={() => setSel(e.s)}><Prob p={e.p} /> {e.s} {nomeS[e.s]}</Link></li>
                ))}
              </ul>
              <Rotulo>Afeta</Rotulo>
              <Link onClick={() => ir("componentes", causa.comp)}>{nomeK[causa.comp]}</Link>
              <Rotulo>Confirmada por</Rotulo>
              <ul className="list-disc space-y-1 pl-4">{causa.testes.map((t) => (
                <li key={t.nome}><Link onClick={() => ir("testes", idTeste[t.nome])}><b className="font-medium">{t.nome}</b></Link>: <span className="text-stone-600">{t.como}</span></li>
              ))}</ul>
              <Rotulo>Resolvida por</Rotulo>
              <ul className="space-y-1">
                {causa.solucoes.map((s) => (
                  <li key={s.nome} className="flex flex-wrap items-center gap-1"><Link onClick={() => ir("solucoes", idSol[s.nome])}>{s.nome}</Link>
                    <Chip className={CUSTO[s.custo].c}>{CUSTO[s.custo].t}</Chip>
                    <Chip className="bg-stone-100 text-stone-700">{DIFIC[s.dificuldade]}</Chip>
                  </li>
                ))}
              </ul>
              <Rotulo>Baseado em</Rotulo>
              <Link onClick={() => ir("fontes", causa.fonte.id)}>{causa.fonte.titulo}</Link>
            </div>
          )}
          {comp && (
            <div className="space-y-2 text-sm">
              <p className="font-mono text-xs text-stone-500">Componente{comp.pai && <> · parte de <Link onClick={() => setSel(comp.pai)}>{nomeK[comp.pai]}</Link></>}</p>
              <p className="font-semibold">{comp.nome}</p>
              {componentes.some((k) => k.pai === comp.id) && (
                <p className="text-stone-600">Contém: {componentes.filter((k) => k.pai === comp.id).map((k) => k.nome).join(", ")}</p>
              )}
              <Rotulo>Causas que o afetam</Rotulo>
              {listaCausas(causas.filter((c) => c.comp === comp.id).map((c) => c.id))}
            </div>
          )}
          {teste && (
            <div className="space-y-2 text-sm">
              <p className="font-mono text-xs text-stone-500">Teste {teste.id}</p>
              <p className="font-semibold">{teste.nome}</p>
              <p className="text-stone-600">{teste.como}</p>
              <Rotulo>Confirma</Rotulo>
              {listaCausas(teste.causas)}
              <Rotulo>Baseado em</Rotulo>
              <Link onClick={() => ir("fontes", teste.fonte)}>{nomeF[teste.fonte]}</Link>
            </div>
          )}
          {solucao && (
            <div className="space-y-2 text-sm">
              <p className="font-mono text-xs text-stone-500">Solução {solucao.id}</p>
              <p className="font-semibold">{solucao.nome}</p>
              <Rotulo>Resolve</Rotulo>
              <ul className="space-y-1">
                {solucao.causas.map((k) => (
                  <li key={k.c} className="flex flex-wrap items-center gap-1">
                    <Link onClick={() => setSel(k.c)}><span className="font-mono text-xs text-stone-500">{k.c}</span> {nomeC[k.c]}</Link>
                    <Chip className={CUSTO[k.custo].c}>{CUSTO[k.custo].t}</Chip>
                    <Chip className="bg-stone-100 text-stone-700">{DIFIC[k.dificuldade]}</Chip>
                  </li>
                ))}
              </ul>
              <p className="text-xs text-stone-500">Custo e dificuldade ficam na aresta RESOLVIDA_POR, por causa.</p>
              <Rotulo>Baseado em</Rotulo>
              <Link onClick={() => ir("fontes", solucao.fonte)}>{nomeF[solucao.fonte]}</Link>
            </div>
          )}
          {fonte && (
            <div className="space-y-2 text-sm">
              <p className="font-mono text-xs text-stone-500">Fonte {fonte.id}</p>
              <a href={fonte.url} target="_blank" rel="noreferrer" className="font-semibold underline">{fonte.titulo}</a>
              <p className="break-all font-mono text-xs text-stone-500">{fonte.url}</p>
              {[
                ["Causas", causas.filter((c) => c.fonte.id === fonte.id).map((c) => <Link key={c.id} onClick={() => setSel(c.id)}><span className="font-mono text-xs text-stone-500">{c.id}</span> {c.nome}</Link>)],
                ["Testes", testes.filter((t) => t.fonte === fonte.id).map((t) => <Link key={t.id} onClick={() => ir("testes", t.id)}><span className="font-mono text-xs text-stone-500">{t.id}</span> {t.nome}</Link>)],
                ["Soluções", solucoes.filter((x) => x.fonte === fonte.id).map((x) => <Link key={x.id} onClick={() => ir("solucoes", x.id)}><span className="font-mono text-xs text-stone-500">{x.id}</span> {x.nome}</Link>)],
              ].filter(([, l]) => (l as React.ReactNode[]).length).map(([t, l]) => (
                <div key={t as string}>
                  <Rotulo>{t} baseados nela</Rotulo>
                  <ul className="space-y-1">{(l as React.ReactNode[]).map((x, i) => <li key={i}>{x}</li>)}</ul>
                </div>
              ))}
            </div>
          )}
        </Card>
      </div>
    </div>
  );
}

const Link = ({ onClick, children }: { onClick: () => void; children: React.ReactNode }) =>
  <button onClick={onClick} className="text-left hover:underline">{children}</button>;

const Prob = ({ p }: { p: number }) => (
  <span className="rounded px-1.5 py-0.5 font-mono text-xs" style={{ background: calor(p), color: p > 0.6 ? "white" : "#1c1b19" }}>{p.toFixed(2)}</span>
);
