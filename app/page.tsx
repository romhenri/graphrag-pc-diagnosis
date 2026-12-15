"use client";
import { useState } from "react";
import type { Causa } from "@/lib/graphrag";

type Resultado = { sintomas: { id: string; nome: string }[]; causas: Causa[]; resposta: string };

const EXEMPLOS = [
  "Meu PC liga, as ventoinhas giram, mas não aparece nada no monitor e ele apita",
  "Notebook esquentando muito e desligando sozinho quando jogo",
  "A bateria do notebook não carrega e o touchpad está levantando",
  "Depois da atualização do Windows fica em loop de reparo automático",
  "Computador muito lento, disco sempre em 100% no gerenciador de tarefas",
];
const CUSTO = ["grátis", "baixo", "médio", "alto"];
const DIFIC = ["", "leigo", "intermediário", "técnico"];

export default function Home() {
  const [pergunta, setPergunta] = useState("");
  const [res, setRes] = useState<Resultado | null>(null);
  const [erro, setErro] = useState("");
  const [carregando, setCarregando] = useState(false);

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
          {EXEMPLOS.map((ex) => (
            <button type="button" key={ex} onClick={() => enviar(ex)}
              className="rounded-full border border-stone-300 px-3 py-1 text-sm text-stone-600 hover:border-stone-800 hover:text-stone-900">
              {ex.length > 42 ? ex.slice(0, 42) + "…" : ex}
            </button>
          ))}
        </div>
      </form>

      {erro && <p className="mt-6 rounded-lg bg-red-50 p-4 text-red-800">{erro}</p>}

      {res && (
        <div className="mt-8 grid gap-6 lg:grid-cols-[1fr_420px]">
          <section>
            <h2 className="mb-2 text-sm font-semibold uppercase tracking-wide text-stone-500">Diagnóstico</h2>
            <div className="whitespace-pre-wrap rounded-lg border border-stone-200 bg-white p-5 leading-relaxed">{res.resposta}</div>
          </section>

          <aside>
            <h2 className="mb-2 text-sm font-semibold uppercase tracking-wide text-stone-500">Evidência no grafo</h2>
            <div className="mb-4 flex flex-wrap gap-2">
              {res.sintomas.length ? res.sintomas.map((s) => (
                <span key={s.id} className="rounded-full bg-amber-100 px-3 py-1 text-sm text-amber-900">
                  <span className="font-mono text-xs">{s.id}</span> {s.nome}
                </span>
              )) : <span className="text-sm text-stone-500">Nenhum sintoma do catálogo reconhecido.</span>}
            </div>

            <ol className="flex flex-col gap-3">
              {res.causas.map((c) => (
                <li key={c.id} className="rounded-lg border border-stone-200 bg-white p-4 text-sm">
                  <div className="flex items-baseline justify-between gap-3">
                    <p className="font-medium"><span className="font-mono text-xs text-stone-500">{c.id}</span> {c.nome}</p>
                    <span className="font-mono text-xs tabular-nums">{(c.score * 100).toFixed(0)}%</span>
                  </div>
                  <div className="mt-2 h-1.5 rounded bg-stone-100">
                    <div className="h-1.5 rounded bg-stone-800" style={{ width: `${c.score * 100}%` }} />
                  </div>
                  {c.alerta && <p className="mt-2 rounded bg-red-50 px-2 py-1 font-medium text-red-800">⚠ {c.alerta}</p>}
                  <p className="mt-2 text-stone-500">Componente: {c.componente}</p>
                  <ul className="mt-2 font-mono text-xs text-stone-600">
                    {c.evidencias.map((e) => (
                      <li key={e.sintoma}>({e.sintoma}) -[INDICA {e.prob}]→ ({c.id})</li>
                    ))}
                  </ul>
                  <p className="mt-2"><b>Testes:</b> {c.testes.map((t) => t.nome).join(" · ")}</p>
                  <p className="mt-1"><b>Soluções:</b> {c.solucoes.map((s) => `${s.nome} (custo ${CUSTO[s.custo]}, ${DIFIC[s.dificuldade]})`).join(" · ")}</p>
                  <a href={c.fonte.url} target="_blank" rel="noreferrer" className="mt-2 block text-xs text-stone-500 underline">
                    Fonte: {c.fonte.titulo}
                  </a>
                </li>
              ))}
            </ol>
          </aside>
        </div>
      )}
    </main>
  );
}
