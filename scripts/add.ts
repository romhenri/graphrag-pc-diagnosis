// Adiciona nós e relações à base de conhecimento. Os CSVs de data/ são a fonte de verdade (o load apaga e recria o grafo
// a partir deles), então o script grava no CSV, depois de validar, e opcionalmente recarrega o Memgraph.
//
// Uso:  npm run add -- <tipo> campo=valor ... [--carregar]
//   npm run add -- sintoma nome="Tela congela" descricao="A imagem para e nada responde"     (id gerado: S32)
//   npm run add -- indica sintoma=S32 causa=C14 prob=0.6
//   npm run add -- resolve causa=C14 solucao=X15 custo=0 dificuldade=1 --carregar
//   npm run add                                                                               (lista tipos e campos)
import { execSync } from "node:child_process";
import { appendFileSync, readFileSync } from "node:fs";

export type Tipo = "fonte" | "componente" | "sintoma" | "causa" | "teste" | "solucao" | "indica" | "confirma" | "resolve";

type Spec = {
  arquivo: string;
  colunas: string[];
  opcionais?: string[];
  prefixo?: string;                                 // nós com id gerado (S, C, T, X, F); componentes usam id livre
  refs?: Record<string, Tipo>;                      // campo -> tipo do nó referenciado (tem que existir)
  chave?: string[];                                 // relações: campos que não podem se repetir juntos
  numeros?: Record<string, [min: number, max: number, inteiro: boolean]>;
};

export const TIPOS = {
  fonte: { arquivo: "fontes", colunas: ["id", "titulo", "url"], prefixo: "F" },
  componente: { arquivo: "componentes", colunas: ["id", "nome", "parte_de"], opcionais: ["parte_de"], refs: { parte_de: "componente" } },
  sintoma: { arquivo: "sintomas", colunas: ["id", "nome", "descricao"], prefixo: "S" },
  causa: {
    arquivo: "causas", colunas: ["id", "nome", "componente", "alerta", "fonte"], opcionais: ["alerta"], prefixo: "C",
    refs: { componente: "componente", fonte: "fonte" },
  },
  teste: { arquivo: "testes", colunas: ["id", "nome", "como", "fonte"], prefixo: "T", refs: { fonte: "fonte" } },
  solucao: { arquivo: "solucoes", colunas: ["id", "nome", "fonte"], prefixo: "X", refs: { fonte: "fonte" } },
  // Relações. INDICA: Sintoma -> Causa com peso; CONFIRMADA_POR: Causa -> Teste; RESOLVIDA_POR: Causa -> Solução.
  indica: { arquivo: "indica", colunas: ["sintoma", "causa", "prob"], refs: { sintoma: "sintoma", causa: "causa" }, chave: ["sintoma", "causa"], numeros: { prob: [0, 1, false] } },
  confirma: { arquivo: "confirma", colunas: ["causa", "teste"], refs: { causa: "causa", teste: "teste" }, chave: ["causa", "teste"] },
  resolve: {
    arquivo: "resolve", colunas: ["causa", "solucao", "custo", "dificuldade"], refs: { causa: "causa", solucao: "solucao" }, chave: ["causa", "solucao"],
    numeros: { custo: [0, 3, true], dificuldade: [1, 3, true] },
  },
} satisfies Record<Tipo, Spec>;

type Linha = Record<string, string>;
export const lerCsv = (dir: string, arquivo: string): Linha[] => {
  const [cab, ...linhas] = readFileSync(`${dir}/${arquivo}.csv`, "utf8").trim().split("\n");
  const cols = cab.split(";");
  return linhas.map((l) => Object.fromEntries(l.split(";").map((v, i) => [cols[i], v.trim()])));
};

