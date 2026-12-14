"""Trace le cadre en papier découpé (image à aplats de couleur) en chemins SVG.

Usage : python tools/trace-frame.py image.png tools/frame.json

L'image source (générée avec ChatGPT à partir d'un brief précis, puis retravaillée ici) a un fond
magenta et un aplat de couleur par feuille de papier, avec de petites ombres portées. Chaque pixel est
rangé dans la couleur la plus proche, les ombres comptant pour la feuille sur laquelle elles tombent ; chaque feuille devient un masque (elle-même et les feuilles posées devant elle, qui la
cachent), débarrassé des îlots qui ne lui appartiennent pas (un petit
nuage de la feuille avant ne doit pas être recopié dans les feuilles derrière), puis son contour est suivi par « marching squares », simplifié (Ramer-Douglas-Peucker) et
écrit en chemin SVG. Le résultat est lu par tools/generate-scene.mjs. Sans dépendance hors Pillow.
"""
import json
import sys
from PIL import Image

REF = {
    "bg": (250, 3, 250),
    "c1": (238, 184, 200),   # nuages : feuille avant (rose)
    "c2": (160, 136, 200),   # nuages : feuille du milieu (lavande)
    "c3": (87, 80, 144),     # nuages : feuille du fond (indigo)
    "g1": (62, 107, 90),     # sol : feuille du fond (vert)
    "g2": (37, 64, 56),      # sol : feuille avant (vert nuit)
    # ombres portées dans l'image source : lavande et indigo assombris
    "c2s": (130, 106, 152),
    "c3s": (70, 62, 118),
}
SHADOW = {"c2s": "c2", "c3s": "c3"}
# Une feuille = sa couleur (la première) + celles des feuilles devant elle
LAYERS = {
    "cloud-back": ["c3", "c2", "c1"],
    "cloud-mid": ["c2", "c1"],
    "cloud-front": ["c1"],
    "ground-back": ["g1", "g2"],
    "ground-front": ["g2"],
}


def classify(im):
    w, h = im.size
    px = im.load()
    keys = list(REF)
    cache = {}
    lab = [[None] * w for _ in range(h)]
    for y in range(h):
        row = lab[y]
        for x in range(w):
            c = px[x, y]
            k = cache.get(c)
            if k is None:
                k = min(keys, key=lambda n: sum((a - b) ** 2 for a, b in zip(c, REF[n])))
                k = SHADOW.get(k, k)
                cache[c] = k
            row[x] = k
    return lab


def clean(mask, w, h):
    """Retire les pixels isolés (bruit d'antialiasing) : vote majoritaire 3x3."""
    out = [[False] * w for _ in range(h)]
    for y in range(h):
        for x in range(w):
            n = 0
            for dy in (-1, 0, 1):
                yy = y + dy
                if 0 <= yy < h:
                    r = mask[yy]
                    for dx in (-1, 0, 1):
                        xx = x + dx
                        if 0 <= xx < w and r[xx]:
                            n += 1
            out[y][x] = n >= 5
    return out


def keep_own(mask, lab, own, w, h, share=0.25):
    """Garde les morceaux du masque dont au moins `share` des pixels sont de la couleur de la feuille."""
    seen = [[False] * w for _ in range(h)]
    out = [[False] * w for _ in range(h)]
    for y0 in range(h):
        for x0 in range(w):
            if not mask[y0][x0] or seen[y0][x0]:
                continue
            seen[y0][x0] = True
            stack, comp, mine = [(x0, y0)], [], 0
            while stack:
                x, y = stack.pop()
                comp.append((x, y))
                mine += lab[y][x] in own
                for xx, yy in ((x + 1, y), (x - 1, y), (x, y + 1), (x, y - 1)):
                    if 0 <= xx < w and 0 <= yy < h and mask[yy][xx] and not seen[yy][xx]:
                        seen[yy][xx] = True
                        stack.append((xx, yy))
            if mine >= share * len(comp):
                for x, y in comp:
                    out[y][x] = True
    return out


