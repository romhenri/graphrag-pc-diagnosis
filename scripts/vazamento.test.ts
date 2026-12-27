// Falha se alguma checagem de vazamento entre grafo e eval falhar. Uso: npm run test:vazamento
import { checar } from "../lib/vazamento";

const r = checar();
for (const c of r) console.log(c.falhas.length ? "FALHA" : "OK   ", c.nome, c.falhas.join(", "));
process.exit(r.some((c) => c.falhas.length) ? 1 : 0);
