// Checagem das perguntas para relatos vagos (sem LLM nem Memgraph). Uso: npm run test:perguntas
import assert from "node:assert/strict";
import { MAX_PERGUNTAS, PERGUNTAS, comRespostas, ehVago, escolher, lerRespostas, rebaixar, respostasValidas } from "../lib/perguntas";
import { lerCsv } from "../lib/vazamento";
import { driver } from "../lib/db";

const catalogo = new Set(lerCsv("sintomas").map((s) => s.id));
assert.deepEqual(Object.keys(PERGUNTAS).filter((id) => !catalogo.has(id)), []);

const vagas = [{ id: "C1", score: 0.3 }, { id: "C2", score: 0.3 }, { id: "C3", score: 0.3 }];
assert.ok(ehVago(vagas));
assert.ok(!ehVago([{ id: "C1", score: 0.8 }, { id: "C2", score: 0.3 }]));
assert.ok(!ehVago([]));

const a = (id: string, causa: string, prob: number) => ({ id, causa, prob });
const arestas = [
  a("S06", "C1", 0.5), a("S06", "C2", 0.5), a("S06", "C3", 0.5), // não separa nada
  a("S11", "C1", 0.9), a("S28", "C1", 0.8),                      // mesma causa-alvo: só a melhor entra
  a("S33", "C2", 0.7), a("S25", "C3", 0.5), a("S07", "C3", 0.9), // S07 não tem texto de pergunta
];
const ids = (r: { id: string }[]) => r.map((p) => p.id);
assert.deepEqual(ids(escolher(["S45"], vagas, arestas)), ["S11", "S33", "S25"]);
assert.equal(escolher(["S45"], vagas, arestas).length, MAX_PERGUNTAS);
assert.ok(!ids(escolher(["S11"], vagas, arestas)).includes("S11"));             // não pergunta o que já foi dito
assert.deepEqual(ids(escolher(["S01"], vagas, arestas)), ["S28"]);              // não liga: nada que exija ligar

// Resgate: C4 e C5 estão fora do top 3; a pergunta que alcança as duas vem primeiro, e a que só reforça C1 perde a vaga.
const cinco = [{ id: "C1", score: 0.4 }, { id: "C2", score: 0.3 }, { id: "C3", score: 0.3 }, { id: "C4", score: 0.1 }, { id: "C5", score: 0.1 }, { id: "C6", score: 0.05 }];
assert.deepEqual(ids(escolher(["S45"], cinco, [a("S11", "C1", 0.9), a("S28", "C4", 0.9), a("S33", "C4", 0.5), a("S33", "C5", 0.5), a("S25", "C6", 0.6)])), ["S33", "S25", "S11"]);

assert.ok(respostasValidas({}) && respostasValidas({ S11: "sim", S33: "nao_sei" }));
for (const r of [null, [], "sim", { S99: "sim" }, { toString: "sim" }, { S11: "talvez" }, { S11: "sim", S33: "sim", S25: "sim", S28: "sim" }]) assert.ok(!respostasValidas(r));
const baixadas = rebaixar([{ id: "C1", score: 0.4 }, { id: "C2", score: 0.3 }], [{ causa: "C1", sintoma: "s", prob: 0.8 }]);
assert.deepEqual(baixadas.map((c) => c.id), ["C2", "C1"]);                       // o "não" baixa e reordena
assert.ok(Math.abs(baixadas[1].score - 0.24) < 1e-9 && !baixadas[0].contra);
assert.deepEqual(lerRespostas("S25=nao,S33=sim"), { S25: "nao", S33: "sim" });
assert.deepEqual(lerRespostas(""), {});
assert.throws(() => lerRespostas("S25=talvez"));
assert.equal(comRespostas("x", {}), "x");
assert.match(comRespostas("x", { S11: "nao" }), /disco\? não$/);
console.log("ok: perguntas");
driver.close();
