# Gera docs/relatorio.docx seguindo as regras do template SBC.
# Uso: uv run --with python-docx docs/src/relatorio.py
from docx import Document
from docx.enum.text import WD_ALIGN_PARAGRAPH as AL
from docx.shared import Cm, Pt

doc = Document()
sec = doc.sections[0]
sec.page_width, sec.page_height = Cm(21), Cm(29.7)
sec.top_margin, sec.bottom_margin = Cm(3.5), Cm(2.5)
sec.left_margin = sec.right_margin = Cm(3)

base = doc.styles["Normal"]
base.font.name, base.font.size = "Times New Roman", Pt(12)
base.paragraph_format.space_before, base.paragraph_format.space_after = Pt(6), Pt(0)


def par(text="", align=AL.JUSTIFY, size=12, bold=False, italic=False, font=None, before=6, after=0, indent=0.0, first=None):
    p = doc.add_paragraph()
    p.alignment = align
    f = p.paragraph_format
    f.space_before, f.space_after = Pt(before), Pt(after)
    if indent:
        f.left_indent = f.right_indent = Cm(indent)
    if first is not None:
        f.first_line_indent = Cm(first)
    # **negrito** simples dentro do texto
    for i, chunk in enumerate(text.split("**")):
        r = p.add_run(chunk)
        r.font.size, r.bold, r.italic = Pt(size), bold or i % 2 == 1, italic
        if font:
            r.font.name = font
    return p


first_in_section = True


def secao(t):
    global first_in_section
    par(t, align=AL.LEFT, size=13, bold=True, before=12).paragraph_format.keep_with_next = True
    first_in_section = True


def sub(t):
    global first_in_section
    par(t, align=AL.LEFT, bold=True, before=12).paragraph_format.keep_with_next = True
    first_in_section = True


def texto(t):
    global first_in_section
    par(t, first=0 if first_in_section else 1.27)
    first_in_section = False


def legenda(t):
    par(t, align=AL.CENTER, size=10, bold=True, font="Helvetica", before=6, after=6)


def tabela(linhas):
    t = doc.add_table(rows=len(linhas), cols=len(linhas[0]))
    t.style = "Table Grid"
    for i, linha in enumerate(linhas):
        for j, v in enumerate(linha):
            c = t.cell(i, j)
            c.text = ""
            r = c.paragraphs[0].add_run(v)
            r.font.size, r.bold = Pt(10), i == 0
            c.paragraphs[0].paragraph_format.space_before = Pt(0)


def codigo(linhas):
    for l in linhas:
        par(l, align=AL.LEFT, size=9, font="Courier New", before=0)


# Primeira página
par("Sistema Especialista para Diagnóstico de Falhas em PCs e Notebooks com Grafo de Conhecimento e GraphRAG",
    align=AL.CENTER, size=16, bold=True, before=12)
par("Rômulo Henrique Nascimento Duarte", align=AL.CENTER, bold=True, before=12)
par("Disciplina Sistemas Baseados em Conhecimento", align=AL.CENTER, before=12)

par("**Abstract.** This paper presents an expert system for diagnosing faults in desktops and laptops. "
    "The domain knowledge (symptoms, causes, components, tests and solutions) is modeled as a property graph in Memgraph, "
    "with weighted INDICATES edges and a source node for every fact. A three-stage GraphRAG pipeline maps the user's "
    "free-text report onto a closed catalog of symptoms with an LLM, ranks causes with a noisy-OR traversal in Cypher, "
    "and asks the LLM to write the answer only from the retrieved subgraph. A web interface streams each stage live, "
    "shows the retrieved subgraph, the test plan and a debug view of every message exchanged, and offers a chat grounded "
    "on the same subgraph. On 18 test reports the correct cause was ranked first in 89% of the cases and in the top three "
    "in all of them.", indent=0.8)
par("**Resumo.** Este artigo apresenta um sistema especialista para diagnóstico de falhas em desktops e notebooks. "
    "O conhecimento do domínio (sintomas, causas, componentes, testes e soluções) é modelado como grafo de propriedades "
    "no Memgraph, com arestas INDICA ponderadas e um nó de fonte para cada fato. Um pipeline GraphRAG em três etapas "
    "mapeia o relato livre do usuário para um catálogo fechado de sintomas usando um LLM, ranqueia as causas com um "
    "percurso noisy-OR em Cypher e pede ao LLM que redija a resposta apenas a partir do subgrafo recuperado. Uma interface "
    "web mostra cada etapa ao vivo, o subgrafo acionado, o plano de testes e um modo de depuração com todas as mensagens "
    "trocadas, além de um chat ancorado no mesmo subgrafo. Em 18 relatos de teste, a causa correta ficou em primeiro lugar "
    "em 89% dos casos e entre as três primeiras em todos.", indent=0.8)

