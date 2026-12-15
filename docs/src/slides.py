# Gera docs/slides.pptx e docs/slides.html a partir do mesmo conteúdo, então os dois ficam sempre iguais.
# Uso: uv run --with python-pptx docs/src/slides.py
from html import escape
from pptx import Presentation
from pptx.dml.color import RGBColor
from pptx.util import Inches, Pt

INK, MUTED, ACCENT, BG = RGBColor(0x1C, 0x1B, 0x19), RGBColor(0x78, 0x71, 0x6C), RGBColor(0xB4, 0x53, 0x09), RGBColor(0xF6, 0xF5, 0xF2)
prs = Presentation()
prs.slide_width, prs.slide_height = Inches(13.333), Inches(7.5)
TOTAL = 14
html = []  # um [fundo, [elementos]] por slide, preenchido junto com o pptx


def novo(bg=BG):
    s = prs.slides.add_slide(prs.slide_layouts[6])
    s.background.fill.solid()
    s.background.fill.fore_color.rgb = bg
    html.append([bg, []])
    return s


def slide(kicker, title):
    s = novo()
    n = len(html)
    txt(s, kicker.upper(), 0.7, 0.5, 11, 0.4, 13, MUTED, font="Courier New")
    txt(s, title, 0.7, 0.85, 12, 1.0, 34, INK, bold=True)
    txt(s, f"{n} / {TOTAL}", 11.8, 6.9, 1.2, 0.4, 11, MUTED, font="Courier New")
    return s


FONTES = {"Helvetica": "Helvetica, Arial, sans-serif", "Courier New": "'Courier New', monospace"}


def txt(s, text, x, y, w, h, size=20, color=INK, bold=False, font="Helvetica"):
    tb = s.shapes.add_textbox(Inches(x), Inches(y), Inches(w), Inches(h))
    tf = tb.text_frame
    tf.word_wrap = True
    for i, line in enumerate(text.split("\n")):
        p = tf.paragraphs[0] if i == 0 else tf.add_paragraph()
        p.space_after = Pt(8)
        r = p.add_run()
        r.text = line
        r.font.size, r.font.color.rgb, r.font.bold, r.font.name = Pt(size), color, bold, font
    linhas = "".join(f"<p>{escape(l) or '&nbsp;'}</p>" for l in text.split("\n"))
    html[-1][1].append(f'<div class="t" style="left:{x}in;top:{y}in;width:{w}in;font:{"bold " if bold else ""}{size}pt {FONTES[font]};color:#{color}">{linhas}</div>')
    return tb


def imagem(s, arquivo, x, y, h):
    s.shapes.add_picture(f"docs/{arquivo}", Inches(x), Inches(y), height=Inches(h))
    html[-1][1].append(f'<img src="{arquivo}" alt="" style="left:{x}in;top:{y}in;height:{h}in">')


def tela(kicker, title, arquivo, nota):
    s = slide(kicker, title)
    imagem(s, f"screenshots/{arquivo}", 0.7, 1.95, 5.0)  # captura 16:10 do sistema rodando, 8 × 5 pol.
    txt(s, nota, 9.0, 2.1, 3.8, 4.6, 18, MUTED)
    return s


def bullets(s, items, x=0.7, y=2.1, w=12, size=22):
    txt(s, "\n".join("•  " + i for i in items), x, y, w, 4.8, size)


# 1
s = novo(INK)
txt(s, "SISTEMAS BASEADOS EM CONHECIMENTO · PROJETO FINAL", 0.8, 1.6, 12, 0.5, 14, RGBColor(0xD6, 0xD3, 0xD1), font="Courier New")
txt(s, "Diagnóstico de falhas em PCs e notebooks", 0.8, 2.0, 12, 1.2, 48, BG, bold=True)
txt(s, "Sistema especialista com grafo de conhecimento (Memgraph) + LLM + GraphRAG", 0.8, 3.8, 12, 0.8, 24, RGBColor(0xD6, 0xD3, 0xD1))
txt(s, "Rômulo Henrique Nascimento Duarte", 0.8, 5.6, 12, 0.5, 20, BG)

s = slide("Problema", "Troca de peça no chute")
bullets(s, [
    "Diagnóstico é o problema clássico de sistema especialista: sintoma → causa → teste → solução",
    "Hoje o conhecimento está em fóruns: respostas genéricas, sem justificativa",
    "Resultado: troca desnecessária de peças caras",
    "Objetivo: relato em linguagem natural → causas, testes e soluções justificados por caminhos do grafo",
])

s = slide("Solução", "KG + LLM + GraphRAG, cada um no seu papel")
txt(s, "Relato do usuário\n\n(1) LLM mapeia → IDs de Sintoma\n\n(2) Cypher percorre o grafo → causas ranqueadas\n\n(3) LLM redige → só a partir do subgrafo\n\nResposta + caminhos que a sustentam",
    0.7, 2.0, 6.2, 5, 22, INK, font="Courier New")
txt(s, "O LLM não decide o diagnóstico.\nEle traduz texto livre em nós do grafo e o subgrafo em texto.\n\nQuem decide é o percurso no grafo.", 7.3, 2.4, 5.3, 4, 22, ACCENT, bold=True)

