"use client";
import { Fragment, useEffect, useRef, useState, useSyncExternalStore } from "react";
import type { Causa, Evento } from "@/lib/graphrag";
import type { Pergunta, Resposta, Respostas } from "@/lib/perguntas";
import { COMPONENTES, Pc, calor } from "./pc";
import { CUSTO, DIFIC, Card, CausaChip, Chip, Codigo, pct, seg, type PassoChat, type Resultado } from "./ui";
import { Arquitetura, Chat, Grafo, Solucoes } from "./abas";
import { Mascote } from "./mascote";

import { EXEMPLOS, reconhecerExemplo } from "@/lib/exemplos";

const FASES = [
  { n: 1, titulo: "Mapear relato para sintomas", tipo: "LLM" },
  { n: 2, titulo: "Percorrer o grafo", tipo: "Memgraph" },
  { n: 3, titulo: "Sintetizar diagnóstico", tipo: "LLM" },
];
// Abas do resultado, cada uma com um ícone desenhado em SVG (traço, 24×24).
const ABAS = [
  { nome: "Overview", icone: <path d="M3 3h7v7H3zM14 3h7v7h-7zM14 14h7v7h-7zM3 14h7v7H3z" /> },
  { nome: "Testes", icone: <path d="M9 3h6M10 3v6l-5.5 9.5A2 2 0 0 0 6.2 21h11.6a2 2 0 0 0 1.7-2.5L14 9V3M7.5 15h9" /> },
  { nome: "Soluções", icone: <path d="M14.7 6.3a4 4 0 0 0-5.4 5.4L3 18v3h3l6.3-6.3a4 4 0 0 0 5.4-5.4l-2.6 2.6-2.4-.6-.6-2.4z" /> },
  { nome: "Consulta", icone: <path d="m8 8-4 4 4 4M16 8l4 4-4 4M14 5l-4 14" /> },
  { nome: "Grafo", icone: <><circle cx="5" cy="12" r="2.5" /><circle cx="19" cy="5" r="2.5" /><circle cx="19" cy="19" r="2.5" /><path d="M7.3 11 16.7 6M7.3 13l9.4 5" /></> },
  { nome: "Arquitetura", icone: <path d="M3 3h6v5H3zM15 3h6v5h-6zM9 16h6v5H9zM6 8v4h12V8M12 12v4" /> },
  { nome: "Chat", icone: <path d="M21 12a8 8 0 0 1-11.6 7.1L4 20l1-4.6A8 8 0 1 1 21 12zM8.5 12h.01M12 12h.01M15.5 12h.01" /> },
] as const;
type Aba = (typeof ABAS)[number]["nome"];

/* ───────────── 1. Entrada (estilo ChatGPT) ───────────── */
// Ditado pelo reconhecimento de voz do próprio navegador (Web Speech API); sem suporte, o botão não aparece.
type Reconhecedor = {
  lang: string; continuous: boolean; interimResults: boolean; start(): void; stop(): void;
  onresult: (e: { results: ArrayLike<ArrayLike<{ transcript: string }>> }) => void; onend: () => void;
};
type ComReconhecedor = { SpeechRecognition?: new () => Reconhecedor; webkitSpeechRecognition?: new () => Reconhecedor };
const Reconhecedor = () => (window as unknown as ComReconhecedor).SpeechRecognition ?? (window as unknown as ComReconhecedor).webkitSpeechRecognition;
const QUIETO = [0.35, 0.5, 0.5, 0.35]; // altura máxima das barras (0 a 1) enquanto ouve sem texto novo

