// Ilustração de PC + notebook: cada peça é pintada pela probabilidade (0 a 1) de ser a origem do defeito.

export const COMPONENTES: Record<string, string> = {
  fonte: "Fonte", placa_mae: "Placa-mãe", cpu: "Processador", memoria: "Memória RAM", gpu: "Placa de vídeo",
  refrigeracao: "Refrigeração", bios: "BIOS/CMOS", armazenamento: "HD/SSD", tela: "Tela e cabos",
  sistema: "Sistema operacional", drivers: "Drivers", bateria: "Bateria", carregador: "Carregador",
};

// 0 = amarelo claro, 1 = vermelho. Sem evidência = cinza.
export function calor(p?: number) {
  if (!p) return "#e7e5e4";
  return `hsl(${48 - 48 * p} 90% ${80 - 34 * p}%)`;
}

const NEUTRO = "#57534e";

function Ventoinha({ cx, cy, r, cor = "#44403c" }: { cx: number; cy: number; r: number; cor?: string }) {
  return (
    <g>
      <circle cx={cx} cy={cy} r={r} fill="#292524" opacity={0.15} />
      <g>
        {[0, 72, 144, 216, 288].map((a) => (
          <ellipse key={a} cx={cx} cy={cy - r * 0.5} rx={r * 0.22} ry={r * 0.46} fill={cor} opacity={0.75}
            transform={`rotate(${a} ${cx} ${cy})`} />
        ))}
      </g>
      <circle cx={cx} cy={cy} r={r * 0.2} fill="#1c1917" />
    </g>
  );
}

