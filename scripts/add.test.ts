// Checagem do scripts/add.ts numa cópia temporária de data/ (os CSVs reais não são tocados).
// Uso: npx tsx scripts/add.test.ts
import assert from "node:assert/strict";
import { cpSync, mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { adicionar, lerCsv, pendencias, validar } from "./add";

const dir = mkdtempSync(join(tmpdir(), "kg-"));
cpSync("data", dir, { recursive: true });
const falha = (f: () => unknown, trecho: string) => assert.throws(f, (e: Error) => e.message.includes(trecho), trecho);

// Próximo id livre, calculado para o teste não quebrar quando o grafo cresce.
const proximo = (arquivo: string, prefixo: string) =>
  prefixo + String(Math.max(...lerCsv(dir, arquivo).map((l) => Number(l.id.slice(1)))) + 1).padStart(2, "0");

try {
  const S = proximo("sintomas", "S"), C = proximo("causas", "C");
  // Nó com id gerado em sequência e gravado no CSV.
  const s = adicionar("sintoma", { nome: "Tela congela", descricao: "A imagem para e nada responde" }, dir);
  assert.equal(s.id, S);
  assert.equal(lerCsv(dir, "sintomas").at(-1)!.nome, "Tela congela");
  assert.match(pendencias("sintoma", s, dir)[0], new RegExp(`indica sintoma=${S}`));

  // Relação válida; repetir a mesma relação é recusado.
  adicionar("indica", { sintoma: S, causa: "C14", prob: "0.6" }, dir);
  falha(() => validar("indica", { sintoma: S, causa: "C14", prob: "0.3" }, dir), "já existe");

  // Referências, faixas e formatos.
  falha(() => validar("indica", { sintoma: "S99", causa: "C14", prob: "0.5" }, dir), `sintoma "S99" não existe`);
  falha(() => validar("indica", { sintoma: S, causa: "C15", prob: "1.5" }, dir), "entre 0 e 1");
  falha(() => validar("resolve", { causa: "C01", solucao: "X01", custo: "2.5", dificuldade: "1" }, dir), "inteiro");
  falha(() => validar("sintoma", { id: "S01", nome: "a", descricao: "b" }, dir), "já existe sintoma com id S01");
  falha(() => validar("sintoma", { id: "32", nome: "a", descricao: "b" }, dir), "deve ser S seguido");
  falha(() => validar("sintoma", { nome: "a;b", descricao: "b" }, dir), `não pode conter ";"`);
  falha(() => validar("sintoma", { nome: "a" }, dir), `falta o campo "descricao"`);
  falha(() => validar("sintoma", { nome: "a", descricao: "b", cor: "x" }, dir), `campo desconhecido "cor"`);
  falha(() => validar("fonte", { titulo: "t", url: "ftp://x" }, dir), "url deve começar");
  falha(() => validar("componente", { nome: "Webcam" }, dir), "snake_case");
  falha(() => validar("aresta", {}, dir), "Tipo desconhecido");

  // Causa nova: campos opcionais ficam vazios e o script avisa que o load exige teste e solução.
  const c = adicionar("causa", { nome: "Webcam desativada", componente: "drivers", fonte: "F01" }, dir);
  assert.equal(c.id, C);
  assert.equal(c.alerta, "");
  assert.equal(pendencias("causa", c, dir).length, 3);
  console.log("ok: add.ts");
} finally {
  rmSync(dir, { recursive: true, force: true });
}