function Microfone({ texto, setTexto, desabilitado }: { texto: string; setTexto: (s: string) => void; desabilitado: boolean }) {
  // false no servidor, real no navegador: evita diferença de hidratação
  const suportado = useSyncExternalStore(() => () => {}, () => !!Reconhecedor(), () => false);
  const [ouvindo, setOuvindo] = useState(false);
  const [onda, setOnda] = useState(QUIETO);
  const rec = useRef<Reconhecedor | null>(null);
  const calma = useRef<ReturnType<typeof setTimeout>>(undefined);
  const tamanho = useRef(0); // tamanho do último texto reconhecido, para medir quanto chegou de novo
  useEffect(() => () => { rec.current?.stop(); clearTimeout(calma.current); }, []);
  if (!suportado) return null;

  function alternar() {
    if (ouvindo) return rec.current?.stop();
    const r = new (Reconhecedor())!();
    r.lang = "pt-BR";
    r.continuous = true;
    r.interimResults = true;
    const base = texto.trim() ? `${texto.trim()} ` : ""; // o ditado continua o que já estava escrito
    tamanho.current = 0;
    r.onresult = (e) => {
      const ouvido = Array.from(e.results, (res) => res[0].transcript).join("");
      setTexto(base + ouvido);
      // a onda cresce na proporção do texto novo desta atualização: 1 letra mexe pouco, uma palavra longa vai ao topo;
      // correções do reconhecedor (texto encolhe) contam como 1 letra. Sem novidade por 350 ms, volta a assentar.
      const novo = Math.max(1, ouvido.length - tamanho.current);
      tamanho.current = ouvido.length;
      const forca = Math.min(1, 0.5 + novo * 0.06);
      setOnda(QUIETO.map(() => forca * (0.7 + Math.random() * 0.3)));
      clearTimeout(calma.current);
      calma.current = setTimeout(() => setOnda(QUIETO), 350);
    };
    r.onend = () => { setOuvindo(false); setOnda(QUIETO); clearTimeout(calma.current); }; // fim do ditado, erro ou permissão negada
    rec.current = r;
    r.start();
    setOuvindo(true);
  }

  return (
    <button type="button" onClick={alternar} disabled={desabilitado} aria-pressed={ouvindo}
      aria-label={ouvindo ? "Parar ditado" : "Ditar por voz"} title={ouvindo ? "Parar ditado" : "Ditar por voz"}
      className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-full disabled:text-stone-300 ${ouvindo ? "bg-stone-200 text-stone-900" : "text-stone-500 hover:bg-stone-100 hover:text-stone-900"}`}>
      {ouvindo ? (
        <svg width="18" height="18" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
          {onda.map((h, i) => (
            <g key={i} style={{ transform: `scaleY(${h})`, transformBox: "fill-box", transformOrigin: "center", transition: "transform 120ms ease-out" }}>
              <rect className="onda" style={{ animationDelay: `${i * -0.2}s` }} x={3.5 + i * 5} y={3} width={2.5} height={18} rx={1.25} />
            </g>
          ))}
        </svg>
      ) : (
        <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
          <rect x="9" y="3" width="6" height="11" rx="3" /><path d="M5 11a7 7 0 0 0 14 0M12 18v3" />
        </svg>
      )}
    </button>
  );
}

// Relato vago: até 3 perguntas de sim ou não, escolhidas pelo grafo, antes do diagnóstico.
const OPCOES: [Resposta, string][] = [["sim", "Sim"], ["nao", "Não"], ["nao_sei", "Não sei"]];
function Perguntas({ perguntas, responder }: { perguntas: Pergunta[]; responder: (r: Respostas) => void }) {
  const [respostas, setRespostas] = useState<Respostas>({});
  const titulo = useRef<HTMLHeadingElement>(null);
  useEffect(() => titulo.current?.focus(), []);
  return (
    <form onSubmit={(e) => { e.preventDefault(); responder(respostas); }}
      className="mt-6 w-full max-w-3xl rounded-2xl border border-stone-200 bg-white p-5 shadow-sm">
      <h2 ref={titulo} tabIndex={-1} className="font-semibold outline-none">{perguntas.length > 1 ? `${perguntas.length} perguntas rápidas` : "Uma pergunta rápida"}</h2>
      <p className="mt-1 text-sm text-stone-600">Seu relato pode ter várias causas. Responder ajuda a separar as mais prováveis.</p>
      {perguntas.map((p) => (
        <fieldset key={p.id} className="mt-4">
          <legend className="font-medium">{p.texto}</legend>
          <div className="mt-2 flex flex-wrap gap-2">
            {OPCOES.map(([valor, rotulo]) => (
              <label key={valor} className="cursor-pointer rounded-full border border-stone-300 px-4 py-1.5 text-sm hover:border-stone-500 has-checked:border-stone-900 has-checked:bg-stone-900 has-checked:text-white has-focus-visible:ring-2 has-focus-visible:ring-amber-500">
                <input type="radio" name={p.id} className="sr-only" checked={respostas[p.id] === valor} onChange={() => setRespostas((r) => ({ ...r, [p.id]: valor }))} />
                {rotulo}
              </label>
            ))}
          </div>
        </fieldset>
      ))}
      <div className="mt-5 flex flex-wrap items-center gap-4">
        <button disabled={perguntas.some((p) => !respostas[p.id])} className="rounded-lg bg-stone-900 px-4 py-2 text-sm font-medium text-white disabled:bg-stone-300">Ver diagnóstico</button>
        <button type="button" onClick={() => responder({})} className="text-sm text-stone-600 underline hover:text-stone-900">Pular perguntas</button>
      </div>
    </form>
  );
}

// Mesma base antes e durante o processamento: o input fica parado e o thinking aparece embaixo dele.
function AudioResumo({ player, src, automatico, falhou }: {
  player: React.RefObject<HTMLAudioElement | null>; src: string; automatico: boolean; falhou: () => void;
}) {
  const [tocando, setTocando] = useState(false);
  const acao = tocando ? "Pausar resumo" : "Reproduzir resumo";
  const estilo = "grid size-10 place-items-center rounded-full border border-stone-200 bg-white text-stone-800 hover:bg-stone-100 focus-visible:ring-2";
  function tocar(audio: HTMLAudioElement | null, reiniciar: boolean) {
    if (!audio) return;
    if (reiniciar) audio.currentTime = 0;
    else if (!audio.paused) return audio.pause();
    void audio.play().catch((e) => { if (e.name !== "AbortError") falhou(); });
  }
  return (
    <div role="group" aria-label="Resumo em áudio" className="flex items-center gap-2">
      <svg aria-hidden="true" className="mr-1 text-stone-500" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round">
        <path strokeLinejoin="round" d="M3 9h4l5-4v14l-5-4H3zM16 8a6 6 0 0 1 0 8M19 5a10 10 0 0 1 0 14" />
      </svg>
      <audio hidden ref={player} src={src} autoPlay={automatico} onError={falhou}
        onPlay={() => setTocando(true)} onPause={() => setTocando(false)} onEnded={() => setTocando(false)} />
      <button type="button" className={estilo} aria-label={acao} title={acao} onClick={() => tocar(player.current, false)}>
        <svg aria-hidden="true" width="18" height="18" viewBox="0 0 24 24" fill="currentColor">
          <path d={tocando ? "M5 4h5v16H5zM14 4h5v16h-5z" : "M6 3v18l15-9z"} />
        </svg>
      </button>
      <button type="button" className={estilo} aria-label="Reiniciar resumo" title="Reiniciar resumo" onClick={() => tocar(player.current, true)}>
        <svg aria-hidden="true" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
          <path d="M3 4v6h6M3.3 10a9 9 0 1 1 1.4 7" />
        </svg>
      </button>
    </div>
  );
}

function Configuracoes({ vozAtiva, alterarVoz, mocked, mudarModo, narracao, configurar }: { vozAtiva: boolean; alterarVoz: (v: boolean) => void; mocked: boolean; mudarModo: (v: boolean) => void; narracao: boolean; configurar: (valor: boolean) => void }) {
  const painel = useRef<HTMLDialogElement>(null);
  return (
    <>
      <button type="button" aria-label="Configurações" title="Configurações" aria-haspopup="dialog"
        onClick={() => painel.current?.showModal()}
        className="absolute right-4 top-4 z-10 grid size-11 place-items-center rounded-full border border-stone-200 bg-white text-stone-600 shadow-sm hover:bg-stone-50 hover:text-stone-950 sm:right-6 sm:top-6">
        <svg aria-hidden="true" width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinejoin="round">
          <path d="M22.3 10.0 22.3 14.0 19.9 14.1 19.1 16.1 20.7 17.9 17.9 20.7 16.1 19.1 14.1 19.9 14.0 22.3 10.0 22.3 9.9 19.9 7.9 19.1 6.1 20.7 3.3 17.9 4.9 16.1 4.1 14.1 1.7 14.0 1.7 10.0 4.1 9.9 4.9 7.9 3.3 6.1 6.1 3.3 7.9 4.9 9.9 4.1 10.0 1.7 14.0 1.7 14.1 4.1 16.1 4.9 17.9 3.3 20.7 6.1 19.1 7.9 19.9 9.9Z" />
          <circle cx="12" cy="12" r="3.5" />
        </svg>
      </button>
      <dialog ref={painel} aria-labelledby="titulo-config" onClick={(e) => {
        if (e.target === e.currentTarget) painel.current?.close();
      }} className="fixed inset-0 m-auto w-[min(26rem,92vw)] rounded-2xl bg-white text-stone-900 shadow-xl backdrop:bg-stone-950/30">
        <div className="p-6">
          <header className="flex items-center justify-between border-b border-stone-200 pb-3">
            <h2 id="titulo-config" className="text-lg font-semibold">Configurações</h2>
            <button aria-label="Fechar configurações" onClick={() => painel.current?.close()}
              className="grid size-10 place-items-center rounded-full text-2xl text-stone-500 hover:bg-stone-100">×</button>
          </header>
        <label className="mt-4 flex w-full cursor-pointer items-center gap-3  text-sm text-stone-800">
          <input type="checkbox" role="switch" checked={mocked} aria-label="Modo Mocked" className="peer sr-only"
            onChange={(e) => mudarModo(e.target.checked)} />
          <span aria-hidden="true" className="flex h-6 w-11 shrink-0 items-center rounded-full bg-stone-400 p-1 peer-checked:bg-emerald-700 peer-focus-visible:ring-2 peer-focus-visible:ring-offset-2 after:size-4 after:rounded-full after:bg-white after:transition-transform peer-checked:after:translate-x-5" />
          <span className="font-medium">Modo Mocked
            <span className="block mt-1 text-sm font-normal text-stone-500">Usa seis respostas locais, com áudio pré-gravado e sem chat. A mudança vale para o próximo diagnóstico.</span>
          </span>
        </label>
        <label className="mt-4 flex w-full cursor-pointer items-center gap-3  text-sm text-stone-800">
          <input type="checkbox" role="switch" checked={vozAtiva} aria-label="Recursos de voz" className="peer sr-only"
            onChange={(e) => alterarVoz(e.target.checked)} />
          <span aria-hidden="true" className="flex h-6 w-11 shrink-0 items-center rounded-full bg-stone-400 p-1 peer-checked:bg-emerald-700 peer-focus-visible:ring-2 peer-focus-visible:ring-offset-2 after:size-4 after:rounded-full after:bg-white after:transition-transform peer-checked:after:translate-x-5" />
          <span className="font-medium">Recursos de voz
            <span className="block mt-1 text-sm font-normal text-stone-500">Desative para ocultar o microfone, o player do resumo e o modo de voz do Mouseilton.</span>
          </span>
        </label>
        {vozAtiva && (
        <label className="mt-4 flex w-full cursor-pointer items-center gap-3  text-sm text-stone-800">
          <input type="checkbox" role="switch" checked={narracao} aria-label="Ouvir resumo automaticamente" className="peer sr-only"
            onChange={(e) => configurar(e.target.checked)} />
          <span aria-hidden="true" className="flex h-6 w-11 shrink-0 items-center rounded-full bg-stone-400 p-1 peer-checked:bg-emerald-700 peer-focus-visible:ring-2 peer-focus-visible:ring-offset-2 after:size-4 after:rounded-full after:bg-white after:transition-transform peer-checked:after:translate-x-5" />
          <span className="font-medium">Ouvir resumo automaticamente
            <span className="block mt-1 text-sm font-normal text-stone-500">{"No modo Mocked, usa áudios locais sem consumir créditos. Nos demais diagnósticos, envia o resumo ao ElevenLabs."}</span>
          </span>
        </label>
        )}
        </div>
      </dialog>
    </>
  );
}

function Inicio({ vozAtiva, mocked, pergunta, setPergunta, enviar, erro, carregando, fases, inicio, perguntas }: {
  vozAtiva: boolean; mocked: boolean; pergunta: string; setPergunta: (s: string) => void; enviar: (t?: string, r?: Respostas) => void; erro: string;
  carregando: boolean; fases: Record<number, Evento>; inicio: number; perguntas: Pergunta[];
}) {
  return (
    <div className="flex min-h-screen flex-col items-center px-4 pb-16 pt-[14vh]">
      <Mascote humor={carregando ? "analisando" : erro ? "alerta" : "neutro"} className="mb-4 h-36 w-auto" />
      <h1 className="mb-8 text-center text-3xl font-semibold tracking-tight">Qual defeito seu computador está apresentando?</h1>
      <form onSubmit={(e) => { e.preventDefault(); enviar(); }}
        className="flex w-full max-w-3xl items-end gap-2 rounded-3xl border border-stone-200 bg-white p-3 pl-5 shadow-sm focus-within:border-stone-400">
        <label htmlFor="pergunta" className="sr-only">Descrição do problema</label>
        <textarea
          id="pergunta"
          autoFocus
          readOnly={carregando}
          value={pergunta}
          onChange={(e) => setPergunta(e.target.value)}
          onKeyDown={(e) => { if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); enviar(); } }}
          rows={2}
          placeholder="Descreva o defeito com suas palavras…"
          className="max-h-48 flex-1 resize-none bg-transparent py-2 text-base outline-none"
        />
        {vozAtiva && <Microfone texto={pergunta} setTexto={setPergunta} desabilitado={carregando} />}
        <button aria-label="Diagnosticar" disabled={carregando || !pergunta.trim()}
          className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-stone-900 text-white disabled:bg-stone-300">
          <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
            <path d="M12 19V5M5 12l7-7 7 7" />
          </svg>
        </button>
      </form>
      {carregando ? <Pensando fases={fases} inicio={inicio} /> : perguntas.length ? <Perguntas perguntas={perguntas} responder={(r) => enviar(pergunta, r)} /> : (
      <div className="mt-4 grid w-full max-w-3xl gap-2 sm:grid-cols-2">
        {EXEMPLOS.map((ex) => (
          <button type="button" key={ex} onClick={() => enviar(ex)} title={ex}
            className="rounded-xl border border-stone-200 bg-white px-4 py-2.5 text-left text-sm text-stone-600 hover:border-stone-400 hover:text-stone-900">
            {ex}
          </button>
        ))}
      </div>
      )}
      {erro && <p className="mt-6 rounded-lg bg-red-50 px-4 py-3 text-red-800">{erro}</p>}
      {!mocked && !carregando && <p className="mt-10 text-xs text-stone-500">Respostas fundamentadas em um grafo de conhecimento (Memgraph) via GraphRAG</p>}
    </div>
  );
}

/* ───────────── 2. Processamento: passos visuais para leigos ───────────── */
// O detalhe técnico de cada fase fica na aba Consulta; aqui só o essencial.
const PASSOS = [
  { n: 1, titulo: "Entendendo seu relato", fazendo: "Lendo o que você descreveu", feito: "Sintomas reconhecidos",
    icone: <path d="M21 12a8 8 0 0 1-11.6 7.1L4 20l1-4.6A8 8 0 1 1 21 12z" /> },
  { n: 2, titulo: "Procurando causas", fazendo: "Consultando defeitos conhecidos", feito: "Peças suspeitas",
    icone: <><circle cx="11" cy="11" r="7" /><path d="m20 20-3.5-3.5" /></> },
  { n: 3, titulo: "Montando o diagnóstico", fazendo: "Organizando testes e soluções", feito: "Pronto",
    icone: <path d="M9 18h6M10 21h4M12 3a6 6 0 0 0-4 10.5c.7.7 1 1.5 1 2.5h6c0-1 .3-1.8 1-2.5A6 6 0 0 0 12 3z" /> },
];

function Pensando({ fases, inicio }: { fases: Record<number, Evento>; inicio: number }) {
  const [agora, setAgora] = useState(inicio);
  useEffect(() => {
    const id = setInterval(() => setAgora(Date.now()), 500);
    return () => clearInterval(id);
  }, []);
  // Passo concluído vale 1, em andamento vale meio.
  const progresso = PASSOS.reduce((a, p) => a + (fases[p.n]?.estado === "ok" ? 1 : fases[p.n] ? 0.5 : 0), 0) / PASSOS.length;
  return (
    <div className="mt-8 w-full max-w-3xl" aria-live="polite">
      <ol className="grid gap-3 sm:grid-cols-3">
        {PASSOS.map(({ n, titulo, fazendo, feito, icone }) => {
          const ev = fases[n];
          const ok = ev?.estado === "ok";
          const rodando = ev && !ok;
          return (
            <li key={n} className={`rounded-2xl border p-4 transition-all duration-500 ${ok ? "border-emerald-200 bg-emerald-50/60"
              : rodando ? "border-amber-300 bg-white shadow-sm" : "border-stone-200 bg-white/60 opacity-60"}`}>
              <div className="flex items-center gap-3">
                <span className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-full ${ok ? "bg-emerald-600 text-white"
                  : rodando ? "bg-amber-100 text-amber-700" : "bg-stone-100 text-stone-400"}`}>
                  <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                    {ok ? <path d="m5 12 5 5 9-10" /> : icone}
                  </svg>
                </span>
                <div className="min-w-0">
                  <p className="font-medium leading-tight">{titulo}</p>
                  <p className="text-xs text-stone-500">
                    {ok ? (ev.itens && !ev.itens.length ? "Nada encontrado" : feito) : rodando ? <span className="piscar">{fazendo}…</span> : "Aguardando"}
                  </p>
                </div>
              </div>
              {ok && !!ev.itens?.length && (
                <div className="mt-3 flex flex-wrap gap-1.5">
                  {ev.itens.map((t, i) => (
                    <span key={t} className="surgir rounded-full bg-white px-2.5 py-1 text-xs text-stone-700 ring-1 ring-stone-200"
                      style={{ animationDelay: `${i * 80}ms` }}>{t}</span>
                  ))}
                </div>
              )}
            </li>
          );
        })}
      </ol>
      <div className="mt-5 h-1.5 overflow-hidden rounded-full bg-stone-200">
        <div className="h-full rounded-full bg-amber-500 transition-all duration-700" style={{ width: `${Math.max(5, progresso * 100)}%` }} />
      </div>
      <p className="mt-2 text-center text-xs tabular-nums text-stone-500">{Math.floor((agora - inicio) / 1000)}s</p>
    </div>
  );
}

