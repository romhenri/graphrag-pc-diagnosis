"use client";
import { useState } from "react";
import type { Causa, Sintese } from "@/lib/graphrag";
import { COMPONENTES, Pc, calor } from "./pc";

type Resultado = {
  sintomas: { id: string; nome: string }[];
  causas: Causa[];
  componentes: Record<string, number>;
  sintese: Sintese;
};

const EXEMPLOS = [
  "Meu PC liga, as ventoinhas giram, mas não aparece nada no monitor e ele apita",
  "Notebook esquentando muito e desligando sozinho quando jogo",
  "A bateria do notebook não carrega e o touchpad está levantando",
  "Depois da atualização do Windows fica em loop de reparo automático",
  "Computador muito lento, disco sempre em 100% no gerenciador de tarefas",
];
const CUSTO = [
  { t: "grátis", c: "bg-emerald-100 text-emerald-800" },
  { t: "custo baixo", c: "bg-lime-100 text-lime-800" },
  { t: "custo médio", c: "bg-amber-100 text-amber-800" },
  { t: "custo alto", c: "bg-red-100 text-red-800" },
];
const DIFIC = ["", "leigo", "intermediário", "técnico"];
const pct = (p: number) => `${Math.round(p * 100)}%`;

function Card({ titulo, children, className = "" }: { titulo?: string; children: React.ReactNode; className?: string }) {
  return (
    <section className={`rounded-xl border border-stone-200 bg-white p-5 ${className}`}>
      {titulo && <h2 className="mb-3 text-xs font-semibold uppercase tracking-widest text-stone-500">{titulo}</h2>}
      {children}
    </section>
  );
}

function Chip({ children, className }: { children: React.ReactNode; className: string }) {
  return <span className={`inline-block rounded-full px-2.5 py-0.5 text-xs font-medium ${className}`}>{children}</span>;
}

