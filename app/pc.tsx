// Ilustração de PC + notebook: cada peça é pintada pela probabilidade (0 a 1) de ser a origem do defeito.

export const COMPONENTES: Record<string, string> = {
  fonte: "Fonte", placa_mae: "Placa-mãe", cpu: "Processador", memoria: "Memória RAM", gpu: "Placa de vídeo",
  refrigeracao: "Refrigeração", bios: "BIOS/CMOS", armazenamento: "HD/SSD", tela: "Tela e cabos",
  sistema: "Sistema operacional", drivers: "Drivers", bateria: "Bateria", carregador: "Carregador",
  teclado: "Teclado e touchpad", portas: "Portas e conectores", carcaca: "Carcaça",
};

// Paleta neutra: só 3 cinzas (stone-100, stone-200, stone-500), sem preto.
const CLARO = "#f5f5f4"; // peças sem evidência
const MEDIO = "#e7e5e4"; // carcaças, molduras, suportes
const ESCURO = "#78716c"; // contornos, detalhes e texto

// 0 = amarelo claro, 1 = vermelho. Sem evidência = cinza claro.
export function calor(p?: number) {
  if (!p) return CLARO;
  return `hsl(${48 - 48 * p} 90% ${80 - 34 * p}%)`;
}

function Ventoinha({ cx, cy, r }: { cx: number; cy: number; r: number }) {
  return (
    <g fill="none" stroke={ESCURO} strokeWidth={1.5}>
      <circle cx={cx} cy={cy} r={r} />
      {[0, 72, 144, 216, 288].map((a) => (
        <ellipse key={a} cx={cx} cy={cy - r * 0.5} rx={r * 0.22} ry={r * 0.42} transform={`rotate(${a} ${cx} ${cy})`} />
      ))}
      <circle cx={cx} cy={cy} r={r * 0.18} fill={ESCURO} />
    </g>
  );
}

