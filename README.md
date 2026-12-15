# Diagnóstico de Falhas em PCs e Notebooks

Sistema especialista que recebe a descrição de um defeito em linguagem natural e devolve causas prováveis, testes e soluções, cada uma justificada por caminhos de um grafo de conhecimento (Memgraph, Trilha B) consultado via GraphRAG.

Projeto final da disciplina Sistemas Baseados em Conhecimento. Autor: Rômulo Henrique Nascimento Duarte.

## Como rodar

Pré-requisitos: Docker, Node.js 22+ e uma chave do [OpenRouter](https://openrouter.ai).

```bash
cp .env.example .env          # preencha OPENROUTER_API_KEY
docker compose up -d          # Memgraph (porta 7687) + Memgraph Lab (http://localhost:3001)
npm install
npm run load                  # reconstrói o grafo a partir de data/*.csv
npm run dev                   # http://localhost:3000
npm run eval                  # avaliação top-1/top-3 nos casos de data/casos_teste.csv
```

## Esquema do grafo

```
(:Sintoma)-[:INDICA {prob}]->(:Causa)-[:AFETA]->(:Componente)-[:PARTE_DE]->(:Componente)
(:Causa)-[:CONFIRMADA_POR]->(:Teste)
(:Causa)-[:RESOLVIDA_POR {custo, dificuldade}]->(:Solucao)
(:Causa|Teste|Solucao)-[:BASEADO_EM]->(:Fonte {titulo, url})
```

| Rótulo | Qtd. | Propriedades |
|---|---|---|
| Sintoma | 31 | id, nome, descricao |
| Causa | 30 | id, nome, alerta |
| Componente | 13 | id, nome |
| Teste | 29 | id, nome, como |
| Solucao | 30 | id, nome |
| Fonte | 30 | id, titulo, url |

`prob` (0 a 1) é um peso heurístico de curadoria, não uma estatística medida. `custo`: 0 grátis, 1 baixo, 2 médio, 3 alto. `dificuldade`: 1 leigo, 2 intermediário, 3 técnico.

## Pipeline GraphRAG (`lib/graphrag.ts`)

1. **Mapeamento:** o LLM recebe o relato e o catálogo de sintomas lido do grafo e devolve só IDs (JSON). IDs fora do catálogo são descartados.
2. **Percurso:** Cypher ranqueia as causas por noisy-OR, `1 - Π(1 - prob)`, sobre as arestas `INDICA` dos sintomas reconhecidos, e traz testes, soluções (ordenadas por custo) e fonte de cada causa.
3. **Síntese:** o LLM escreve o diagnóstico usando apenas esse subgrafo, citando os IDs das causas.

A interface mostra a resposta e, ao lado, os caminhos `(Sintoma) -[INDICA p]-> (Causa)` que a sustentam.

## Dados

Curadoria própria a partir de documentação pública (Microsoft Learn/Support, smartmontools, Wikipedia e outras). Cada causa, teste e solução aponta para uma `Fonte` com URL (`data/fontes.csv`).

## Estrutura

```
data/            CSVs do conhecimento + casos de teste
scripts/load.ts  carga reprodutível do grafo
scripts/eval.ts  avaliação top-1/top-3
lib/graphrag.ts  pipeline GraphRAG
app/             front (Next.js) e rota /api/diagnose
docs/            relatório (SBC) e slides
```