secao("1. Introdução")
texto("Diagnosticar defeitos em computadores é um problema clássico de sistema especialista: o técnico parte de sintomas, "
      "levanta hipóteses de causa, escolhe testes que as confirmam e só então aplica uma solução. Esse conhecimento está "
      "espalhado em fóruns e páginas de suporte, em geral com respostas genéricas e sem justificativa, o que leva à troca "
      "desnecessária de peças.")
texto("O objetivo deste trabalho é um assistente que recebe a descrição de um defeito em linguagem natural e devolve causas "
      "prováveis, a ordem dos testes e as soluções, sempre justificadas por caminhos explícitos de um grafo de conhecimento "
      "(KG). O sistema combina o KG (Trilha B, grafo de propriedades), um LLM como interface e motor de síntese, e "
      "recuperação por GraphRAG, de modo que toda afirmação da resposta possa ser rastreada até um nó ou aresta do grafo.")

secao("2. Modelagem do conhecimento")
sub("2.1. Esquema")
texto("O raciocínio do técnico já é um percurso em grafo, por isso escolheu-se o modelo de grafo de propriedades, que permite "
      "guardar pesos e atributos nas próprias relações. O esquema usa seis rótulos e seis tipos de relação:")
codigo([
    "(:Sintoma)-[:INDICA {prob}]->(:Causa)-[:AFETA]->(:Componente)",
    "(:Componente)-[:PARTE_DE]->(:Componente)",
    "(:Causa)-[:CONFIRMADA_POR]->(:Teste)",
    "(:Causa)-[:RESOLVIDA_POR {custo, dificuldade}]->(:Solucao)",
    "(:Causa|Teste|Solucao)-[:BASEADO_EM]->(:Fonte {titulo, url})",
])
legenda("Tabela 1. Volume do grafo após a carga")
tabela([
    ["Rótulo", "Nós", "Relação", "Arestas"],
    ["Sintoma", "31", "INDICA", "99"],
    ["Causa", "30", "BASEADO_EM", "89"],
    ["Componente", "13", "CONFIRMADA_POR", "46"],
    ["Teste", "29", "RESOLVIDA_POR", "32"],
    ["Solucao", "30", "AFETA", "30"],
    ["Fonte", "30", "PARTE_DE", "5"],
])
sub("2.2. Decisões de projeto")
texto("**Probabilidade na aresta, não no nó.** O mesmo sintoma aponta para várias causas com forças diferentes (\"PC não liga\" "
      "indica mais a fonte do que a placa-mãe), então o peso pertence à relação INDICA. Os valores, entre 0 e 1, são "
      "fatores de certeza estimados na curadoria, na tradição do MYCIN [Shortliffe 1976], e não frequências medidas.")
texto("**Custo e dificuldade na aresta RESOLVIDA_POR.** Permitem ordenar soluções do mais barato e simples ao mais caro, "
      "como um técnico faria (custo de 0, grátis, a 3, alto; dificuldade de 1, leigo, a 3, técnico).")
texto("**Fonte como nó.** Cada causa, teste e solução aponta para um nó Fonte com URL, o que torna a procedência consultável "
      "no próprio grafo. Causas perigosas, como a bateria estufada, carregam a propriedade alerta, exibida antes de tudo.")
texto("**Hierarquia de componentes.** A relação PARTE_DE (por exemplo, Memória RAM faz parte da Placa-mãe) registra a "
      "estrutura física e permite agrupar causas por subsistema.")
sub("2.3. Fontes e carga")
texto("Os dados são de curadoria própria a partir de documentação pública: Microsoft Learn e Microsoft Support (códigos de "
      "parada, sfc, DISM, chkdsk, WinRE, powercfg, drivers), smartmontools, e artigos de referência sobre fontes, POST, "
      "S.M.A.R.T., refrigeração, baterias de íon-lítio e capacitores. As 30 URLs foram verificadas. O conhecimento fica em "
      "CSVs legíveis em data/ e o script scripts/load.ts apaga e reconstrói o grafo de forma idempotente, verificando ao "
      "final que toda causa tem teste e solução e que nenhuma aresta foi perdida por ID inválido.")

secao("3. Arquitetura")
texto("O sistema é uma aplicação Next.js em TypeScript que conversa com o Memgraph via protocolo Bolt (neo4j-driver) e com o "
      "LLM via OpenRouter (modelo deepseek/deepseek-v4.1-flash-1214, temperatura 0). O modelo foi escolhido "
      "comparando cinco modelos nos 18 casos de teste (Seção 4). O pipeline GraphRAG tem três etapas:")