/* ───────────── 3. Resultado: abas ───────────── */
function CausaCard({ c, i, explicacao }: { c: Causa; i: number; explicacao?: string }) {
  return (
    <article className="rounded-xl border border-stone-200 bg-white p-5" style={{ borderLeft: `6px solid ${calor(c.score)}` }}>
      <div className="flex items-start justify-between gap-3">
        <div>
          <p className="font-mono text-xs text-stone-500">#{i + 1} · {c.id} · {c.componente}</p>
          <h3 className="mt-0.5 text-lg font-semibold">{c.nome}</h3>
        </div>
        <span className="rounded-lg px-2.5 py-1 font-mono text-sm font-bold tabular-nums"
          style={{ background: calor(c.score), color: c.score > 0.6 ? "white" : "#1c1b19" }}>{pct(c.score)}</span>
      </div>
      <div className="mt-3 grid gap-5 md:grid-cols-3">
        <div>
          {explicacao && <p className="text-stone-700">{explicacao}</p>}
          <ul className="mt-2 rounded-lg bg-stone-50 p-2 font-mono text-xs text-stone-600">
            {c.evidencias.map((e) => <li key={e.sintoma}>({e.sintoma}) -[INDICA {e.prob}]→ ({c.id})</li>)}
            {c.contra?.map((e) => <li key={e.sintoma}>Você respondeu não: {e.sintoma} (baixa o score)</li>)}
          </ul>
        </div>
        <div>
          <p className="text-xs font-semibold uppercase tracking-wide text-stone-500">Como confirmar</p>
          <ul className="mt-1 list-disc pl-5 text-sm">{c.testes.map((t) => <li key={t.nome}>{t.nome}</li>)}</ul>
        </div>
        <div>
          <p className="text-xs font-semibold uppercase tracking-wide text-stone-500">Como resolver</p>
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
        </div>
      </div>
    </article>
  );
}

