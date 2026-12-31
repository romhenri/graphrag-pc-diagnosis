# Diagnóstico de Falhas em PCs e Notebooks
> Sistema especialista para diagnóstico de falhas em PCs e notebooks com grafo de conhecimento (Memgraph) e GraphRAG.

Sistema especialista que recebe a descrição de um defeito em linguagem natural e devolve causas prováveis, testes e soluções, cada uma justificada por caminhos de um grafo de conhecimento (Memgraph, Trilha B) consultado via GraphRAG. O LLM nunca inventa causas: ele só traduz o relato em sintomas do catálogo e redige o diagnóstico a partir do subgrafo que o Cypher devolveu.

Projeto final da disciplina Sistemas Baseados em Conhecimento. Autor: Rômulo Henrique Nascimento Duarte.

![Tela inicial com o mascote Mouseilton](docs/screenshots/01-inicio.png)

## Installation

Pré-requisitos: Docker, Node.js 22+ e uma chave do [OpenRouter](https://openrouter.ai).

```bash
cp .env.example .env          # preencha OPENROUTER_API_KEY
docker compose up -d          # Memgraph (porta 7687) + Memgraph Lab (http://localhost:3001)
npm install
npm run load                  # reconstrói o grafo a partir de data/*.csv
npm run dev                   # http://localhost:3000
```

## Recursos de voz

Na engrenagem, desligue **Recursos de voz** para interromper a escuta e a reprodução e ocultar o microfone, o player e o botão de voz do chat. A escolha fica salva neste navegador. Ao reativar, a preferência de leitura automática é mantida.

### Narração opcional

No modo Mocked, os seis resumos usam gravações locais em `public/resumos` (Will, ElevenLabs Multilingual v2, em português). A reprodução não consome créditos. Ao editar os textos, execute `npx tsx scripts/audio-exemplos.ts` com a chave configurada para gerar apenas os arquivos ausentes. A geração consome créditos. O nome de cada gravação depende do texto, da voz e dos parâmetros de síntese.

Para diagnósticos dinâmicos, defina `ELEVENLABS_API_KEY` no `.env` do servidor e reinicie a aplicação. Para trocar a voz, defina `ELEVENLABS_VOICE_ID`. A opção “Ouvir resumo automaticamente” começa ativada. Para desativá-la, abra Configurações pela engrenagem no canto superior direito. A preferência fica salva no navegador. Cada diagnóstico dinâmico com leitura ativa envia apenas o resumo ao ElevenLabs e pode consumir créditos. Se o navegador bloquear a reprodução automática, use o player acima das abas.

### Conversa por voz com o Mouseilton

As respostas digitadas aparecem à medida que o modelo escreve. Use o botão quadrado para interromper uma resposta. Com GPT-5 mini, o chat usa esforço de raciocínio mínimo para reduzir a espera.

Na aba Chat, clique em **Modo de voz** e permita o acesso ao microfone. O navegador reconhece sua fala em português e envia a pergunta ao chat quando você termina de falar. O texto aparece aos poucos. Cada frase ou trecho longo com pausa segue para o ElevenLabs Flash v2.5 e o navegador toca os trechos de áudio em ordem, conforme chegam. O microfone volta a ouvir depois da reprodução. Clique no mesmo botão para encerrar. Trocar de aba ou ocultar a página também encerra a escuta.

O modo de voz usa a mesma chave e voz do resumo, mas funciona mesmo com a leitura do resumo desativada. Cada resposta falada pode consumir créditos. Use um navegador com suporte a reconhecimento de voz, como o Chrome, em localhost ou HTTPS.

## Usage example

Os prints abaixo são de uma consulta real: *"A bateria do notebook não carrega e o touchpad está levantando"*.

### 1. Relato

O usuário descreve o defeito com as próprias palavras ou escolhe um dos exemplos (tela do topo deste README).

### 2. Processamento

Enquanto o pipeline roda, três cartões mostram em linguagem simples o que está acontecendo: os sintomas reconhecidos, as peças suspeitas e a montagem do diagnóstico.

![Processamento em três passos](docs/screenshots/02-processando.png)

### 3. Overview

O PC é pintado pela probabilidade de cada peça ser a origem do defeito, ao lado do resumo, do grafo acionado e de um card por causa. Causas perigosas geram um alerta vermelho no topo.

![Overview do diagnóstico](docs/screenshots/03-overview.png)

### 4. Testes

O plano de testes, do mais simples ao mais caro, com as causas que cada teste confirma.

![Aba Testes](docs/screenshots/04-testes.png)

### 5. Soluções

As soluções de todas as causas, com custo e dificuldade.

![Aba Soluções](docs/screenshots/05-solucoes.png)

### 6. Consulta

O lado técnico: o que cada fase fez, os caminhos percorridos, o cálculo do score e a consulta Cypher completa.

![Aba Consulta](docs/screenshots/06-consulta.png)

### 7. Grafo

O subgrafo acionado: sintomas → causas → componentes, com a espessura de cada aresta `INDICA` proporcional à probabilidade.

![Aba Grafo](docs/screenshots/07-grafo.png)

### 8. Arquitetura

As mensagens trocadas entre navegador, API, Memgraph e LLM nesta consulta.

![Aba Arquitetura](docs/screenshots/08-arquitetura.png)

### 9. Chat

Uma conversa com o Mouseilton sobre o diagnóstico, ancorada no subgrafo desta consulta.

![Aba Chat](docs/screenshots/09-chat.png)

### Mascote

O Mouseilton é um rato robô cujo corpo é um mouse. A rodinha de scroll funciona como LED de status, e ele reage quando alguém clica nele.

| Neutro | Analisando | Alerta | Clique |
|:---:|:---:|:---:|:---:|
| ![](docs/screenshots/mascote-neutro.png) | ![](docs/screenshots/mascote-analisando.png) | ![](docs/screenshots/mascote-alerta.png) | ![](docs/screenshots/mascote-feliz.png) |

O favicon é só o corpo dele: <img src="app/icon.svg" width="32" alt="favicon">

## Development setup

```bash
npm run calibrar              # recalcula os pesos INDICA com os casos de treino (depois, npm run load)
npm run eval                  # avaliação top-1/top-3 nos casos de data/casos_teste.csv
npm run eval:modelos          # compara modelos do OpenRouter nos mesmos casos
npm run test:vazamento        # checa se dados do teste entraram no grafo
npm run test:componentes      # checa se as porcentagens das peças somam 100%
npm run eval:perguntas        # acerto sem e com as perguntas, nos casos de data/casos_reais.csv
npm run test:perguntas        # checa a escolha das perguntas para relatos vagos
npm run lint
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
| Sintoma | 45 | id, nome, descricao |
| Causa | 46 | id, nome, alerta |
| Componente | 16 | id, nome |
| Teste | 39 | id, nome, como |
| Solucao | 46 | id, nome |
| Fonte | 46 | id, titulo, url |

`prob` (0 a 1) parte de um peso de curadoria (`data/indica_base.csv`) e é ajustado por `scripts/calibrar.ts` com os casos de treino. Serve para ordenar causas, não é uma probabilidade medida. `custo`: 0 grátis, 1 baixo, 2 médio, 3 alto. `dificuldade`: 1 leigo, 2 intermediário, 3 técnico.

## Pipeline GraphRAG (`lib/graphrag.ts`)

1. **Mapeamento:** o LLM recebe o relato e o catálogo de sintomas lido do grafo e devolve só IDs (JSON). IDs fora do catálogo são descartados.
2. **Percurso:** Cypher ranqueia as causas por noisy-OR, `1 - Π(1 - prob)`, sobre as arestas `INDICA` dos sintomas reconhecidos, e traz testes, soluções (ordenadas por custo) e fonte de cada causa.
   - **Relato vago:** se nenhuma causa chega a 0,5, o sistema faz até 3 perguntas de sim ou não (`lib/perguntas.ts`), escolhidas pelo grafo para resgatar causas que ficaram fora do top 3. Um "sim" soma o sintoma ao percurso; um "não" baixa as causas ligadas a ele (`PESO_NAO`, ainda não calibrado); "não sei" não muda nada. O ganho de acerto ainda não foi medido.
3. **Síntese:** o LLM escreve o diagnóstico usando apenas esse subgrafo, citando os IDs das causas.

## Dados

Curadoria própria a partir de documentação pública (Microsoft Learn/Support, smartmontools, Wikipedia e outras). Cada causa, teste e solução aponta para uma `Fonte` com URL (`data/fontes.csv`). Do CompCat vêm a causa C46 (dobradiça ou carcaça quebrada) e a calibração dos pesos, só com casos de treino.

### Casos de teste

`data/casos_teste.csv` tem 30 relatos derivados do [CompCat](https://github.com/openrepair/data/tree/master/quests/computers), da Open Repair Alliance ([CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/)): registros reais de conserto de notebooks e desktops em eventos comunitários. Os arquivos derivados (`casos_teste.csv` e `casos_dev.csv`) seguem a mesma licença.

- **Proporção:** as 30 vagas são divididas pela frequência de cada tipo de defeito (2.803 registros identificáveis). `Unknown`, `Multiple` e `Other` ficam de fora.
- **Sorteio:** `scripts/amostra-compcat.py` embaralha com semente fixa. Entram os primeiros registros com sintoma e causa (ou conserto que aponta uma só causa).
- **Relato:** só o sintoma, traduzido e adaptado; o diagnóstico do técnico fica em `texto_original` e define `causa_esperada`. A escolha do ID da causa é manual.
- **Treino e teste:** `casos_dev.csv` (226 casos já lidos) calibra os pesos e não mede o acerto. `casos_teste.csv` foi sorteado depois de congelar grafo e código, só entre registros nunca lidos (`data/evals/registros_lidos.txt` lista os lidos). `npm run test:vazamento` e a página `/data` checam a separação.
- **Resultado:** top-1 12/30 e top-3 17/30 (57%). A meta de 80% no top-3 não foi atingida.
- **`FORA`:** a causa não existe no grafo. Conta como erro no acerto geral.

### Casos reais (perguntas de acompanhamento)

O CompCat não traz respostas às perguntas, então o efeito delas só pode ser medido com casos novos. A avaliação usa os casos registrados em `data/casos_reais.csv`, com relato, respostas e causa confirmada. Esses casos servem só para medir: não entram na calibração.

## Estrutura

```
data/              CSVs do conhecimento + casos de teste
scripts/load.ts    carga reprodutível do grafo
scripts/eval*.ts   avaliação top-1/top-3 (e comparação de modelos)
lib/graphrag.ts    pipeline GraphRAG
app/               front (Next.js) e rota /api/diagnose
docs/              relatório (SBC), slides e screenshots
```