// Valida e devolve a linha pronta para gravar (com id gerado, se faltava). Lança Error com todos os problemas de uma vez.
export function validar(tipo: string, campos: Linha, dir = "data"): Linha {
  if (!(tipo in TIPOS)) throw new Error(`Tipo desconhecido "${tipo}". Use: ${Object.keys(TIPOS).join(", ")}`);
  const spec: Spec = TIPOS[tipo as Tipo];
  const existentes = lerCsv(dir, spec.arquivo);
  const linha: Linha = Object.fromEntries(Object.entries(campos).map(([k, v]) => [k, v.trim()]));
  const erros: string[] = [];

  for (const k of Object.keys(linha)) if (!spec.colunas.includes(k)) erros.push(`campo desconhecido "${k}" (campos de ${tipo}: ${spec.colunas.join(", ")})`);
  for (const [k, v] of Object.entries(linha)) if (/[;\n\r]/.test(v)) erros.push(`"${k}" não pode conter ";" nem quebra de linha`);

  // id: gerado em sequência para tipos com prefixo; obrigatório e em snake_case para componentes.
  if (spec.colunas.includes("id")) {
    if (!linha.id && spec.prefixo) {
      const ns = existentes.map((r) => Number(r.id.slice(1))).filter(Number.isFinite);
      linha.id = spec.prefixo + String(Math.max(0, ...ns) + 1).padStart(2, "0");
    } else if (spec.prefixo && !new RegExp(`^${spec.prefixo}\\d{2,}$`).test(linha.id)) erros.push(`id de ${tipo} deve ser ${spec.prefixo} seguido de números (ex.: ${spec.prefixo}07)`);
    else if (!spec.prefixo && !/^[a-z][a-z0-9_]*$/.test(linha.id ?? "")) erros.push(`id de ${tipo} é obrigatório, em snake_case (ex.: placa_mae)`);
    if (existentes.some((r) => r.id === linha.id)) erros.push(`já existe ${tipo} com id ${linha.id}`);
  }

  for (const c of spec.colunas) if (c !== "id" && !linha[c] && !spec.opcionais?.includes(c)) erros.push(`falta o campo "${c}"`);
  for (const [c, [min, max, inteiro]] of Object.entries(spec.numeros ?? {})) {
    const n = Number(linha[c]);
    if (linha[c] && (!Number.isFinite(n) || n < min || n > max || (inteiro && !Number.isInteger(n))))
      erros.push(`"${c}" deve ser ${inteiro ? "inteiro" : "número"} entre ${min} e ${max}`);
  }
  if (tipo === "fonte" && linha.url && !/^https?:\/\//.test(linha.url)) erros.push(`url deve começar com http:// ou https://`);

  for (const [c, alvo] of Object.entries(spec.refs ?? {})) {
    if (!linha[c]) continue;
    const ids = new Set(lerCsv(dir, TIPOS[alvo].arquivo).map((r) => r.id));
    if (!ids.has(linha[c])) erros.push(`${alvo} "${linha[c]}" não existe (campo ${c})`);
  }
  if (spec.chave && existentes.some((r) => spec.chave!.every((k) => r[k] === linha[k])))
    erros.push(`a relação ${spec.chave.map((k) => linha[k]).join(" -> ")} já existe em ${spec.arquivo}.csv`);

  if (erros.length) throw new Error(`Não adicionado:\n- ${erros.join("\n- ")}`);
  return Object.fromEntries(spec.colunas.map((c) => [c, linha[c] ?? ""]));
}

// Valida e acrescenta a linha ao CSV. Devolve a linha gravada.
export function adicionar(tipo: string, campos: Linha, dir = "data"): Linha {
  const linha = validar(tipo, campos, dir);
  const spec: Spec = TIPOS[tipo as Tipo];
  appendFileSync(`${dir}/${spec.arquivo}.csv`, spec.colunas.map((c) => linha[c]).join(";") + "\n");
  return linha;
}

// Avisos do que ainda falta para o nó ser útil (não impedem a gravação).
export function pendencias(tipo: string, linha: Linha, dir = "data"): string[] {
  const tem = (arquivo: string, campo: string) => lerCsv(dir, arquivo).some((r) => r[campo] === linha.id);
  if (tipo === "causa") return [
    ...(!tem("confirma", "causa") ? [`adicione um teste: npm run add -- confirma causa=${linha.id} teste=T..  (o load falha sem ele)`] : []),
    ...(!tem("resolve", "causa") ? [`adicione uma solução: npm run add -- resolve causa=${linha.id} solucao=X.. custo=0..3 dificuldade=1..3  (o load falha sem ela)`] : []),
    ...(!tem("indica", "causa") ? [`ligue sintomas a ela: npm run add -- indica sintoma=S.. causa=${linha.id} prob=0..1`] : []),
  ];
  if (tipo === "sintoma" && !tem("indica", "sintoma")) return [`ligue-o a causas: npm run add -- indica sintoma=${linha.id} causa=C.. prob=0..1  (sem INDICA ele não muda nenhum diagnóstico)`];
  if ((tipo === "teste" || tipo === "solucao") && !tem(tipo === "teste" ? "confirma" : "resolve", tipo))
    return [`ligue-o a uma causa: npm run add -- ${tipo === "teste" ? "confirma" : "resolve"} causa=C.. ${tipo}=${linha.id}${tipo === "solucao" ? " custo=0..3 dificuldade=1..3" : ""}`];
  return [];
}

function ajuda() {
  console.log("Uso: npm run add -- <tipo> campo=valor ... [--carregar]\n");
  for (const [tipo, s] of Object.entries(TIPOS) as [Tipo, Spec][]) {
    const campos = s.colunas.map((c) => (c === "id" && s.prefixo ? `[id=${s.prefixo}..]` : s.opcionais?.includes(c) ? `[${c}=]` : `${c}=`));
    console.log(`  ${tipo.padEnd(11)} ${campos.join(" ")}`);
  }
  console.log("\ncusto: 0 grátis · 1 baixo · 2 médio · 3 alto    dificuldade: 1 leigo · 2 intermediário · 3 técnico");
  console.log("--carregar recria o grafo no Memgraph (npm run load) depois de gravar.");
}

if (process.argv[1]?.endsWith("add.ts")) {
  const args = process.argv.slice(2);
  const carregar = args.includes("--carregar");
  const [tipo, ...pares] = args.filter((a) => a !== "--carregar");
  if (!tipo) {
    ajuda();
  } else {
    try {
      const campos = Object.fromEntries(pares.map((p) => {
        const i = p.indexOf("=");
        if (i < 1) throw new Error(`Argumento "${p}" fora do formato campo=valor`);
        return [p.slice(0, i), p.slice(i + 1)];
      }));
      const linha = adicionar(tipo, campos);
      console.log(`Adicionado em data/${TIPOS[tipo as Tipo].arquivo}.csv: ${JSON.stringify(linha)}`);
      for (const p of pendencias(tipo, linha)) console.log(`Pendente: ${p}`);
      if (carregar) execSync("npx tsx scripts/load.ts", { stdio: "inherit" });
      else console.log("Para aplicar no Memgraph: npm run load");
    } catch (e) {
      console.error(e instanceof Error ? e.message : e);
      process.exit(1);
    }
  }
}