def contours(mask, w, h):
    """Marching squares sur la grille des pixels (bordée de vide pour fermer les contours)."""
    def v(x, y):
        return 0 <= x < w and 0 <= y < h and mask[y][x]

    nxt = {}
    for y in range(-1, h):
        for x in range(-1, w):
            a, b, c, d = v(x, y), v(x + 1, y), v(x + 1, y + 1), v(x, y + 1)
            idx = a * 8 + b * 4 + c * 2 + d
            if idx in (0, 15):
                continue
            # milieux d'arêtes en coordonnées doublées : haut, droite, bas, gauche
            T, R, B, L = (2 * x + 1, 2 * y), (2 * x + 2, 2 * y + 1), (2 * x + 1, 2 * y + 2), (2 * x, 2 * y + 1)
            segs = {
                1: [(L, B)], 2: [(B, R)], 3: [(L, R)], 4: [(R, T)], 5: [(L, T), (R, B)], 6: [(B, T)],
                7: [(L, T)], 8: [(T, L)], 9: [(T, B)], 10: [(T, R), (B, L)], 11: [(T, R)], 12: [(R, L)],
                13: [(R, B)], 14: [(B, L)],
            }[idx]
            for p, q in segs:
                nxt[p] = q
    loops = []
    while nxt:
        start, q = nxt.popitem()
        loop = [start]
        while q != start and q in nxt:
            loop.append(q)
            q = nxt.pop(q)
        if len(loop) > 12:
            loops.append([(x / 2, y / 2) for x, y in loop])
    return loops


def rdp(pts, eps):
    if len(pts) < 3:
        return pts
    stack, keep = [(0, len(pts) - 1)], {0, len(pts) - 1}
    while stack:
        i, j = stack.pop()
        (x1, y1), (x2, y2) = pts[i], pts[j]
        dx, dy = x2 - x1, y2 - y1
        n = (dx * dx + dy * dy) ** 0.5 or 1e-9
        best, k = 0, -1
        for m in range(i + 1, j):
            x, y = pts[m]
            dist = abs(dy * (x - x1) - dx * (y - y1)) / n
            if dist > best:
                best, k = dist, m
        if best > eps:
            keep.add(k)
            stack += [(i, k), (k, j)]
    return [pts[i] for i in sorted(keep)]


def to_path(loops, w, h, bleed=60):
    d = []
    for loop in loops:
        # Lissage (moyenne glissante) : efface l'escalier des pixels ; les points du bord ne bougent pas
        n, k = len(loop), 3
        edge = [x <= 0.5 or x >= w - 1.5 or y <= 0.5 or y >= h - 1.5 for x, y in loop]
        loop = [loop[i] if edge[i] else (
            sum(loop[(i + j) % n][0] for j in range(-k, k + 1)) / (2 * k + 1),
            sum(loop[(i + j) % n][1] for j in range(-k, k + 1)) / (2 * k + 1)) for i in range(n)]
        # Une boucle fermée simplifiée en deux moitiés (RDP garde les extrémités)
        half = len(loop) // 2
        pts = rdp(loop[: half + 1], 0.7)[:-1] + rdp(loop[half:] + loop[:1], 0.7)[:-1]
        if len(pts) < 3:
            continue
        # Miettes (quelques pixels d'ombre isolés) : on les jette ; les trous, eux, sont gardés
        area = sum(x1 * y2 - x2 * y1 for (x1, y1), (x2, y2) in zip(pts, pts[1:] + pts[:1])) / 2
        if 0 <= area < 150:
            continue
        # Les points sur le bord de l'image sont repoussés au-delà, pour que la parallaxe ne découvre rien
        out = []
        for x, y in pts:
            if x <= 0.5: x = -bleed
            if x >= w - 1.5: x = w + bleed
            if y <= 0.5: y = -bleed
            if y >= h - 1.5: y = h + bleed
            out.append(f"{round(x, 1):g} {round(y, 1):g}")
        d.append("M" + "L".join(out) + "Z")
    return "".join(d)


def main(src, dst):
    im = Image.open(src).convert("RGB")
    w, h = im.size
    lab = classify(im)
    result = {"width": w, "height": h, "layers": {}}
    for name, keys in LAYERS.items():
        mask = [[lab[y][x] in keys for x in range(w)] for y in range(h)]
        mask = keep_own(clean(mask, w, h), lab, keys[0], w, h)
        loops = [l for l in contours(mask, w, h) if len(l) > 40]
        result["layers"][name] = to_path(loops, w, h)
        print(name, len(loops), "contours,", len(result["layers"][name]) // 1000, "ko")
    with open(dst, "w", encoding="utf-8") as f:
        json.dump(result, f)


if __name__ == "__main__":
    main(*sys.argv[1:3])
