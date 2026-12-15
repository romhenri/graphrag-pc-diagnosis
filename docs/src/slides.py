# Gera docs/slides.pptx. Uso: uv run --with python-pptx docs/src/slides.py
from pptx import Presentation
from pptx.dml.color import RGBColor
from pptx.util import Inches, Pt

INK, MUTED, ACCENT, BG = RGBColor(0x1C, 0x1B, 0x19), RGBColor(0x78, 0x71, 0x6C), RGBColor(0xB4, 0x53, 0x09), RGBColor(0xF6, 0xF5, 0xF2)
prs = Presentation()
prs.slide_width, prs.slide_height = Inches(13.333), Inches(7.5)
TOTAL = 11


def slide(n, kicker, title):
    s = prs.slides.add_slide(prs.slide_layouts[6])
    s.background.fill.solid()
    s.background.fill.fore_color.rgb = BG
    txt(s, kicker.upper(), 0.7, 0.5, 11, 0.4, 13, MUTED, font="Courier New")
    txt(s, title, 0.7, 0.85, 12, 1.0, 34, INK, bold=True)
    txt(s, f"{n} / {TOTAL}", 11.8, 6.9, 1.2, 0.4, 11, MUTED, font="Courier New")
    return s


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
    return tb


def bullets(s, items, x=0.7, y=2.1, w=12, size=22):
    txt(s, "\n".join("•  " + i for i in items), x, y, w, 4.8, size)


# 1
s = prs.slides.add_slide(prs.slide_layouts[6]); s.background.fill.solid(); s.background.fill.fore_color.rgb = INK
txt(s, "SISTEMAS BASEADOS EM CONHECIMENTO · PROJETO FINAL", 0.8, 1.6, 12, 0.5, 14, RGBColor(0xD6, 0xD3, 0xD1), font="Courier New")
txt(s, "Diagnóstico de falhas em PCs e notebooks", 0.8, 2.2, 12, 1.2, 48, BG, bold=True)
txt(s, "Sistema especialista com grafo de conhecimento (Memgraph) + LLM + GraphRAG", 0.8, 3.6, 12, 0.8, 24, RGBColor(0xD6, 0xD3, 0xD1))
txt(s, "Rômulo Henrique Nascimento Duarte", 0.8, 5.6, 12, 0.5, 20, BG)

s = slide(2, "Problema", "Troca de peça no chute")
bullets(s, [
    "Diagnóstico é o problema clássico de sistema especialista: sintoma → causa → teste → solução",
    "Hoje o conhecimento está em fóruns: respostas genéricas, sem justificativa",
    "Resultado: troca desnecessária de peças caras",
    "Objetivo: relato em linguagem natural → causas, testes e soluções justificados por caminhos do grafo",
])

s = slide(3, "Solução", "KG + LLM + GraphRAG, cada um no seu papel")
txt(s, "Relato do usuário\n\n(1) LLM mapeia → IDs de Sintoma\n\n(2) Cypher percorre o grafo → causas ranqueadas\n\n(3) LLM redige → só a partir do subgrafo\n\nResposta + caminhos que a sustentam",
    0.7, 2.0, 6.2, 5, 22, INK, font="Courier New")
txt(s, "O LLM não decide o diagnóstico.\nEle traduz texto livre em nós do grafo e o subgrafo em texto.\n\nQuem decide é o percurso no grafo.", 7.3, 2.4, 5.3, 4, 22, ACCENT, bold=True)

s = slide(4, "Requisito 1 · Knowledge Graph", "Esquema do grafo (Trilha B, Memgraph)")
txt(s, "(:Sintoma)-[:INDICA {prob}]->(:Causa)\n(:Causa)-[:AFETA]->(:Componente)-[:PARTE_DE]->(:Componente)\n(:Causa)-[:CONFIRMADA_POR]->(:Teste)\n(:Causa)-[:RESOLVIDA_POR {custo, dificuldade}]->(:Solucao)\n(:Causa|Teste|Solucao)-[:BASEADO_EM]->(:Fonte {url})",
    0.7, 2.1, 12, 2.6, 20, INK, font="Courier New")
txt(s, "163 nós  ·  301 arestas\n31 sintomas · 30 causas · 29 testes · 30 soluções · 13 componentes · 30 fontes", 0.7, 5.0, 12, 1.2, 22, ACCENT, bold=True)