export default function Home() {
  const [pergunta, setPergunta] = useState("");
  const [res, setRes] = useState<Resultado | null>(null);
  const [erro, setErro] = useState("");
  const [carregando, setCarregando] = useState(false);
  const [verExemplos, setVerExemplos] = useState(false);

  async function enviar(texto = pergunta) {
    if (!texto.trim()) return;
    setPergunta(texto);
    setCarregando(true);
    setErro("");
    setRes(null);
    const r = await fetch("/api/diagnose", { method: "POST", body: JSON.stringify({ pergunta: texto }) });
    const json = await r.json();
    setCarregando(false);
    if (!r.ok) setErro(json.erro);
    else setRes(json);
  }

  const ranking = Object.entries(res?.componentes ?? {}).sort((a, b) => b[1] - a[1]);
  const alertas = res?.causas.filter((c) => c.alerta) ?? [];

  return (
    <main className="mx-auto w-full max-w-6xl px-6 py-10">
      <header className="mb-8">
        <p className="font-mono text-xs uppercase tracking-widest text-stone-500">Sistema especialista · Memgraph + GraphRAG</p>
        <h1 className="mt-1 text-3xl font-semibold tracking-tight">Diagnóstico de falhas em PCs e notebooks</h1>
        <p className="mt-2 max-w-2xl text-stone-600">
          Descreva o defeito com suas palavras. A resposta é montada a partir dos caminhos
          sintoma → causa → teste → solução do grafo de conhecimento.
        </p>
      </header>

      <form onSubmit={(e) => { e.preventDefault(); enviar(); }} className="flex flex-col gap-3">
        <label htmlFor="pergunta" className="sr-only">Descrição do problema</label>
        <textarea
          id="pergunta"
          value={pergunta}
          onChange={(e) => setPergunta(e.target.value)}
          onKeyDown={(e) => { if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); enviar(); } }}
          rows={3}
          placeholder="Ex.: meu notebook desliga sozinho e a ventoinha está muito barulhenta"
          className="w-full resize-none rounded-lg border border-stone-300 bg-white p-4 text-base outline-none focus:border-stone-800"
        />
        <div className="flex flex-wrap items-center gap-2">
          <button disabled={carregando} className="rounded-lg bg-stone-900 px-5 py-2 font-medium text-white disabled:opacity-50">
            {carregando ? "Consultando o grafo…" : "Diagnosticar"}
          </button>
          {verExemplos && EXEMPLOS.map((ex) => (
            <button type="button" key={ex} onClick={() => enviar(ex)}
              className="rounded-full border border-stone-300 px-3 py-1 text-sm text-stone-600 hover:border-stone-800 hover:text-stone-900">
              {ex.length > 42 ? ex.slice(0, 42) + "…" : ex}
            </button>
          ))}
          <button type="button" onClick={() => setVerExemplos(!verExemplos)} aria-expanded={verExemplos}
            aria-label={verExemplos ? "Ocultar exemplos de perguntas" : "Mostrar exemplos de perguntas"}
            title={verExemplos ? "Ocultar exemplos" : "Exemplos"}
            className="h-10 min-w-10 rounded-lg border border-stone-300 px-3 text-base font-bold tracking-widest text-stone-600 hover:border-stone-800 hover:text-stone-900">
            {verExemplos ? "×" : "…"}
          </button>
        </div>
      </form>

      {erro && <p className="mt-6 rounded-lg bg-red-50 p-4 text-red-800">{erro}</p>}

      {/* Mapa de suspeita: aparece antes do diagnóstico */}
      <Card titulo="Visualização" className="mt-8">
        <div className="grid items-center gap-6 lg:grid-cols-[1fr_260px]">
          <div><Pc probs={res?.componentes ?? {}} /></div>
          <div>
            {ranking.length ? (
              <ol className="flex flex-col gap-2">
                {ranking.slice(0, 6).map(([id, p]) => (
                  <li key={id} className="text-sm">
                    <div className="flex justify-between"><span>{COMPONENTES[id]}</span><b className="tabular-nums">{pct(p)}</b></div>
                    <div className="mt-1 h-2 rounded bg-stone-100">
                      <div className="h-2 rounded" style={{ width: pct(p), background: calor(p) }} />
                    </div>
                  </li>
                ))}
              </ol>
            ) : (
              <p className="text-sm text-stone-500">Descreva um defeito para ver quais peças são mais suspeitas.</p>
            )}
            <div className="mt-5 text-xs text-stone-500">
              <div className="h-2.5 rounded" style={{ background: `linear-gradient(to right, ${calor(0.01)}, ${calor(0.5)}, ${calor(1)})` }} />
              <div className="mt-1 flex justify-between font-mono"><span>0</span><span>0,5</span><span>1</span></div>
              <p className="mt-2 flex items-center gap-2">
                <span className="inline-block h-3 w-3 rounded-sm border border-stone-400" style={{ background: calor(0) }} />
                sem evidência
              </p>
            </div>
          </div>
        </div>
      </Card>

      {res && (
        <div className="mt-6 flex flex-col gap-6">
          {alertas.map((c) => (
            <div key={c.id} role="alert" className="rounded-xl border-2 border-red-600 bg-red-50 p-4 font-medium text-red-900">
              ⚠ {c.alerta} <span className="font-normal">({c.nome})</span>
            </div>
          ))}

          <Card titulo="Resumo">
            <p className="text-lg leading-relaxed">{res.sintese.resumo}</p>
            <div className="mt-3 flex flex-wrap gap-2">
              {res.sintomas.map((s) => (
                <Chip key={s.id} className="bg-amber-100 text-amber-900"><span className="font-mono">{s.id}</span> {s.nome}</Chip>
              ))}
            </div>
          </Card>

          {res.causas.length > 0 && (
            <div>
              <h2 className="mb-3 text-xs font-semibold uppercase tracking-widest text-stone-500">Causas prováveis</h2>
              <div className="grid gap-4 md:grid-cols-2">
                {res.causas.map((c, i) => (
                  <article key={c.id} className="rounded-xl border border-stone-200 bg-white p-5"
                    style={{ borderLeft: `6px solid ${calor(c.score)}` }}>
                    <div className="flex items-start justify-between gap-3">
                      <div>
                        <p className="font-mono text-xs text-stone-500">#{i + 1} · {c.id} · {c.componente}</p>
                        <h3 className="mt-0.5 font-semibold">{c.nome}</h3>
                      </div>
                      <span className="rounded-lg px-2.5 py-1 font-mono text-sm font-bold tabular-nums"
                        style={{ background: calor(c.score), color: c.score > 0.6 ? "white" : "#1c1b19" }}>{pct(c.score)}</span>
                    </div>
                    {res.sintese.explicacoes[c.id] && <p className="mt-3 text-stone-700">{res.sintese.explicacoes[c.id]}</p>}

                    <ul className="mt-3 rounded-lg bg-stone-50 p-2 font-mono text-xs text-stone-600">
                      {c.evidencias.map((e) => <li key={e.sintoma}>({e.sintoma}) -[INDICA {e.prob}]→ ({c.id})</li>)}
                    </ul>

                    <p className="mt-3 text-xs font-semibold uppercase tracking-wide text-stone-500">Como confirmar</p>
                    <ul className="mt-1 list-disc pl-5 text-sm">{c.testes.map((t) => <li key={t.nome}>{t.nome}</li>)}</ul>

                    <p className="mt-3 text-xs font-semibold uppercase tracking-wide text-stone-500">Como resolver</p>
                    <ul className="mt-1 flex flex-col gap-1.5 text-sm">
                      {c.solucoes.map((s) => (
                        <li key={s.nome} className="flex flex-wrap items-center gap-2">
                          {s.nome}
                          <Chip className={CUSTO[s.custo].c}>{CUSTO[s.custo].t}</Chip>
                          <Chip className="bg-stone-100 text-stone-700">{DIFIC[s.dificuldade]}</Chip>
                        </li>
                      ))}
                    </ul>
                    <a href={c.fonte.url} target="_blank" rel="noreferrer" className="mt-3 block text-xs text-stone-500 underline">
                      Fonte: {c.fonte.titulo}
                    </a>
                  </article>
                ))}
              </div>
            </div>
          )}

          {res.sintese.passos.length > 0 && (
            <Card titulo="Plano de testes (do mais simples ao mais caro)">
              <ol className="flex flex-col gap-3">
                {res.sintese.passos.map((p, i) => (
                  <li key={i} className="flex gap-3">
                    <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-stone-900 text-sm font-bold text-white">{i + 1}</span>
                    <div>
                      <p className="font-medium">{p.acao}{" "}
                        {p.causas.map((id) => {
                          const c = res.causas.find((x) => x.id === id);
                          return (
                            <span key={id} className="ml-1 inline-block rounded-full px-2 py-0.5 font-mono text-xs"
                              style={{ background: calor(c?.score), color: (c?.score ?? 0) > 0.6 ? "white" : "#1c1b19" }}>{id}</span>
                          );
                        })}
                      </p>
                      <p className="text-sm text-stone-600">{p.motivo}</p>
                    </div>
                  </li>
                ))}
              </ol>
            </Card>
          )}

          {res.sintese.recomendacao && (
            <div className="rounded-xl border-2 border-emerald-600 bg-emerald-50 p-5">
              <h2 className="mb-1 text-xs font-semibold uppercase tracking-widest text-emerald-800">Por onde começar</h2>
              <p className="text-emerald-950">{res.sintese.recomendacao}</p>
            </div>
          )}
        </div>
      )}
    </main>
  );
}