export function Pc({ probs }: { probs: Record<string, number> }) {
  const p = (id: string) => probs[id] ?? 0;
  // Atributos comuns de uma peça: cor de calor, contorno e brilho quando p >= 0,5.
  const peca = (id: string) => ({
    fill: calor(p(id)),
    stroke: p(id) ? "#b91c1c" : ESCURO,
    strokeWidth: p(id) >= 0.5 ? 2.5 : 1.2,
    filter: p(id) >= 0.5 ? "url(#brilho)" : undefined,
  });
  const dica = (id: string) => (
    <title>{`${COMPONENTES[id]}: ${p(id) ? Math.round(p(id) * 100) + "%" : "sem evidência"}`}</title>
  );
  // fundo = peça sobre a qual o texto fica; texto branco quando ela está bem vermelha.
  const rotulo = (x: number, y: number, t: string, id?: string, size = 12, anchor: "middle" | "start" | "end" = "middle", fundo = id) => (
    <text x={x} y={y} textAnchor={anchor} fontSize={size} fill={fundo && p(fundo) >= 0.6 ? "white" : ESCURO}
      fontWeight={id && p(id) >= 0.5 ? 700 : 500} style={{ pointerEvents: "none" }}>
      {t}{id && p(id) ? ` ${Math.round(p(id) * 100)}%` : ""}
    </text>
  );
  const detalhe = { fill: "none", stroke: ESCURO, strokeWidth: 1 };
  // Fios: só segmentos retos (H/V), cantos em 90°.
  const fio = { fill: "none", stroke: ESCURO, strokeWidth: 1.5, strokeLinejoin: "miter" as const };

  return (
    <svg viewBox="0 0 780 470" role="img" aria-label="Mapa de suspeita por componente" className="h-auto w-full">
      <defs>
        <filter id="brilho" x="-30%" y="-30%" width="160%" height="160%">
          <feDropShadow dx="0" dy="0" stdDeviation="5" floodColor="#dc2626" floodOpacity="0.7" />
        </filter>
      </defs>

      {/* ───── Monitor ───── */}
      <rect x="20" y="20" width="290" height="196" rx="12" fill={MEDIO} stroke={ESCURO} />
      <g {...peca("tela")}>{dica("tela")}<rect x="30" y="30" width="270" height="170" rx="4" /></g>
      <g {...peca("sistema")}>{dica("sistema")}
        <rect x="46" y="46" width="150" height="104" rx="6" />
        <rect x="30" y="184" width="270" height="16" />
      </g>
      <path d="M46 60 h150" {...detalhe} />
      {rotulo(121, 104, "Sistema", "sistema")}
      <g {...peca("drivers")}>{dica("drivers")}<rect x="162" y="92" width="122" height="80" rx="6" /></g>
      {[178, 208, 238].map((x) => (
        <g key={x} {...detalhe}>
          <rect x={x} y={104} width={18} height={14} rx={2} />
          <path d={`M${x + 4} 104v-4M${x + 9} 104v-4M${x + 14} 104v-4M${x + 4} 118v4M${x + 9} 118v4M${x + 14} 118v4`} />
        </g>
      ))}
      {rotulo(223, 150, "Drivers", "drivers")}
      {rotulo(292, 178, "Tela", "tela", 11, "end")}
      <rect x="146" y="216" width="38" height="28" fill={MEDIO} stroke={ESCURO} />
      <rect x="104" y="244" width="122" height="10" rx="5" fill={MEDIO} stroke={ESCURO} />

      {/* ───── Notebook ───── */}
      <g {...peca("carcaca")} fill={p("carcaca") ? calor(p("carcaca")) : MEDIO}>{dica("carcaca")}<rect x="44" y="300" width="180" height="104" rx="8" /></g>
      <rect x="52" y="308" width="164" height="88" rx="3" fill={CLARO} stroke={ESCURO} />
      <path d="M24 404 L246 404 L262 450 L8 450 Z" fill={MEDIO} stroke={ESCURO} />
      <g {...peca("bateria")}>{dica("bateria")}
        <rect x="40" y="414" width="132" height="28" rx="4" />
      </g>
      <path d="M84 414v28M128 414v28" {...detalhe} />
      {rotulo(106, 433, "Bateria", "bateria", 11)}
      {rotulo(134, 356, "Notebook", undefined, 11)}
      <g {...peca("teclado")}>{dica("teclado")}<rect x="178" y="414" width="44" height="28" rx="4" /></g>
      {rotulo(200, 432, "Tecl.", undefined, 10, "middle", "teclado")}
      <g {...peca("portas")}>{dica("portas")}<rect x="230" y="414" width="14" height="28" rx="2" /></g>
      <path d="M254 428 H289 V390" {...fio} />
      <g {...peca("carregador")}>{dica("carregador")}<rect x="258" y="356" width="62" height="34" rx="5" /></g>
      {rotulo(289, 377, "Carreg.", "carregador", 10)}
      <path d="M289 356 V332 H303" {...fio} />

      {/* ───── Gabinete ───── */}
      <rect x="350" y="12" width="420" height="450" rx="16" fill={MEDIO} stroke={ESCURO} />
      <rect x="360" y="22" width="400" height="430" rx="10" fill="white" stroke={ESCURO} />

      {/* cabo de vídeo: sai do monitor e entra pela traseira até a placa de vídeo */}
      <path d="M310 150 H335 V241 H420" {...fio} stroke={p("tela") ? calor(p("tela")) : ESCURO} strokeWidth={2}>
        {dica("tela")}
      </path>

      {/* Placa-mãe */}
      <g {...peca("placa_mae")}>{dica("placa_mae")}<rect x="428" y="32" width="262" height="298" rx="6" /></g>
      <path d="M440 190 h30 v40 M650 60 v80 h-20 M660 300 h-90 v-20 M450 300 h60" {...detalhe} />
      <rect x="430" y="40" width="14" height="110" fill={MEDIO} stroke={ESCURO} />
      <rect x="462" y="44" width="96" height="14" rx="2" fill={MEDIO} stroke={ESCURO} />
      <rect x="448" y="62" width="12" height="92" rx="2" fill={MEDIO} stroke={ESCURO} />
      <rect x="610" y="282" width="30" height="26" rx="3" fill={MEDIO} stroke={ESCURO} />
      {rotulo(484, 322, "Placa-mãe", "placa_mae", 11)}

      {/* CPU */}
      <g {...peca("cpu")}>{dica("cpu")}<rect x="472" y="68" width="84" height="84" rx="4" /></g>
      <rect x="490" y="86" width="48" height="48" rx="2" {...detalhe} />
      {rotulo(514, 115, "CPU", "cpu")}

      {/* RAM */}
      <g {...peca("memoria")}>{dica("memoria")}
        {[574, 590, 606, 622].map((x) => <rect key={x} x={x} y={52} width={11} height={118} rx={2} />)}
      </g>
      {[574, 590, 606, 622].flatMap((x) => [64, 88, 112, 136].map((y) => (
        <rect key={`${x}-${y}`} x={x + 2.5} y={y} width={6} height={14} {...detalhe} />
      )))}
      {rotulo(603, 188, "RAM", "memoria", 12, "middle", "placa_mae")}

      {/* BIOS + CMOS */}
      <g {...peca("bios")}>{dica("bios")}
        <rect x="648" y="196" width="30" height="22" rx="2" />
        <circle cx="663" cy="250" r="13" />
      </g>
      <text x="663" y="254" textAnchor="middle" fontSize={11} fill={ESCURO}>+</text>
      {rotulo(663, 236, "BIOS", "bios", 10, "middle", "placa_mae")}

      {/* Placa de vídeo */}
      <rect x="420" y="210" width="8" height="62" fill={MEDIO} stroke={ESCURO} />
      <g {...peca("gpu")}>{dica("gpu")}<rect x="428" y="214" width="204" height="54" rx="6" /></g>
      <Ventoinha cx={480} cy={241} r={20} />
      <Ventoinha cx={580} cy={241} r={20} />
      {rotulo(530, 286, "Placa de vídeo", "gpu", 11, "middle", "placa_mae")}

      {/* Refrigeração: um cooler (exaustor traseiro) */}
      <g {...peca("refrigeracao")}>{dica("refrigeracao")}
        <rect x="364" y="44" width="58" height="58" rx="6" />
      </g>
      <Ventoinha cx={393} cy={73} r={23} />
      {rotulo(393, 118, "Cooler", "refrigeracao", 11, "middle", "")}

      {/* Fonte + cabos */}
      {/* cabos da fonte: 24 pinos pela borda direita da placa; PCIe sobe pela margem esquerda até a placa de vídeo */}
      <path d="M560 358 V345 H697 V180 H690" {...fio} />
      <path d="M440 358 V268" {...fio} />
      <g {...peca("fonte")}>{dica("fonte")}<rect x="368" y="358" width="216" height="84" rx="6" /></g>
      <circle cx="420" cy="400" r="28" {...detalhe} strokeWidth={1.5} />
      <path d="M392 400h56M420 372v56M400 380l40 40M440 380l-40 40" {...detalhe} />
      {rotulo(516, 405, "Fonte", "fonte")}

      {/* Armazenamento */}
      <g {...peca("armazenamento")}>{dica("armazenamento")}<rect x="600" y="358" width="150" height="84" rx="6" /></g>
      <circle cx="640" cy="400" r="26" {...detalhe} strokeWidth={1.5} />
      <circle cx="640" cy="400" r="4" fill={ESCURO} />
      <path d="M640 400 L668 384" {...detalhe} strokeWidth={2} />
      {rotulo(708, 405, "HD/SSD", "armazenamento")}
    </svg>
  );
}