function Overview({ res, fases }: { res: Resultado; fases: Record<number, Evento> }) {
  const ranking = Object.entries(res.componentes).sort((a, b) => b[1] - a[1]);
  // Até 4 peças aparecem todas; acima disso, as 3 principais e "Outros" com a soma do resto (o total continua 100%).
  const resto = ranking.length > 4 ? ranking.slice(3) : [];
  const barras = ranking.slice(0, ranking.length - resto.length).map(([id, p]) => ({ nome: COMPONENTES[id], p, cor: calor(p), detalhe: "" }));
  if (resto.length) barras.push({ nome: "Outros", p: resto.reduce((a, [, p]) => a + p, 0), cor: "#a8a29e", detalhe: resto.map(([id]) => COMPONENTES[id]).join(", ") });
  const total = Object.values(fases).reduce((a, f) => a + (f.ms ?? 0), 0);
  return (
    <div className="grid gap-6 lg:grid-cols-3">
      {/* X: visualização (2 colunas × 2 linhas) */}
      <Card titulo="Visualização" className="lg:col-span-2 lg:row-span-2">
        <Pc probs={res.componentes} />
        <div className="mt-4 grid gap-x-6 gap-y-3 sm:grid-cols-2">
          {barras.map(({ nome, p, cor, detalhe }) => (
            <div key={nome} className="text-sm text-stone-500">
              <div className="flex justify-between"><span>{nome}</span><b className="tabular-nums">{pct(p)}</b></div>
              <div className="mt-1 h-2 rounded bg-stone-100"><div className="h-2 rounded" style={{ width: pct(p), background: cor }} /></div>
              {detalhe && <p className="mt-1 text-xs">{detalhe}</p>}
            </div>
          ))}
        </div>
        <div className="mt-4 flex items-center gap-3 text-xs text-stone-500">
          <span className="font-mono">0</span>
          <div className="h-2 flex-1 rounded" style={{ background: `linear-gradient(to right, ${calor(0.01)}, ${calor(0.5)}, ${calor(1)})` }} />
          <span className="font-mono">1</span>
          <span className="ml-3 inline-block h-3 w-3 rounded-sm border border-stone-500" style={{ background: calor(0) }} /> sem evidência
        </div>
      </Card>

      {/* Y: resumo */}
      <Card titulo="Resumo">
        <p className="leading-relaxed">{res.sintese.resumo}</p>
        <div className="mt-3 flex flex-wrap gap-2">
          {res.sintomas.map((s) => (
            <Chip key={s.id} className="bg-amber-100 text-amber-900"><span className="font-mono">{s.id}</span> {s.nome}</Chip>
          ))}
        </div>
        {res.sintese.recomendacao && (
          <div className="mt-4 rounded-lg border-2 border-emerald-600 bg-emerald-50 p-3">
            <p className="text-xs font-semibold uppercase tracking-widest text-emerald-800">Por onde começar</p>
            <p className="mt-1 text-sm text-emerald-950">{res.sintese.recomendacao}</p>
          </div>
        )}
      </Card>

      {/* Z: grafo acionado */}
      <Card titulo="Grafo acionado">
        <dl className="grid grid-cols-2 gap-3">
          {([
            ["Sintomas de entrada", res.grafo.sintomas],
            ["Arestas INDICA", res.grafo.arestasIndica],
            ["Causas alcançadas", res.grafo.causas],
            ["Componentes", res.grafo.componentes],
          ] as const).map(([k, v]) => (
            <div key={k} className="flex flex-col-reverse rounded-lg bg-stone-50 p-2">
              <dt className="text-xs text-stone-500">{k}</dt>
              <dd className="text-2xl font-semibold tabular-nums">{v}</dd>
            </div>
          ))}
        </dl>
        {res.modelo !== "Mocked" && <ul className="mt-3 flex flex-col gap-1 text-sm">
          {FASES.map(({ n, titulo, tipo }) => (
            <li key={n} className="flex justify-between gap-2">
              <span>{n}. {titulo} <span className="font-mono text-xs text-stone-500">{tipo}</span></span>
              <span className="font-mono text-xs tabular-nums text-stone-500">{seg(fases[n]?.ms)}</span>
            </li>
          ))}
          <li className="flex justify-between border-t border-stone-100 pt-1 font-medium">
            <span>Total</span><span className="font-mono text-xs tabular-nums">{seg(total)}</span>
          </li>
        </ul>}
      </Card>

      {/* W: causas prováveis, uma por linha */}
      {res.causas.map((c, i) => (
        <div key={c.id} className="lg:col-span-3"><CausaCard c={c} i={i} explicacao={res.sintese.explicacoes[c.id]} /></div>
      ))}
    </div>
  );
}