texto("**(1) Mapeamento de sintomas.** O LLM recebe o relato e o catálogo de sintomas lido do grafo, e devolve apenas uma lista "
      "de IDs em JSON. IDs fora do catálogo são descartados. Assim o LLM atua só como ponte entre texto livre e nós do grafo "
      "e não pode inventar sintomas.")
texto("**(2) Percurso no grafo.** Uma consulta Cypher parte dos sintomas reconhecidos, segue as arestas INDICA e combina os "
      "pesos com noisy-OR [Pearl 1988], score = 1 - Π(1 - p). Causas apontadas por vários sintomas sobem no ranking. Para as "
      "cinco melhores, a consulta traz componente, testes, soluções e fonte.")
texto("**(3) Síntese.** O LLM recebe somente o subgrafo recuperado e redige o diagnóstico: causas em ordem de score com o ID "
      "entre colchetes, ordem de testes do mais barato ao mais caro e soluções. O prompt proíbe acrescentar causas, testes ou "
      "soluções fora do contexto. A saída é um JSON estruturado (resumo, explicação por causa, passos e recomendação), e "
      "IDs de causa que não estejam no subgrafo são descartados antes de chegar à interface.")
texto("Optou-se por não usar base vetorial: o vocabulário de sintomas é fechado e pequeno, e o mapeamento por catálogo é mais "
      "auditável do que a similaridade de embeddings. Também não se usou LangChain, pois o pipeline cabe em três funções "
      "com chamadas HTTP diretas, o que facilita explicar e depurar cada etapa.")

sub("3.1. Interface e observabilidade")
texto("A rota /api/diagnose responde em NDJSON: cada etapa emite um evento ao iniciar e ao terminar, com o que está "
      "fazendo, os dados envolvidos e o tempo gasto, e a interface os mostra enquanto o pipeline roda. O resultado é "
      "dividido em abas. **Overview** (Figura 1) traz uma ilustração do computador em que cada peça é colorida pela "
      "suspeita do seu componente, calculada com noisy-OR sobre as causas que o afetam, além do resumo, das estatísticas "
      "do grafo acionado e de um cartão por causa com os caminhos (Sintoma) -[INDICA p]-> (Causa) que a sustentam. Causas "
      "com a propriedade alerta geram um aviso no topo. **Testes** e **Soluções** reúnem o plano de testes e uma tabela "
      "ordenável por score, custo e dificuldade.")
texto("As abas técnicas expõem o processo. **Consulta** mostra cada fase e a consulta Cypher completa; **Grafo** desenha o "
      "subgrafo acionado com a espessura de cada aresta INDICA proporcional à probabilidade; **Arquitetura** desenha os "
      "componentes do sistema como um diagrama de rede e numera cada mensagem trocada na consulta. Clicando num passo, "
      "vê-se o conteúdo real: o prompt e a requisição HTTP enviados ao LLM, a resposta completa (com uso de tokens), as "
      "linhas devolvidas pelo Memgraph e cada linha do stream com o instante de chegada. Isso torna o GraphRAG auditável "
      "do relato até a resposta.")

doc.add_picture("docs/src/fig-overview.jpg", width=Cm(11))
doc.paragraphs[-1].alignment = AL.CENTER
legenda("Figura 1. Aba Overview: suspeita por componente, resumo e grafo acionado")

sub("3.2. Chat ancorado no subgrafo")
texto("Depois do diagnóstico, o usuário pode conversar com o mascote do sistema (Mouseilton) sobre as causas, os testes e as "
      "soluções. A rota /api/chat recebe apenas os IDs dos sintomas reconhecidos e repete a consulta Cypher no Memgraph, "
      "de modo que o contexto vem sempre do grafo e nunca de texto enviado pelo navegador. O subgrafo é a fonte principal "
      "e as causas são citadas pelo ID; o modelo pode complementar com conhecimento geral, mas deve sinalizar o que não vem "
      "do grafo. O chat usa um LLM com papel distinto (conversa em texto livre, e não extração ou síntese em JSON) e pode "
      "ser configurado com outro modelo; suas mensagens também entram no mapa da aba Arquitetura.")

secao("4. Demonstração e resultados")
texto("Para o relato \"Meu PC liga, as ventoinhas giram, mas não aparece nada no monitor e ele apita\", o sistema reconheceu "
      "os sintomas S02 (liga mas sem imagem) e S03 (bipes ao ligar) e ranqueou C06, memória mal encaixada (82%), C07, módulo "
      "de RAM defeituoso (62%), e C13, placa de vídeo defeituosa (55%). A resposta sugere começar pelos testes gratuitos "
      "(conferir o cabo de vídeo, testar um pente por vez) antes de trocar peças.")
