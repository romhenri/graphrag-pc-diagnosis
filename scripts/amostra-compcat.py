"""Sorteio dos casos de teste a partir do CompCat (Open Repair Alliance, CC BY-SA 4.0).

Uso: python3 scripts/amostra-compcat.py PASTA [--teste | --lidos]   (PASTA com compcat_laptops.csv e compcat_desktops.csv,
de https://github.com/openrepair/data/tree/master/quests/computers, arquivos em Git LFS)

Imprime a cota de cada tipo de defeito, proporcional à frequência, e os registros em ordem sorteada.
Em cada tipo entram os primeiros registros que trazem um sintoma e uma causa (ou um conserto que aponta uma só causa).
--lidos: imprime os IDs já exibidos nos dois primeiros sorteios (data/evals/registros_lidos.txt); só deles sai o treino.
--teste: sorteia só entre registros nunca exibidos. Tipo que se esgotou usa os textos curtos, que ficaram fora dos sorteios anteriores.
"""
import collections, csv, pathlib, random, sys

K, SEMENTE, MIN_TEXTO = 30, 30, 30

regs = []
for f in ("laptops", "desktops"):
    with open(f"{sys.argv[1]}/compcat_{f}.csv", encoding="utf-8-sig") as arq:
        regs += csv.DictReader(arq)
regs = [r for r in regs if r["fault_type"] not in ("Unknown", "Multiple", "Other")]
freq = collections.Counter(r["fault_type"] for r in regs)

# Maiores restos: a soma das cotas é exatamente K.
exata = {t: K * v / len(regs) for t, v in freq.items()}
cota = {t: int(q) for t, q in exata.items()}
for t in sorted(exata, key=lambda t: (cota[t] - exata[t], t))[: K - sum(cota.values())]:
    cota[t] += 1
assert sum(cota.values()) == K

rng = random.Random(SEMENTE)
limpa = lambda r: " ".join(r["problem"].split())
lidos_arq = pathlib.Path(__file__).parent.parent / "data/evals/registros_lidos.txt"
lidos = set(lidos_arq.read_text().split()) if "--teste" in sys.argv else set()
textos = {limpa(r).lower() for r in regs if r["id_ords"] in lidos}
for t, v in freq.most_common():
    do_tipo = sorted((r for r in regs if r["fault_type"] == t), key=lambda r: r["id_ords"])
    grupo = [r for r in do_tipo if len(r["problem"].strip()) >= MIN_TEXTO]
    rng.shuffle(grupo)
    if not cota[t]:
        continue
    if "--lidos" in sys.argv:  # 1º sorteio: posições exibidas; 2º: as 25 seguintes
        n = 5 * cota[t] + (45 if cota[t] > 2 else 22)
        vistos = {r["problem"].strip() for r in grupo[:n]}
        print(*(r["id_ords"] for r in grupo[:n] + [r for r in grupo[n:] if r["problem"].strip() not in vistos][:25]), sep="\n")
        continue
    novo = lambda r: r["id_ords"] not in lidos and limpa(r).lower() not in textos
    if "--teste" in sys.argv:
        grupo = [r for r in grupo if novo(r)]
        if len(grupo) < 10:
            curtos = [r for r in do_tipo if 10 <= len(r["problem"].strip()) < MIN_TEXTO and novo(r)]
            random.Random(f"{SEMENTE}{t}").shuffle(curtos)
            grupo += curtos
    print(f"\n## {t}: {v} registros, cota {cota[t]}")
    for i, r in enumerate(grupo, 1):
        print(i, r["id_ords"], "|", limpa(r))
