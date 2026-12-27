// De onde vem cada dado: fontes do grafo de um lado, casos do eval do outro, e as checagens de que um não entrou no outro.
// Lê os CSVs de data/; não consulta o Memgraph nem chama modelo.
import type { Metadata } from "next";
import Link from "next/link";
import congelado from "@/data/evals/congelado.json";
import { ARQUIVOS_GRAFO, checar, lerCsv, type Linha } from "@/lib/vazamento";
import { Card, Chip } from "../ui";

export const metadata: Metadata = { title: "Dados · Diagnóstico de PCs" };

const th = "py-2 pr-4 font-semibold";

function Casos({ casos }: { casos: Linha[] }) {
  return (
    <div className="overflow-x-auto">
      <table className="w-full text-left text-sm">
        <thead className="text-xs uppercase tracking-wider text-stone-500">
          <tr><th className={th}>Registro</th><th className={th}>Tipo no CompCat</th><th className={th}>Texto original</th><th className={th}>Relato usado</th><th className={th}>Esperada</th></tr>
        </thead>
        <tbody className="divide-y divide-stone-100">
          {casos.map((c) => (
            <tr key={c.id_ords} className="align-top">
              <td className="py-2 pr-4 font-mono text-xs">{c.id_ords}</td>
              <td className="py-2 pr-4 text-xs text-stone-600">{c.tipo_defeito}</td>
              <td className="max-w-xs py-2 pr-4 text-xs text-stone-600">{c.texto_original}</td>
              <td className="py-2 pr-4">{c.relato}</td>
              <td className="py-2 font-mono text-xs">{c.causa_esperada}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

export default function Dados() {
  const checagens = checar();
  const ok = checagens.every((c) => !c.falhas.length);
  const fontes = lerCsv("fontes"), teste = lerCsv("casos_teste"), dev = lerCsv("casos_dev");
  const relatosTreino = new Set(dev.map((c) => c.relato));
  const iguais = teste.filter((c) => relatosTreino.has(c.relato)).length;
  const usos = ["causas", "testes", "solucoes"].map((n) => ({ n, linhas: lerCsv(n) }));
  return (
    <main className="mx-auto w-full max-w-5xl space-y-6 px-4 py-10">
      <div>
        <Link href="/" className="text-sm text-stone-500 hover:text-stone-900">← Diagnóstico</Link>
        <h1 className="mt-2 text-3xl font-semibold tracking-tight">Dados</h1>
        <p className="mt-1 max-w-3xl text-stone-600">
          As causas, testes e soluções vêm quase só de documentação técnica. Os pesos do grafo foram calibrados com registros de treino do CompCat,
          a mesma base do teste, mas com registros diferentes. Esta página lista tudo e checa se algo do teste entrou no grafo.
          Os resultados estão em <Link href="/evals" className="underline">Evals</Link>.
        </p>
      </div>

      <div className="grid gap-6 md:grid-cols-2">
        <Card titulo="Grafo (GraphRAG)">
          <p className="text-3xl font-semibold tabular-nums">{fontes.length} fontes</p>
          <p className="mt-1 text-sm text-stone-600">Documentação técnica: Microsoft, iFixit, Professor Messer (CompTIA A+), smartmontools, Wikipedia e outras. Do CompCat vêm uma causa (dobradiça ou carcaça quebrada) e a calibração dos pesos, só com casos de treino.</p>
          <ul className="mt-3 space-y-1 font-mono text-xs text-stone-600">
            {ARQUIVOS_GRAFO.map((a) => <li key={a} className="flex justify-between"><span>data/{a}.csv</span><span>{lerCsv(a).length} linhas</span></li>)}
          </ul>
        </Card>
        <Card titulo="Eval (CompCat-30)">
          <p className="text-3xl font-semibold tabular-nums">{teste.length} casos de teste</p>
          <p className="mt-1 text-sm text-stone-600">
            Registros reais de conserto do <a className="underline" href="https://github.com/openrepair/data/tree/master/quests/computers">CompCat, da Open Repair Alliance</a>{" "}
            (<a className="underline" href="https://creativecommons.org/licenses/by-sa/4.0/">CC BY-SA 4.0</a>), sorteados na proporção de cada tipo de defeito, traduzidos e adaptados.
          </p>
          <ul className="mt-3 space-y-1 font-mono text-xs text-stone-600">
            <li className="flex justify-between"><span>data/casos_teste.csv</span><span>{teste.length} · mede o acerto</span></li>
            <li className="flex justify-between"><span>data/casos_dev.csv</span><span>{dev.length} · treino, calibra os pesos</span></li>
          </ul>
        </Card>
      </div>

      <Card titulo="Checagem de vazamento">
        <p className={`mb-3 rounded-lg px-3 py-2 text-sm font-medium ${ok ? "bg-emerald-50 text-emerald-900" : "bg-red-50 text-red-900"}`}>
          {ok ? "Nenhuma cópia de dados do teste foi encontrada no grafo." : "Há sinais de vazamento: veja abaixo."}
        </p>
        <ul className="space-y-2 text-sm">
          {checagens.map((c) => (
            <li key={c.nome} className="flex items-start gap-2">
              <Chip className={c.falhas.length ? "bg-red-100 text-red-800" : "bg-emerald-100 text-emerald-800"}>{c.falhas.length ? "falha" : "ok"}</Chip>
              <span>{c.nome}{c.falhas.length > 0 && <span className="block font-mono text-xs text-red-700">{c.falhas.join(", ")}</span>}</span>
            </li>
          ))}
        </ul>
        <p className="mt-3 break-all font-mono text-xs text-stone-500">Grafo e código congelados em {congelado.quando} · {congelado.sha256}</p>
        <h3 className="mt-5 text-sm font-semibold">O que a checagem não prova</h3>
        <ul className="mt-1 list-disc space-y-1 pl-5 text-sm text-stone-600">
          <li>Treino e teste são da mesma base, então o resultado vale para relatos parecidos com os do CompCat, não para qualquer relato.</li>
          <li>
            {iguais} dos {teste.length} relatos de teste têm texto igual ao de um caso de treino (como &ldquo;O notebook está lento&rdquo;). São registros diferentes: relatos curtos se repetem na base.
          </li>
          <li>O mesmo assistente de IA ampliou e calibrou o grafo, escolheu os registros claros o bastante, traduziu e definiu a causa esperada. Falta uma revisão independente.</li>
        </ul>
        <p className="mt-4 text-xs text-stone-500">Rodar de novo: <code className="font-mono">npm run test:vazamento</code></p>
      </Card>

      <Card titulo="Fontes do grafo">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="text-xs uppercase tracking-wider text-stone-500">
              <tr><th className={th}>ID</th><th className={th}>Fonte</th><th className={th}>Causas</th><th className={th}>Testes</th><th className={th}>Soluções</th></tr>
            </thead>
            <tbody className="divide-y divide-stone-100">
              {fontes.map((f) => (
                <tr key={f.id}>
                  <td className="py-2 pr-4 font-mono text-xs">{f.id}</td>
                  <td className="py-2 pr-4"><a className="underline" href={f.url} target="_blank" rel="noreferrer">{f.titulo}</a></td>
                  {usos.map((u) => <td key={u.n} className="py-2 pr-4 tabular-nums">{u.linhas.filter((l) => l.fonte === f.id).length || "–"}</td>)}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Card>

      <Card titulo="Casos de teste">
        <Casos casos={teste} />
      </Card>

      <Card titulo="Casos de treino">
        <details>
          <summary className="cursor-pointer text-sm text-stone-600">
            {dev.length} casos já lidos (inclui os testes dos dois sorteios anteriores), que calibram os pesos e por isso não medem mais o acerto
          </summary>
          <div className="mt-3"><Casos casos={dev} /></div>
        </details>
      </Card>
    </main>
  );
}