s = slide(5, "Decisões de modelagem", "O conhecimento mora nas arestas")
bullets(s, [
    "prob na aresta INDICA: o mesmo sintoma aponta para várias causas com forças diferentes (fatores de certeza, à la MYCIN)",
    "custo e dificuldade em RESOLVIDA_POR: soluções do mais barato e simples ao mais caro",
    "Fonte como nó: procedência consultável no próprio grafo",
    "alerta na Causa: bateria estufada aparece antes de tudo (risco de incêndio)",
    "PARTE_DE: hierarquia física dos componentes",
], size=20)

s = slide(6, "Dados", "Curadoria própria, com fonte e carga reproduzível")
bullets(s, [
    "Fontes: Microsoft Learn/Support (stop codes, sfc, DISM, chkdsk, WinRE, powercfg), smartmontools, artigos de referência",
    "30 URLs verificadas, uma por causa, teste e solução",
    "Conhecimento em CSVs legíveis (data/)",
    "npm run load apaga e reconstrói o grafo, e checa integridade (toda causa tem teste e solução)",
    "Limitação assumida: pesos são estimativas de curadoria, não estatísticas",
], size=20)

s = slide(7, "Requisito 2 · GraphRAG", "Ranqueamento por noisy-OR em Cypher")
txt(s, "MATCH (s:Sintoma)-[i:INDICA]->(c:Causa)\nWHERE s.id IN $ids\nWITH c, collect(i.prob) AS ps\nWITH c, 1 - reduce(a = 1.0, p IN ps | a * (1 - p)) AS score\nORDER BY score DESC LIMIT 5\nMATCH (c)-[:CONFIRMADA_POR]->(t), (c)-[r:RESOLVIDA_POR]->(x) ...",
    0.7, 2.0, 12, 3, 18, INK, font="Courier New")
txt(s, "score = 1 − Π(1 − p)  →  causa apontada por vários sintomas sobe no ranking", 0.7, 5.2, 12, 0.6, 22, ACCENT, bold=True)
txt(s, "Sem base vetorial: catálogo de sintomas é fechado e pequeno, e mapear por catálogo é mais auditável.", 0.7, 5.9, 12, 0.6, 18, MUTED)

s = slide(8, "Demonstração", "Resposta ancorada no grafo")
s.shapes.add_picture("docs/demo.jpg", Inches(0.7), Inches(1.9), height=Inches(5.0))
txt(s, "Ao vivo:\nnpm run dev\n\nMemgraph Lab:\nlocalhost:3001", 9.0, 2.2, 3.8, 3, 18, MUTED, font="Courier New")

s = slide(9, "Resultados", "18 relatos coloquiais com causa esperada")
txt(s, "89%", 0.7, 2.2, 4, 1.4, 88, INK, bold=True)
txt(s, "acerto top-1 (16/18)", 0.7, 3.8, 4, 0.6, 20, MUTED)
txt(s, "100%", 5.0, 2.2, 4, 1.4, 88, ACCENT, bold=True)
txt(s, "acerto top-3 (18/18)", 5.0, 3.8, 4, 0.6, 20, MUTED)
bullets(s, [
    "Erros de top-1 vêm de lacunas no catálogo (\"troquei uma peça\" não é sintoma), não do pipeline",
    "npm run eval reproduz a medição",
], y=4.9, size=18)

s = slide(10, "Limitações e próximos passos", "O que falta")
bullets(s, [
    "Pesos estimados: calibrar com casos reais de assistência técnica",
    "Casos de teste escritos pelo autor do grafo (viés a favor)",
    "Perguntas de acompanhamento: escolher o teste de maior ganho de informação",
    "RAG vetorial sobre manuais para relatos fora do catálogo",
], size=22)

s = prs.slides.add_slide(prs.slide_layouts[6]); s.background.fill.solid(); s.background.fill.fore_color.rgb = INK
txt(s, "Obrigado", 0.8, 2.6, 12, 1.2, 54, BG, bold=True)
txt(s, "Perguntas?", 0.8, 3.8, 12, 0.8, 28, RGBColor(0xD6, 0xD3, 0xD1))
txt(s, f"{TOTAL} / {TOTAL}", 11.8, 6.9, 1.2, 0.4, 11, RGBColor(0xD6, 0xD3, 0xD1), font="Courier New")

prs.save("docs/slides.pptx")
print("ok")
