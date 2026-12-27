// Peças de interface e tipos compartilhados pela página e pelas abas do resultado.
import type { Causa, Sintese, Troca } from "@/lib/graphrag";

// Passo do chat vindo de /api/chat (sem numeração; a aba Arquitetura numera em sequência ao diagnóstico).
export type PassoChat = Omit<Troca, "n">;
import type { Respostas } from "@/lib/perguntas";
import { calor } from "./pc";

export type Resultado = {
  sintomas: { id: string; nome: string; descricao: string }[];
  respostas: Respostas; // vazio quando não houve perguntas
  causas: Causa[];
  componentes: Record<string, number>;
  sintese: Sintese;
  grafo: { sintomas: number; causas: number; componentes: number; arestasIndica: number };
  cypher: string;
  fluxo: Troca[];
  modelo: string;
  modeloChat: string;
  stream?: { t: number; linha: string }[]; // preenchido no navegador: linhas NDJSON cruas recebidas
};

export const CUSTO = [
  { t: "grátis", c: "bg-emerald-100 text-emerald-800" },
  { t: "custo baixo", c: "bg-lime-100 text-lime-800" },
  { t: "custo médio", c: "bg-amber-100 text-amber-800" },
  { t: "custo alto", c: "bg-red-100 text-red-800" },
];
export const DIFIC = ["", "leigo", "intermediário", "técnico"];
export const pct = (p: number) => `${Math.round(p * 100)}%`;
export const seg = (ms?: number) => (ms == null ? "" : `${(ms / 1000).toFixed(1)} s`);

export function Card({ titulo, children, className = "" }: { titulo?: string; children: React.ReactNode; className?: string }) {
  return (
    <section className={`rounded-xl border border-stone-200 bg-white p-5 ${className}`}>
      {titulo && <h2 className="mb-3 text-xs font-semibold uppercase tracking-widest text-stone-500">{titulo}</h2>}
      {children}
    </section>
  );
}

export function Chip({ children, className }: { children: React.ReactNode; className: string }) {
  return <span className={`inline-block rounded-full px-2.5 py-0.5 text-xs font-medium ${className}`}>{children}</span>;
}

export function CausaChip({ c, id }: { c?: Causa; id: string }) {
  return (
    <span className="ml-1 inline-block rounded-full px-2 py-0.5 font-mono text-xs"
      style={{ background: calor(c?.score), color: (c?.score ?? 0) > 0.6 ? "white" : "#1c1b19" }}>{id}</span>
  );
}

export function Codigo({ texto, animar = false, quebrar = false }: { texto: string; animar?: boolean; quebrar?: boolean }) {
  return (
    <pre className={`${quebrar ? "whitespace-pre-wrap break-all" : "overflow-x-auto"} rounded-lg bg-stone-100 px-3 py-2 font-mono text-xs leading-relaxed text-stone-700`}>
      {texto.split("\n").map((l, i) => (
        <div key={i} className={animar ? "surgir" : ""} style={animar ? { animationDelay: `${i * 35}ms` } : undefined}>{l || " "}</div>
      ))}
    </pre>
  );
}