s = slide("Requisito 1 · Knowledge Graph", "Esquema do grafo (Trilha B, Memgraph)")
txt(s, "(:Sintoma)-[:INDICA {prob}]->(:Causa)\n(:Causa)-[:AFETA]->(:Componente)-[:PARTE_DE]->(:Componente)\n(:Causa)-[:CONFIRMADA_POR]->(:Teste)\n(:Causa)-[:RESOLVIDA_POR {custo, dificuldade}]->(:Solucao)\n(:Causa|Teste|Solucao)-[:BASEADO_EM]->(:Fonte {url})",
    0.7, 2.1, 12, 2.6, 20, INK, font="Courier New")
txt(s, "163 nós  ·  301 arestas\n31 sintomas · 30 causas · 29 testes · 30 soluções · 13 componentes · 30 fontes", 0.7, 5.0, 12, 1.2, 22, ACCENT, bold=True)

tela("Requisito 1 · Knowledge Graph", "O grafo inteiro, navegável em /graph", "10-graph.png",
     "Sintomas à esquerda, causas no meio e componentes, testes, soluções ou fontes à direita.\n\n"
     "Arestas INDICA mais grossas e vermelhas quanto maior a probabilidade.\n\nClicar num nó destaca os vizinhos.")

s = slide("Decisões de modelagem", "O conhecimento mora nas arestas")
bullets(s, [
    "prob na aresta INDICA: o mesmo sintoma aponta para várias causas com forças diferentes (fatores de certeza, à la MYCIN)",
    "custo e dificuldade em RESOLVIDA_POR: soluções do mais barato e simples ao mais caro",
    "Fonte como nó: procedência consultável no próprio grafo",
    "alerta na Causa: bateria estufada aparece antes de tudo (risco de incêndio)",
    "PARTE_DE: hierarquia física dos componentes",
], size=20)

s = slide("Dados", "Curadoria própria, com fonte e carga reproduzível")
bullets(s, [
    "Fontes: Microsoft Learn/Support (stop codes, sfc, DISM, chkdsk, WinRE, powercfg), smartmontools, artigos de referência",
    "30 URLs verificadas, uma por causa, teste e solução",
    "Conhecimento em CSVs legíveis (data/)",
    "npm run load apaga e reconstrói o grafo, e checa integridade (toda causa tem teste e solução)",
    "Limitação assumida: pesos são estimativas de curadoria, não estatísticas",
], size=20)

s = slide("Requisito 2 · GraphRAG", "Ranqueamento por noisy-OR em Cypher")
txt(s, "score = 1 − Π(1 − p)  →  causa apontada por vários sintomas sobe no ranking", 0.7, 2.3, 12, 0.6, 22, ACCENT, bold=True)
txt(s, "Sem base vetorial: catálogo de sintomas é fechado e pequeno, e mapear por catálogo é mais auditável.", 0.7, 3.1, 12, 0.6, 18, MUTED)

tela("Requisito 2 · GraphRAG", "Subgrafo acionado por um relato", "07-grafo.png",
     "Relato: \"Meu PC liga, as ventoinhas giram, mas não aparece nada no monitor e ele apita\"\n\n2 sintomas → 5 causas → 4 componentes.\n\n"
     "Só esse subgrafo vai para o LLM redigir a resposta.")

s = slide("Demonstração", "Resposta ancorada no grafo")
imagem(s, "screenshots/03-overview.png", 0.7, 1.95, 5.0)
txt(s, "Ao vivo:\nnpm run dev\n\nMemgraph Lab:\nlocalhost:3001", 9.0, 2.2, 3.8, 3, 18, MUTED, font="Courier New")

s = slide("Resultados", "18 relatos coloquiais com causa esperada")
txt(s, "89%", 0.7, 2.2, 4, 1.4, 88, INK, bold=True)
txt(s, "acerto top-1 (16/18)", 0.7, 3.8, 4, 0.6, 20, MUTED)
txt(s, "100%", 5.0, 2.2, 4, 1.4, 88, ACCENT, bold=True)
txt(s, "acerto top-3 (18/18)", 5.0, 3.8, 4, 0.6, 20, MUTED)
bullets(s, [
    "Erros de top-1 vêm de lacunas no catálogo (\"troquei uma peça\" não é sintoma), não do pipeline",
    "npm run eval reproduz a medição",
], y=4.9, size=18)

tela("Escolha do modelo", "Um modelo de cada provedor, mesmo pipeline", "12-evals.png",
     "Anthropic, OpenAI, Google, NVIDIA e DeepSeek empatam: 89% top-1, 100% top-3, nada fora do grafo.\n\n"
     "O desempate é custo e latência: o pipeline passou do Claude Haiku 5.5 ao DeepSeek V4.1 Flash, 67% mais barato.\n\n"
     "npm run eval:modelos")

s = slide("Trabalhos futuros", "Próximos passos")
bullets(s, [
    "Expansão do grafo incluindo problemas de software",
    "Experiência de Voice Agent",
    "Fluxo automático para processar manuais",
], size=22)

s = novo(INK)
txt(s, "Obrigado", 0.8, 2.6, 12, 1.2, 54, BG, bold=True)
txt(s, f"{TOTAL} / {TOTAL}", 11.8, 6.9, 1.2, 0.4, 11, RGBColor(0xD6, 0xD3, 0xD1), font="Courier New")

prs.save("docs/slides.pptx")
secoes = "\n".join(f'<section style="background:#{bg}">{"".join(els)}</section>' for bg, els in html)
open("docs/slides.html", "w").write(open("docs/src/slides.html").read().replace("<!-- SLIDES -->", secoes))
print("ok")