export function Pc({ probs }: { probs: Record<string, number> }) {
  const p = (id: string) => probs[id] ?? 0;
  // Atributos comuns de uma peça: cor de calor, contorno e brilho quando p >= 0,5.
  const peca = (id: string) => ({
    fill: calor(p(id)),
    stroke: p(id) ? "#7c2d12" : "#a8a29e",
    strokeWidth: p(id) >= 0.5 ? 2.5 : 1.2,
    filter: p(id) >= 0.5 ? "url(#brilho)" : undefined,
  });
  const dica = (id: string) => (
    <title>{`${COMPONENTES[id]}: ${p(id) ? Math.round(p(id) * 100) + "%" : "sem evidência"}`}</title>
  );
  const rotulo = (x: number, y: number, t: string, id?: string, size = 12, anchor: "middle" | "start" | "end" = "middle") => (
    <text x={x} y={y} textAnchor={anchor} fontSize={size} fill="#1c1b19" stroke="white" strokeWidth={3}
      paintOrder="stroke" fontWeight={id && p(id) >= 0.5 ? 700 : 500} style={{ pointerEvents: "none" }}>
      {t}{id && p(id) ? ` ${Math.round(p(id) * 100)}%` : ""}
    </text>
  );

  return (
    <svg viewBox="0 0 780 470" role="img" aria-label="Mapa de suspeita por componente" className="h-auto w-full">
      <defs>
        <filter id="brilho" x="-30%" y="-30%" width="160%" height="160%">
          <feDropShadow dx="0" dy="0" stdDeviation="5" floodColor="#dc2626" floodOpacity="0.7" />
        </filter>
        <linearGradient id="vidro" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#fafaf9" />
          <stop offset="1" stopColor="#e7e5e4" />
        </linearGradient>
      </defs>

      {/* ───── Monitor ───── */}
      <rect x="20" y="20" width="290" height="196" rx="12" fill="#1f1d1b" />
      <g {...peca("tela")}>{dica("tela")}<rect x="30" y="30" width="270" height="170" rx="4" /></g>
      <g {...peca("sistema")}>{dica("sistema")}
        <rect x="46" y="46" width="150" height="104" rx="6" />
        <rect x="30" y="184" width="270" height="16" />
      </g>
      <rect x="46" y="46" width="150" height="14" rx="6" fill="#1c1917" opacity={0.15} />
      {rotulo(121, 104, "Sistema", "sistema")}
      <g {...peca("drivers")}>{dica("drivers")}<rect x="162" y="92" width="122" height="80" rx="6" /></g>
      {[178, 208, 238].map((x) => (
        <g key={x} fill="none" stroke={NEUTRO} strokeWidth={1.5} opacity={0.6}>
          <rect x={x} y={104} width={18} height={14} rx={2} />
          <path d={`M${x + 4} 104v-4M${x + 9} 104v-4M${x + 14} 104v-4M${x + 4} 118v4M${x + 9} 118v4M${x + 14} 118v4`} />
        </g>
      ))}
      {rotulo(223, 150, "Drivers", "drivers")}
      {rotulo(292, 178, "Tela", "tela", 11, "end")}
      <rect x="146" y="216" width="38" height="28" fill="#44403c" />
      <rect x="104" y="244" width="122" height="10" rx="5" fill="#44403c" />
      {/* cabo de vídeo até a placa de vídeo */}
      <path d="M300 150 C 340 150, 330 250, 386 254" fill="none" stroke={p("tela") ? calor(p("tela")) : "#a8a29e"} strokeWidth={4} strokeLinecap="round">
        {dica("tela")}
      </path>

      {/* ───── Notebook ───── */}
      <rect x="44" y="300" width="180" height="104" rx="8" fill="#3f3c39" />
      <rect x="52" y="308" width="164" height="88" rx="3" fill="#78716c" />
      <path d="M24 404 L246 404 L262 450 L8 450 Z" fill="#d6d3d1" stroke="#a8a29e" />
      <g {...peca("bateria")}>{dica("bateria")}
        <rect x="40" y="414" width="132" height="28" rx="4" />
        <path d="M84 414v28M128 414v28" stroke={NEUTRO} strokeOpacity={0.4} />
      </g>
      {rotulo(106, 433, "Bateria", "bateria", 11)}
      {rotulo(134, 356, "Notebook", undefined, 11)}
      <path d="M246 428 C 262 428, 262 392, 274 392" fill="none" stroke={NEUTRO} strokeWidth={2.5} />
      <g {...peca("carregador")}>{dica("carregador")}<rect x="258" y="356" width="62" height="34" rx="5" /></g>
      {rotulo(289, 377, "Carreg.", "carregador", 10)}
      <path d="M289 356 v-24 h14" fill="none" stroke={NEUTRO} strokeWidth={2.5} />

      {/* ───── Gabinete ───── */}
      <rect x="350" y="12" width="420" height="450" rx="16" fill="#292524" />
      <rect x="360" y="22" width="400" height="430" rx="10" fill="url(#vidro)" />

      {/* Placa-mãe */}
      <g {...peca("placa_mae")} opacity={0.9}>{dica("placa_mae")}<rect x="428" y="32" width="262" height="298" rx="6" /></g>
      <path d="M440 190 h30 v40 M650 60 v80 h-20 M660 300 h-90 v-20 M450 300 h60" fill="none" stroke={NEUTRO} strokeOpacity={0.25} />
      <rect x="430" y="40" width="14" height="110" fill="#44403c" />
      <rect x="462" y="44" width="96" height="14" rx="2" fill="#44403c" />
      <rect x="448" y="62" width="12" height="92" rx="2" fill="#44403c" />
      <rect x="610" y="282" width="30" height="26" rx="3" fill="#44403c" />
      {rotulo(484, 322, "Placa-mãe", "placa_mae", 11)}

      {/* CPU */}
      <g {...peca("cpu")}>{dica("cpu")}<rect x="472" y="68" width="84" height="84" rx="4" /></g>
      <rect x="490" y="86" width="48" height="48" rx="2" fill="none" stroke={NEUTRO} strokeOpacity={0.5} />
      {rotulo(514, 115, "CPU", "cpu")}

      {/* RAM */}
      <g {...peca("memoria")}>{dica("memoria")}
        {[574, 590, 606, 622].map((x) => <rect key={x} x={x} y={52} width={11} height={118} rx={2} />)}
      </g>
      {[574, 590, 606, 622].flatMap((x) => [64, 88, 112, 136].map((y) => (
        <rect key={`${x}-${y}`} x={x + 2.5} y={y} width={6} height={14} fill={NEUTRO} opacity={0.35} />
      )))}
      {rotulo(603, 188, "RAM", "memoria")}

      {/* BIOS + CMOS */}
      <g {...peca("bios")}>{dica("bios")}
        <rect x="648" y="196" width="30" height="22" rx="2" />
        <circle cx="663" cy="250" r="13" />
      </g>
      <text x="663" y="254" textAnchor="middle" fontSize={11} fill={NEUTRO}>+</text>
      {rotulo(663, 236, "BIOS", "bios", 10)}

      {/* Placa de vídeo */}
      <rect x="420" y="210" width="8" height="62" fill="#a8a29e" />
      <g {...peca("gpu")}>{dica("gpu")}<rect x="428" y="214" width="204" height="54" rx="6" /></g>
      <Ventoinha cx={480} cy={241} r={21} />
      <Ventoinha cx={580} cy={241} r={21} />
      {rotulo(530, 286, "Placa de vídeo", "gpu", 11)}

      {/* Refrigeração: exaustor traseiro + 3 frontais */}
      <g {...peca("refrigeracao")}>{dica("refrigeracao")}
        <rect x="364" y="44" width="58" height="58" rx="6" />
        {[60, 160, 260].map((y) => <rect key={y} x="704" y={y} width="52" height="80" rx="6" />)}
      </g>
      <Ventoinha cx={393} cy={73} r={24} />
      {[100, 200, 300].map((y) => <Ventoinha key={y} cx={730} cy={y} r={22} />)}
      {rotulo(393, 118, "Cooler", "refrigeracao", 11)}
      {rotulo(730, 54, "Coolers", undefined, 11)}

      {/* Fonte + cabos */}
      <path d="M520 360 C 520 330, 690 330, 688 180 M470 360 C 470 330, 600 300, 610 268" fill="none" stroke={NEUTRO} strokeWidth={4} opacity={0.6} />
      <g {...peca("fonte")}>{dica("fonte")}<rect x="368" y="358" width="216" height="84" rx="6" /></g>
      <circle cx="420" cy="400" r="28" fill="none" stroke={NEUTRO} strokeOpacity={0.45} strokeWidth={2} />
      <path d="M392 400h56M420 372v56M400 380l40 40M440 380l-40 40" stroke={NEUTRO} strokeOpacity={0.3} />
      {rotulo(516, 405, "Fonte", "fonte")}

      {/* Armazenamento */}
      <g {...peca("armazenamento")}>{dica("armazenamento")}<rect x="600" y="358" width="150" height="84" rx="6" /></g>
      <circle cx="640" cy="400" r="26" fill="none" stroke={NEUTRO} strokeOpacity={0.45} strokeWidth={2} />
      <circle cx="640" cy="400" r="4" fill={NEUTRO} opacity={0.5} />
      <path d="M640 400 L668 384" stroke={NEUTRO} strokeOpacity={0.6} strokeWidth={2} />
      {rotulo(708, 405, "HD/SSD", "armazenamento")}
    </svg>
  );
}