function Consulta({ res, fases }: { res: Resultado; fases: Record<number, Evento> }) {
  return (
    <div className="flex flex-col gap-6">
      <Card titulo="Pipeline GraphRAG">
        <ol className="flex flex-col gap-6">
          {FASES.map(({ n, titulo, tipo }) => {
            const ev = fases[n];
            return (
              <li key={n}>
                <div className="flex flex-wrap items-baseline gap-2">
                  <span className="flex h-6 w-6 items-center justify-center rounded-full bg-stone-900 text-xs font-bold text-white">{n}</span>
                  <h3 className="font-semibold">{titulo}</h3>
                  <span className="rounded bg-stone-100 px-1.5 py-0.5 font-mono text-xs text-stone-600">{tipo}</span>
                  <span className="font-mono text-xs text-stone-500">{seg(ev?.ms)}</span>
                </div>
                {ev && (
                  <div className="ml-8 mt-2 flex flex-col gap-2 text-sm">
                    <p className="text-stone-600"><b className="font-medium text-stone-800">Fazendo:</b> {ev.detalhe}</p>
                    {ev.codigo && <Codigo texto={ev.codigo} />}
                    <p className="text-stone-600"><b className="font-medium text-stone-800">Resultado:</b> {ev.resultado}</p>
                  </div>
                )}
              </li>
            );
          })}
        </ol>
      </Card>

      <div className="grid gap-6 lg:grid-cols-2">
        <Card titulo="Sintomas reconhecidos (nós de entrada)">
          <ul className="flex flex-col gap-2 text-sm">
            {res.sintomas.map((s) => (
              <li key={s.id}><span className="font-mono text-xs text-stone-500">{s.id}</span> <b className="font-medium">{s.nome}</b>
                <span className="text-stone-600"> · {s.descricao}</span></li>
            ))}
          </ul>
        </Card>
        <Card titulo="Caminhos percorridos e cálculo do score">
          <ul className="flex flex-col gap-3 font-mono text-xs text-stone-700">
            {res.causas.map((c) => (
              <li key={c.id}>
                {c.evidencias.map((e) => <div key={e.sintoma}>({e.sintoma}) -[INDICA {e.prob}]→ ({c.id})</div>)}
                <div className="text-stone-500">score = {c.contra ? "[" : ""}1 − {c.evidencias.map((e) => `(1 − ${e.prob})`).join(" × ")}{c.contra ? "]" : ""}{c.contra?.map((e) => ` × ${e.fator.toFixed(2)}`).join("")} = <b>{c.score.toFixed(2)}</b></div>
              </li>
            ))}
          </ul>
        </Card>
      </div>

      <Card titulo="Consulta Cypher completa">
        <Codigo texto={res.cypher.split("\n").map((l) => l.trim()).join("\n")} />
      </Card>
    </div>
  );
}

