import { readFileSync } from "node:fs";

// CSV separado por ";" sem aspas: nenhum campo contém ";".
export function csv(name: string): Record<string, string>[] {
  const [head, ...rows] = readFileSync(`data/${name}.csv`, "utf8").trim().split("\n");
  const cols = head.split(";");
  return rows.map((r) => Object.fromEntries(r.split(";").map((v, i) => [cols[i], v.trim()])));
}
