// Resultados dos evals, gravados por `npm run eval` e `npm run eval:modelos`. A página só lê os JSON: abrir não chama nenhum modelo.
import type { Metadata } from "next";
import Link from "next/link";
import ranking from "@/data/evals/ranking.json";
import modelos from "@/data/evals/modelos.json";
import { Card, Chip } from "../ui";

export const metadata: Metadata = { title: "Evals · Diagnóstico de PCs" };

const pctDe = (n: number, d: number) => (d ? `${Math.round((100 * n) / d)}%` : "–");
const data = (iso: string) => new Date(iso).toLocaleString("pt-BR", { dateStyle: "short", timeStyle: "short" });

function Barra({ n, d }: { n: number; d: number }) {
  return (
    <div className="flex items-center gap-2">
      <div className="h-2 w-20 overflow-hidden rounded-full bg-stone-100">
        <div className="h-full rounded-full bg-stone-800" style={{ width: pctDe(n, d) }} />
      </div>
      <span className="tabular-nums">{pctDe(n, d)}</span>
    </div>
  );
}

export default function Evals() {
  const n = modelos.casos;
  return (
    <main className="mx-auto w-full max-w-5xl space-y-6 px-4 py-10">
      <div>
        <Link href="/" className="text-sm text-stone-500 hover:text-stone-900">← Diagnóstico</Link>
        <h1 className="mt-2 text-3xl font-semibold tracking-tight">Evals</h1>
        <p className="mt-1 text-stone-600">
          {n} relatos de <code className="font-mono text-sm">data/casos_teste.csv</code>, cada um com a causa esperada.
        </p>
      </div>

      <Card titulo={`Escolha de modelo · ${data(modelos.quando)}`}>
        <p className="mb-4 text-sm text-stone-600">
          Pipeline completo (mapeamento, grafo e síntese) com cada modelo. <b>Fora do grafo</b> conta passos e explicações
          da síntese que citam testes ou causas que não estão no subgrafo. Latência p50 soma mapeamento e síntese.
        </p>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="text-xs uppercase tracking-wider text-stone-500">
              <tr>
                <th className="py-2 pr-4">Modelo</th><th className="pr-4">Top-1</th><th className="pr-4">Top-3</th>
                <th className="pr-4">Erros</th><th className="pr-4">Fora do grafo</th>
                <th className="pr-4 text-right">p50</th><th className="text-right">Custo</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-stone-100">
              {modelos.modelos.map((m) => (
                <tr key={m.modelo} className={m.atual ? "bg-amber-50" : ""}>
                  <td className="py-2 pr-4 font-mono text-xs">
                    {m.modelo} {m.atual && <Chip className="ml-1 bg-amber-200 text-amber-900">atual</Chip>}
                  </td>
                  <td className="pr-4"><Barra n={m.top1} d={n} /></td>
                  <td className="pr-4"><Barra n={m.top3} d={n} /></td>
                  <td className={`pr-4 tabular-nums ${m.errosMapeamento + m.errosSintese ? "font-semibold text-red-700" : ""}`}
                    title={m.erros.join("\n")}>
                    {m.errosMapeamento + m.errosSintese}
                  </td>
                  <td className="pr-4 tabular-nums">{m.inventados}/{m.itens}</td>
                  <td className="pr-4 text-right tabular-nums">{(m.latenciaP50Ms / 1000).toFixed(1)} s</td>
                  <td className="text-right tabular-nums">${m.custo.toFixed(4)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        {modelos.modelos.some((m) => m.erros.length) && (
          <details className="mt-4 text-sm">
            <summary className="cursor-pointer text-stone-600">Mensagens de erro</summary>
            {modelos.modelos.filter((m) => m.erros.length).map((m) => (
              <div key={m.modelo} className="mt-2">
                <div className="font-mono text-xs font-semibold">{m.modelo}</div>
                {m.erros.map((e) => <pre key={e} className="mt-1 whitespace-pre-wrap break-all rounded bg-stone-100 p-2 text-xs">{e}</pre>)}
              </div>
            ))}
          </details>
        )}
        <p className="mt-4 text-xs text-stone-500">
          Rodar de novo: <code className="font-mono">npm run eval:modelos</code>
        </p>
      </Card>

      <Card titulo={`Ranqueamento do grafo · ${data(ranking.quando)}`}>
        <p className="mb-4 text-sm text-stone-600">
          Etapas 1 e 2 com <code className="font-mono">{ranking.modelo}</code>: a causa esperada aparece no topo do ranking?
          Top-1 <b>{pctDe(ranking.top1, ranking.casos.length)}</b>, top-3 <b>{pctDe(ranking.top3, ranking.casos.length)}</b>.
        </p>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="text-xs uppercase tracking-wider text-stone-500">
              <tr><th className="py-2 pr-4">Relato</th><th className="pr-4">Esperada</th><th className="pr-4">Ranking</th><th>Sintomas</th></tr>
            </thead>
            <tbody className="divide-y divide-stone-100">
              {ranking.casos.map((c) => {
                const pos = c.causas.indexOf(c.esperada);
                return (
                  <tr key={c.relato} className="align-top">
                    <td className="py-2 pr-4">{c.relato}</td>
                    <td className="pr-4">
                      <Chip className={pos === 0 ? "bg-emerald-100 text-emerald-800" : pos > 0 ? "bg-amber-100 text-amber-800" : "bg-red-100 text-red-800"}>
                        {c.esperada}
                      </Chip>
                    </td>
                    <td className="pr-4 font-mono text-xs">{c.causas.map((id) => (id === c.esperada ? <b key={id}>{id} </b> : `${id} `))}</td>
                    <td className="font-mono text-xs text-stone-500">{c.sintomas.join(", ")}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
        <p className="mt-4 text-xs text-stone-500">Rodar de novo: <code className="font-mono">npm run eval</code></p>
      </Card>
    </main>
  );
}
