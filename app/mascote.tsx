"use client";
import { useEffect, useState } from "react";

// Mascote: rato robô cujo corpo é um mouse. A rodinha de scroll é o LED de status.
export type Humor = "neutro" | "analisando" | "alerta";

const ESCURO = "#1C1917";
const CLARO = "#F5F5F4";
const ROUPA = "#475569";
const LED: Record<Humor, string> = { neutro: "#F59E0B", analisando: "#60A5FA", alerta: "#DC2626" };

// Membro com contorno: traço escuro grosso por baixo, claro por cima.
function Membro({ d }: { d: string }) {
  return (
    <>
      <path d={d} fill="none" stroke={ESCURO} strokeWidth="16" strokeLinecap="round" />
      <path d={d} fill="none" stroke={CLARO} strokeWidth="9" strokeLinecap="round" />
    </>
  );
}

function Rosto({ humor, feliz }: { humor: Humor; feliz: boolean }) {
  if (feliz)
    return (
      <>
        <path d="M306 184 Q 314 170 322 184 M358 184 Q 366 170 374 184" fill="none" stroke={ESCURO} strokeWidth="4" strokeLinecap="round" />
        <ellipse cx="340" cy="203" rx="6.5" ry="4.5" fill={ESCURO} />
        <path d="M324 212 Q 340 234 356 212 Z" fill={ESCURO} />
      </>
    );
  if (humor === "analisando")
    return (
      <>
        <rect x="314" y="176" width="16" height="9" rx="4.5" fill={ESCURO} />
        <rect x="364" y="176" width="16" height="9" rx="4.5" fill={ESCURO} />
        <ellipse cx="340" cy="203" rx="6.5" ry="4.5" fill={ESCURO} />
        <path d="M330 218 H 350" stroke={ESCURO} strokeWidth="3.5" strokeLinecap="round" />
      </>
    );
  if (humor === "alerta")
    return (
      <>
        <circle cx="314" cy="180" r="11" fill={CLARO} stroke={ESCURO} strokeWidth="3" />
        <circle cx="366" cy="180" r="11" fill={CLARO} stroke={ESCURO} strokeWidth="3" />
        <circle cx="314" cy="180" r="4" fill={ESCURO} />
        <circle cx="366" cy="180" r="4" fill={ESCURO} />
        <ellipse cx="340" cy="203" rx="6.5" ry="4.5" fill={ESCURO} />
        <ellipse cx="340" cy="221" rx="5" ry="6" fill={ESCURO} />
      </>
    );
  return (
    <>
      <rect x="308" y="168" width="13" height="22" rx="6.5" fill={ESCURO} />
      <rect x="359" y="168" width="13" height="22" rx="6.5" fill={ESCURO} />
      <ellipse cx="340" cy="203" rx="6.5" ry="4.5" fill={ESCURO} />
      <path d="M327 213 Q 340 226 353 213" fill="none" stroke={ESCURO} strokeWidth="3.5" strokeLinecap="round" />
    </>
  );
}

// Clique: pula e sorri por um instante, em qualquer lugar onde aparece.
export function Mascote({ humor = "neutro", className = "" }: { humor?: Humor; className?: string }) {
  const [pulos, setPulos] = useState(0);
  const [feliz, setFeliz] = useState(false);
  useEffect(() => {
    if (!feliz) return;
    const t = setTimeout(() => setFeliz(false), 700);
    return () => clearTimeout(t);
  }, [feliz, pulos]);
  return (
    <button type="button" aria-label="Mascote" onClick={() => { setPulos((n) => n + 1); setFeliz(true); }}
      className={`shrink-0 cursor-pointer ${className}`}>
    <svg key={pulos} viewBox="205 75 365 300" className={`h-full w-auto ${pulos ? "pular" : ""}`} aria-hidden="true">
      <defs><clipPath id="mascote-corpo"><ellipse cx="340" cy="200" rx="85" ry="115" /></clipPath></defs>
      {/* rabo: cabo USB */}
      <path d="M415 275 C 455 305, 480 310, 492 285 S 520 245, 545 260" fill="none" stroke={ESCURO} strokeWidth="4" strokeLinecap="round" />
      <rect x="538" y="253" width="22" height="13" rx="3" fill={ESCURO} transform="rotate(35 549 259)" />
      {/* pernas */}
      <Membro d="M315 300 L 312 352" />
      <Membro d="M365 300 L 368 352" />
      <ellipse cx="306" cy="362" rx="20" ry="9" fill={ESCURO} />
      <ellipse cx="374" cy="362" rx="20" ry="9" fill={ESCURO} />
      {/* braços: o direito acena quando neutro */}
      <Membro d="M262 245 Q 235 262 226 292" />
      <circle cx="225" cy="300" r="11" fill={CLARO} stroke={ESCURO} strokeWidth="3" />
      <g className={humor === "neutro" ? "acenar" : undefined} style={{ transformOrigin: "418px 238px" }}>
        <Membro d="M418 238 Q 448 222 456 188" />
        <circle cx="458" cy="180" r="11" fill={CLARO} stroke={ESCURO} strokeWidth="3" />
      </g>
      {/* orelhas */}
      {[272, 408].map((x) => (
        <g key={x}>
          <circle cx={x} cy="108" r="26" fill={CLARO} stroke={ESCURO} strokeWidth="4" />
          <circle cx={x} cy="108" r="11" fill="#FBBF24" />
        </g>
      ))}
      {/* corpo-mouse com macacão na metade de baixo */}
      <ellipse cx="340" cy="200" rx="85" ry="115" fill={CLARO} />
      <g clipPath="url(#mascote-corpo)">
        <rect x="250" y="240" width="180" height="90" fill={ROUPA} />
        <rect x="250" y="252" width="180" height="9" fill={ESCURO} />
      </g>
      <rect x="332" y="250" width="16" height="13" rx="2" fill="#F59E0B" stroke={ESCURO} strokeWidth="2" />
      <rect x="374" y="262" width="8" height="18" rx="3" fill="#F59E0B" stroke={ESCURO} strokeWidth="2" />
      <rect x="366" y="276" width="26" height="22" rx="3" fill="#334155" stroke={ESCURO} strokeWidth="2.5" />
      <ellipse cx="340" cy="200" rx="85" ry="115" fill="none" stroke={ESCURO} strokeWidth="4" />
      {/* divisão dos botões + rodinha (LED de status) */}
      <line x1="340" y1="85" x2="340" y2="108" stroke={ESCURO} strokeWidth="3" />
      <rect x="331" y="108" width="18" height="30" rx="9" fill={LED[humor]} stroke={ESCURO} strokeWidth="3"
        className={humor === "analisando" ? "piscar" : undefined} />
      <line x1="340" y1="138" x2="340" y2="150" stroke={ESCURO} strokeWidth="3" />
      {/* bigodes */}
      {[[295, 270], [385, 410]].map(([a, b]) => (
        <g key={a} stroke={ESCURO} strokeWidth="3" strokeLinecap="round">
          <line x1={a} y1="198" x2={b} y2="192" />
          <line x1={a} y1="208" x2={b} y2="212" />
        </g>
      ))}
      <Rosto humor={humor} feliz={feliz} />
    </svg>
    </button>
  );
}
