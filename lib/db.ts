import neo4j from "neo4j-driver";

export const driver = neo4j.driver(
  process.env.MEMGRAPH_URI ?? "bolt://localhost:7687",
  neo4j.auth.basic("", ""),
);

export async function run<T = Record<string, unknown>>(cypher: string, params = {}): Promise<T[]> {
  const session = driver.session();
  try {
    const res = await session.run(cypher, params);
    return res.records.map((r) => r.toObject() as T);
  } finally {
    await session.close();
  }
}
