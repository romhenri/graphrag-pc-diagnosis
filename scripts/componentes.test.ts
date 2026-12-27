// Checagem: a participação dos componentes soma 100% e mantém a ordem. Uso: npm run test:componentes
import assert from "node:assert/strict";
import { porComponente } from "../lib/graphrag";
import { driver } from "../lib/db";

const c = (componenteId: string, score: number) => ({ componenteId, score });
const soma = (r: Record<string, number>) => Math.round(100 * Object.values(r).reduce((a, b) => a + b, 0));
const r = porComponente([c("memoria", 0.82), c("memoria", 0.62), c("tela", 0.65), c("gpu", 0.55), c("placa_mae", 0.36)]);
assert.equal(soma(r), 100);
assert.ok(r.memoria > r.tela && r.tela > r.gpu && r.gpu > r.placa_mae);
assert.equal(soma(porComponente([c("a", 0.3), c("b", 0.3), c("c", 0.3)])), 100);
assert.deepEqual(porComponente([c("a", 0.4)]), { a: 1 });
assert.deepEqual(porComponente([]), {});
console.log("ok", r);
driver.close();