texto("Para medir as etapas 1 e 2, o script scripts/eval.ts roda 18 relatos escritos em linguagem coloquial, cada um com a "
      "causa esperada, e verifica se ela aparece no topo do ranking: a causa certa ficou em primeiro em 16 (89%) e entre as "
      "três primeiras em todos os 18 (100%).")
texto("Os dois erros de top-1 são instrutivos. Em \"placa de vídeo nova e o PC desliga quando abro jogo\", a fonte "
      "subdimensionada ficou em terceiro, atrás de causas térmicas, porque o grafo não tem um sintoma para \"troquei uma "
      "peça\". Em \"no bootable device depois de mexer nos cabos\", a configuração da BIOS ficou à frente do cabo SATA solto. "
      "Ambos apontam lacunas no catálogo de sintomas, não no pipeline.")
texto("O script scripts/eval-modelos.ts repete o pipeline com cinco modelos e mede ainda itens da síntese fora do "
      "subgrafo, latência e custo (Tabela 2). Todos empataram no acerto, sem itens fora do grafo: a qualidade vem do grafo, "
      "não do modelo. Por isso o sistema passou a usar o DeepSeek, 67% mais barato que o Claude Haiku 5.5 usado antes.")
legenda("Tabela 2. Comparação de modelos nos 18 relatos (custo total)")
tabela([["Modelo", "Top-1", "Top-3", "Fora do grafo", "Latência p50", "Custo"],
        ["Claude Haiku 5.5 (anterior)", "16/18", "18/18", "0", "6,3 s", "$0,0144"],
        ["GPT-6 Luna", "16/18", "18/18", "0", "5,0 s", "$0,0061"],
        ["Gemini 3.8 Flash", "16/18", "18/18", "0", "11,7 s", "$0,1204"],
        ["Nemotron 3.5 Super VL", "16/18", "18/18", "0", "5,8 s", "$0,0204"],
        ["DeepSeek V4.1 Flash (atual)", "16/18", "18/18", "0", "5,6 s", "$0,0047"]])
sub("4.1. Limitações")
texto("Os pesos são estimativas de curadoria e não estatísticas de reparo. Os casos de teste foram escritos pelo próprio "
      "autor do grafo, o que favorece o resultado. A cobertura é de 31 sintomas e 30 causas. O chat permite tirar dúvidas, "
      "mas o sistema ainda não faz perguntas de acompanhamento que reordenem as hipóteses, e o conhecimento geral que o "
      "chat acrescenta não é verificado contra o grafo.")

secao("5. Conclusão")
texto("O trabalho mostrou que modelar o raciocínio de diagnóstico como grafo de propriedades, com pesos nas arestas, e "
      "restringir o LLM a mapear e redigir produz respostas úteis e rastreáveis: cada causa citada corresponde a um caminho "
      "no grafo com fonte. Como trabalhos futuros, ficam a coleta de casos reais para calibrar os pesos, perguntas de "
      "acompanhamento que escolham o teste de maior ganho de informação, e um RAG vetorial sobre os manuais para cobrir "
      "relatos fora do catálogo.")

par("Referências", align=AL.LEFT, size=13, bold=True, before=12)
refs = [
    "Edge, D., Trinh, H., Cheng, N. et al. (2024) \"From Local to Global: A Graph RAG Approach to Query-Focused Summarization\", arXiv:2404.16130.",
    "Hogan, A., Blomqvist, E., Cochez, M. et al. (2021) \"Knowledge Graphs\", ACM Computing Surveys, 54(4), p. 1-37.",
    "Lewis, P., Perez, E., Piktus, A. et al. (2020) \"Retrieval-Augmented Generation for Knowledge-Intensive NLP Tasks\", In: Advances in Neural Information Processing Systems 33.",
    "Memgraph (2026) \"Memgraph documentation\", https://memgraph.com/docs.",
    "Microsoft (2026) \"Troubleshoot stop errors (blue screen)\", https://learn.microsoft.com/en-us/troubleshoot/windows-client/performance/stop-error-or-blue-screen-error-troubleshooting.",
    "Pearl, J. (1988) Probabilistic Reasoning in Intelligent Systems, Morgan Kaufmann.",
    "Shortliffe, E. H. (1976) Computer-Based Medical Consultations: MYCIN, Elsevier.",
    "smartmontools (2026) \"How to read smartctl reports (ATA)\", https://www.smartmontools.org/wiki/Howto_ReadSmartctlReports_ATA.",
]
for r in refs:
    p = par(r, align=AL.LEFT, before=3)
    p.paragraph_format.left_indent = Cm(0.5)
    p.paragraph_format.first_line_indent = Cm(-0.5)

doc.save("docs/relatorio.docx")
print("ok")