function Testes({ res }: { res: Resultado }) {
  const como = (nome: string) => res.causas.flatMap((c) => c.testes).find((t) => t.nome === nome)?.como;
  return (
    <div className="flex flex-col gap-6">
      {res.sintese.recomendacao && (
        <div className="rounded-xl border-2 border-emerald-600 bg-emerald-50 p-5">
          <h2 className="mb-1 text-xs font-semibold uppercase tracking-widest text-emerald-800">Por onde começar</h2>
          <p className="text-emerald-950">{res.sintese.recomendacao}</p>
        </div>
      )}
      <Card titulo="Plano de testes (do mais simples ao mais caro)">
        {res.sintese.passos.length ? (
          <ol className="flex flex-col gap-4">
            {res.sintese.passos.map((p, i) => (
              <li key={i} className="flex gap-3">
                <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-stone-900 text-sm font-bold text-white">{i + 1}</span>
                <div>
                  <p className="font-medium">{p.acao}
                    {p.causas.map((id) => <CausaChip key={id} id={id} c={res.causas.find((x) => x.id === id)} />)}
                  </p>
                  {como(p.acao) && <p className="mt-0.5 text-sm text-stone-700">{como(p.acao)}</p>}
                  <p className="mt-0.5 text-sm text-stone-500">{p.motivo}</p>
                </div>
              </li>
            ))}
          </ol>
        ) : <p className="text-stone-500">Nenhum teste sugerido para este relato.</p>}
      </Card>
    </div>
  );
}

/* ───────────── Página ───────────── */
export default function Home() {
  const [pergunta, setPergunta] = useState("");
  const [res, setRes] = useState<Resultado | null>(null);
  const [perguntas, setPerguntas] = useState<Pergunta[]>([]); // não vazio: relato vago, esperando respostas
  const [erro, setErro] = useState("");
  const [carregando, setCarregando] = useState(false);
  const [fases, setFases] = useState<Record<number, Evento>>({});
  const [inicio, setInicio] = useState(0);
  const [aba, setAba] = useState<Aba>("Overview");
  const [fluxoChat, setFluxoChat] = useState<PassoChat[][]>([]); // um grupo de passos por pergunta feita no chat

  const modoSalvo = useSyncExternalStore(() => () => {}, () => {
    try { return localStorage.getItem("mocked") !== "false"; } catch { return true; }
  }, () => true);
  const [modo, setModo] = useState<boolean>();
  const mocked = modo ?? modoSalvo;
  function mudarModo(valor: boolean) {
    setModo(valor);
    setErro("");
    setPerguntas([]);
    try { localStorage.setItem("mocked", String(valor)); } catch {}
  }

  const salva = useSyncExternalStore(() => () => {}, () => {
    try { return localStorage.getItem("narracao") === "true"; } catch { return false; }
  }, () => false);
  const [preferencia, setNarracao] = useState<boolean>();
  const vozSalva = useSyncExternalStore(() => () => {}, () => {
    try { return localStorage.getItem("recursosDeVoz") !== "false"; } catch { return true; }
  }, () => false);
  const [vozLocal, setVozLocal] = useState<boolean>();
  const vozAtiva = vozLocal ?? vozSalva;
  const narracao = vozAtiva && (preferencia ?? salva);
  const playerResumo = useRef<HTMLAudioElement>(null);
  const [solicitouAudio, setSolicitouAudio] = useState(false);
  const [voz, setVoz] = useState<{ audio?: string; local?: string; erro?: string }>({});
  const consulta = useRef<AbortController | null>(null);
  useEffect(() => {
    return () => consulta.current?.abort();
  }, []);

  function alterarVoz(valor: boolean) {
    setVozLocal(valor);
    try { localStorage.setItem("recursosDeVoz", String(valor)); } catch {}
    if (!valor) {
      playerResumo.current?.pause();
      setSolicitouAudio(false);
      if (res && solicitouAudio) consulta.current?.abort();
      setVoz({});
    }
  }

  function configurar(valor: boolean) {
    setNarracao(valor);
    try { localStorage.setItem("narracao", String(valor)); } catch {}
  }

  async function enviar(texto = pergunta, respostas?: Respostas) {
    if (!texto.trim() || carregando) return;
    consulta.current?.abort();
    const controle = new AbortController();
    consulta.current = controle;
    setSolicitouAudio(narracao);
    let recebeuResultado = false;
    setVoz({});
    setPergunta(texto);
    setCarregando(true);
    setErro("");
    setRes(null);
    setPerguntas([]);
    setFases({});
    setFluxoChat([]);
    setAba("Overview");
    setInicio(Date.now());
    try {
      if (mocked) {
        const exemplo = reconhecerExemplo(texto);
        if (!exemplo) {
          setErro("Não consegui identificar o problema. Descreva o sintoma principal e quando ele acontece ou escolha um dos exemplos.");
          return;
        }
        const resposta = await fetch("/api/mocked", { signal: controle.signal });
        if (!resposta.ok) throw new Error();
        const exemplos: Record<string, Resultado & { audioLocal: string }> = await resposta.json();
        if (!exemplos[exemplo]) throw new Error();
        if (narracao) setVoz({ local: exemplos[exemplo].audioLocal });
        setRes(exemplos[exemplo]);
        return;
      }
      const r = await fetch("/api/diagnose", { method: "POST", body: JSON.stringify({ pergunta: texto, respostas, narracao }), signal: controle.signal });
      if (!r.ok || !r.body) return setErro((await r.json()).erro);
      // Lê o NDJSON linha a linha: eventos de fase chegam ao vivo, o resultado no fim.
      const reader = r.body.pipeThrough(new TextDecoderStream()).getReader();
      let buf = "";
      const t0 = Date.now();
      const stream: { t: number; linha: string }[] = []; // cada linha recebida, crua, com o instante de chegada (debug)
      for (;;) {
        const { value, done } = await reader.read();
        if (done) break;
        buf += value;
        const linhas = buf.split("\n");
        buf = linhas.pop()!;
        for (const l of linhas.filter(Boolean)) {
          if (controle.signal.aborted) return;
          const ev = JSON.parse(l);
          if (ev.tipo === "narracao") {
            setVoz(ev);
            continue;
          }
          stream.push({ t: Date.now() - t0, linha: l });
          if (ev.tipo === "fase") setFases((f) => ({ ...f, [ev.fase]: ev }));
          else if (ev.tipo === "resultado") {
            recebeuResultado = true;
            setRes({ ...ev, stream });
            setCarregando(false);
          }
          else if (ev.tipo === "perguntas") setPerguntas(ev.perguntas);
          else if (ev.tipo === "erro") setErro(ev.erro);
        }
      }
    } catch {
      if (!controle.signal.aborted && !recebeuResultado) setErro("Falha de conexão com o servidor.");
    } finally {
      if (!controle.signal.aborted) {
        setCarregando(false);
        if (recebeuResultado && narracao)
          setVoz((v) => v.audio || v.erro ? v : { erro: "Narração indisponível." });
      }
    }
  }

  const configuracoes = <Configuracoes vozAtiva={vozAtiva} alterarVoz={alterarVoz} mocked={mocked} mudarModo={mudarModo} narracao={narracao} configurar={configurar} />;
  if (carregando || !res)
    return <main>{configuracoes}<Inicio vozAtiva={vozAtiva} mocked={mocked} perguntas={perguntas} pergunta={pergunta} setPergunta={(s) => { setPergunta(s); setPerguntas([]); }} enviar={enviar} erro={erro} carregando={carregando} fases={fases} inicio={inicio} /></main>;

  const simulado = res.modelo === "Mocked";
  const alertas = res.causas.filter((c) => c.alerta);
  return (
    <main className="mx-auto w-full max-w-6xl px-6 py-8">
      {configuracoes}
      <header className="flex flex-wrap items-start justify-between gap-4 pr-14">
        <div className="flex min-w-0 items-center gap-4">
          <Mascote humor={alertas.length ? "alerta" : "neutro"} className="h-20 w-auto shrink-0" />
          <div className="min-w-0">
          <p className="font-mono text-xs uppercase tracking-widest text-stone-500">Diagnóstico</p>
          <h1 className="mt-1 text-xl font-semibold">“{pergunta}”</h1>
          </div>
        </div>
        <button onClick={() => { consulta.current?.abort(); setVoz({}); setRes(null); setPergunta(""); setFases({}); setFluxoChat([]); }}
          className="rounded-lg border border-stone-300 bg-white px-4 py-2 text-sm font-medium hover:border-stone-800">
          Novo diagnóstico
        </button>
      </header>

      {narracao && solicitouAudio && (
        <div className="mt-4 flex flex-wrap items-center gap-3 text-sm text-stone-600">
          {voz.local || voz.audio ? (
            <AudioResumo player={playerResumo} automatico={aba !== "Chat"}
              src={voz.local ?? `data:audio/mpeg;base64,${voz.audio}`}
              falhou={() => setVoz({ erro: "Não foi possível reproduzir o áudio do resumo." })} />
          ) : <span role="status">{voz.erro || "Preparando narração do resumo…"}</span>}
        </div>
      )}

      {alertas.map((c) => (
        <div key={c.id} role="alert" className="mt-4 rounded-xl border-2 border-red-600 bg-red-50 p-4 font-medium text-red-900">
          ⚠ {c.alerta} <span className="font-normal">({c.nome})</span>
        </div>
      ))}

      <div role="tablist" aria-label="Seções do diagnóstico" className="mt-6 flex gap-1 overflow-x-auto border-b border-stone-200">
        {ABAS.filter(({ nome }) => !simulado || !["Consulta", "Arquitetura", "Chat"].includes(nome)).map(({ nome, icone }) => (
          <Fragment key={nome}>
          {/* Divisor: abas de uso à esquerda, abas técnicas (processo RAG/grafo) à direita */}
          {(nome === "Consulta" || nome === "Chat") && <span aria-hidden="true" className="mx-2 my-2 w-px self-stretch bg-stone-300" />}
          <button role="tab" aria-selected={aba === nome} onClick={() => setAba(nome)}
            className={`-mb-px flex items-center gap-2 border-b-2 px-4 py-2 text-sm font-medium ${aba === nome ? "border-stone-900 text-stone-900" : "border-transparent text-stone-500 hover:text-stone-800"}`}>
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">{icone}</svg>
            {nome}
          </button>
          </Fragment>
        ))}
      </div>

      <div role="tabpanel" className="mt-6">
        {aba === "Overview" && <Overview res={res} fases={fases} />}
        {aba === "Consulta" && <Consulta res={res} fases={fases} />}
        {aba === "Testes" && <Testes res={res} />}
        {aba === "Grafo" && <Grafo res={res} />}
        {aba === "Soluções" && <Solucoes res={res} />}
        {aba === "Arquitetura" && <Arquitetura res={res} fluxoChat={fluxoChat} />}
        {/* Escondido em vez de desmontado: a conversa continua ao trocar de aba */}
        {!simulado && <div hidden={aba !== "Chat"}><Chat res={res} pergunta={pergunta} onFluxo={(f) => setFluxoChat((g) => [...g, f])} /></div>}
      </div>
    </main>
  );
}
