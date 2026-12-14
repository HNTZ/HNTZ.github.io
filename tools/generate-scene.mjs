// Génère le ciel (étoiles, cirrus, nuages) et le paysage (soleil, collines, forêts de sapins, cathédrale
// et toits) et les réinjecte dans index.html, entre les marqueurs <!-- scene:sky --> et <!-- scene:land -->.
// Usage : node tools/generate-scene.mjs
// Le hasard est fixé (graine) : le résultat est identique à chaque exécution.
import { readFileSync, writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

let seed = 7;
const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
const f = (n) => Math.round(n * 10) / 10;

// Bruit 1D lissé (valeurs aléatoires interpolées en cosinus), en plusieurs octaves
function noise1d(len) {
  const v = Array.from({ length: len + 2 }, rnd);
  return (x) => {
    const i = Math.floor(x), t = (1 - Math.cos((x - i) * Math.PI)) / 2;
    return v[i] * (1 - t) + v[i + 1] * t;
  };
}
function ridge({ base, amp, scale, valley }) {
  const octaves = [noise1d(40), noise1d(80), noise1d(160)];
  const pts = [];
  for (let x = -40; x <= 1640; x += 8) {
    const u = x + 40;
    const n = octaves[0](u / scale) * 0.68 + octaves[1](u / (scale / 2.3)) * 0.24 + octaves[2](u / (scale / 6)) * 0.08;
    const side = Math.min(1, Math.abs(x - 800) / 700);          // plus haut sur les bords
    const dip = valley * Math.exp(-(((x - 800) / 330) ** 2));   // vallée où se couche le soleil
    pts.push([x, base - amp * n * (0.45 + 0.75 * side) + dip]);
  }
  return pts;
}
const B = 570;
const path = (pts) => `M${pts.map(([x, y]) => `${f(x)} ${f(y)}`).join("L")}V${B}H${f(pts[0][0])}Z`;

// Hasard à part pour les arbres, pour ne pas changer la forme des collines quand on règle les forêts
let treeSeed = 11;
const trnd = () => ((treeSeed = (treeSeed * 16807) % 2147483647) / 2147483647);

// Hauteur de la crête en x (interpolation entre les points)
const yAt = (pts, x) => {
  const i = Math.max(0, Math.min(pts.length - 2, Math.floor((x - pts[0][0]) / 8)));
  const [x0, y0] = pts[i], [x1, y1] = pts[i + 1];
  return y0 + ((y1 - y0) * (x - x0)) / (x1 - x0);
};
const smooth = (t) => (t <= 0 ? 0 : t >= 1 ? 1 : t * t * (3 - 2 * t));

// Silhouette d'épicéa vue de loin, comme dans une illustration de paysage : une flèche étroite dont
// les bords sont faits de nombreuses petites branches. Chaque branche part du tronc, s'étire vers
// l'extérieur et retombe un peu à sa pointe ; entre deux branches, une encoche plus ou moins profonde.
// Les deux côtés sont tirés au hasard séparément, la pointe est fine et un peu de travers.
// Renvoie un sous-chemin SVG fermé (tracé dans le même sens que les collines, pour que tout s'unisse).
function spruce(x, y, h, w) {
  const trunk = h * 0.05;
  const crownH = h - trunk;
  const n = Math.max(4, Math.min(22, Math.round(h / 7)));          // branches par côté
  const lean = (trnd() - 0.5) * w * 0.08;                           // le haut penche à peine
  const side = (dir) => {
    const pts = [];
    for (let i = 0; i < n; i++) {
      const t = (i + trnd() * 0.5) / n;                             // hauteur relative de la branche
      const yb = y - trunk - crownH * t * 0.93;
      const r = (w / 2) * Math.pow(1 - t, 0.9) * (0.82 + trnd() * 0.36);
      const step = (crownH * 0.93) / n;
      const cx = x + lean * t;
      pts.push(
        [cx + dir * r, yb + step * (0.25 + trnd() * 0.35)],          // pointe de la branche, qui retombe
        [cx + dir * r * (0.3 + trnd() * 0.3), yb - step * (0.45 + trnd() * 0.3)],  // encoche contre le tronc
      );
    }
    return pts;
  };
  const left = side(-1), right = side(1).reverse();
  const tw = Math.max(0.6, w * 0.05);
  const base = y + h * 0.12;                                        // le pied s'enfonce dans la pente
  const pts = [[x - tw, base], [x - tw, y - trunk * 0.4], ...left, [x + lean + (trnd() - 0.5) * w * 0.03, y - h],
    ...right, [x + tw, y - trunk * 0.4], [x + tw, base]];
  return `M${pts.map(([a, b]) => `${f(a)} ${f(b)}`).join("L")}Z`;
}

// Lisière de forêt : sur les zones [début, fin], une rangée serrée d'épicéas de hauteurs inégales, avec
// quelques-uns qui dépassent ; plus petits et plus clairsemés aux bords de la zone.
function forest(pts, zones, h) {
  const inZone = (x) => Math.max(0, ...zones.map(([a, b]) => Math.min(smooth((x - a) / 80), smooth((b - x) / 80))));
  const trees = [];
  for (let row = 0; row < 2; row++) {                               // deux rangs : derrière, puis devant
    let x = pts[0][0] + trnd() * h * 0.3;
    while (x < pts[pts.length - 1][0]) {
      const k = inZone(x);
      const th = h * (row ? 1 : 0.8) * (0.55 + trnd() * 0.6) * (trnd() < 0.12 ? 1.45 : 1) * (0.35 + 0.65 * k);
      if (k > 0.08 && trnd() < 0.35 + 0.65 * k) trees.push(spruce(x, yAt(pts, x) + (row ? 3 : -1), th, th * (0.36 + trnd() * 0.08)));
      x += h * (0.2 + trnd() * 0.16);
    }
  }
  return trees.join("");
}


// Collines rondes façon Vosges au coucher du soleil, accordées au ciel (bleu, lavande, rose, pêche) :
// les lointains prennent la brume lavande et rose de l'horizon, les plans proches passent au vert
// bleuté des sapins, jusqu'au vert nuit du premier plan. Chaque plan est plus clair vers le bas (brume
// dans les vallées). Les plans proches portent des lisières de sapins.
const LAYERS = [
  { depth: 0.08, base: 246, amp: 100, scale: 340, valley: 100, top: "#ab9fbe", mist: "#eebdb2" },
  { depth: 0.16, base: 300, amp: 100, scale: 300, valley: 80, top: "#888ca6", mist: "#d2a6a6" },
  { depth: 0.28, base: 352, amp: 96, scale: 270, valley: 56, top: "#5f7183", mist: "#a1909b",
    forest: { zones: [[-60, 500]], h: 11 } },
  { depth: 0.45, base: 410, amp: 120, scale: 250, valley: 40, top: "#365459", mist: "#5c6070",
    forest: { zones: [[-60, 600], [1000, 1700]], h: 20 }, frame: "ground-back" },
  { depth: 0.7, base: 452, amp: 130, scale: 300, valley: 30, top: "#18302f", mist: "#203538",
    forest: { zones: [[-60, 720], [880, 1700]], h: 30 }, frame: "ground-front" },
];

const SUN = [800, 318];

// Cathédrale de Strasbourg : la flèche unique au nord (à gauche), la tour sud en plateforme, la nef et l'abside.
// Dessinée dans la couleur de sa crête, comme une silhouette dans la brume. Le pied s'enfonce dans la colline.
function cathedral(pts, cx, k) {
  const span = pts.filter(([x]) => x >= cx - 4 && x <= cx + 190 * k + 4);
  const oy = Math.max(...span.map((p) => p[1])) + 2;
  const T = (x, y) => `${f(cx + x * k)} ${f(oy + y * k)}`;
  return `M${T(0, 60)}L${T(0, -128)}L${T(2, -140)}L${T(4, -128)}L${T(7, -128)}L${T(7, -150)}L${T(17, -214)}L${T(27, -150)}L${T(27, -128)}L${T(30, -128)}L${T(32, -140)}L${T(34, -128)}L${T(34, -106)}L${T(68, -106)}L${T(68, -96)}L${T(72, -96)}L${T(72, -72)}L${T(134, -72)}L${T(140, -94)}L${T(146, -72)}L${T(172, -68)}Q${T(186, -60)} ${T(186, -34)}L${T(186, 60)}Z`;
}
const CATHEDRAL = { layer: 2, x: 1010, k: 0.46 };

// Quelques toits de la ville au pied de la cathédrale (maisons à pignon, dans la couleur de la crête)
function town(pts, x0, x1) {
  let d = "", x = x0;
  while (x < x1) {
    const w = 11 + trnd() * 10, wall = 6 + trnd() * 6, roof = 4 + trnd() * 5;
    const y = Math.max(yAt(pts, x), yAt(pts, x + w)) + 3;
    d += `M${f(x)} ${f(y + 40)}V${f(y - wall)}L${f(x + w / 2)} ${f(y - wall - roof)}L${f(x + w)} ${f(y - wall)}V${f(y + 40)}Z`;
    x += w * (0.75 + trnd() * 0.4);
  }
  return d;
}
// Couleur du dégradé d'une crête au bas de son dessin (y = 520) : le « sol » qui prolonge la couche
// vers le bas pendant l'animation d'arrivée (voir .layer--ridge::after dans styles.css)
const mix = (a, b, t) => "#" + [1, 3, 5].map((i) => {
  const x = parseInt(a.slice(i, i + 2), 16), y = parseInt(b.slice(i, i + 2), 16);
  return Math.round(x + (y - x) * t).toString(16).padStart(2, "0");
}).join("");
const svg = (depth, inner, cls = "land", top = 0, floor = "", fg = false, after = "") => `      <div class="layer${floor ? " layer--ridge" : ""}${fg ? " layer--fg" : ""}${top ? " layer--sun" : ""}" data-depth="${depth}"${floor ? ` style="--floor: ${floor}"` : ""}>
        <svg class="${cls}" viewBox="0 ${-top} 1600 ${520 + top}" preserveAspectRatio="xMidYMax meet">
${inner}
        </svg>${after}
      </div>`;

// Formes du cadre en papier découpé (tools/frame.json, tracé par tools/trace-frame.py depuis une image
// à aplats générée avec ChatGPT). Le sous-bois du bas (grands sapins, fougères, herbes) est fondu dans
// les deux plans de collines les plus proches : même encre en dégradé, même ombre, même mouvement.
const FRAME = JSON.parse(readFileSync(fileURLToPath(new URL("./frame.json", import.meta.url)), "utf8"));
const FW = FRAME.width, FH = FRAME.height;
// Recale un chemin du cadre (M/L/Z en coordonnées absolues) dans le dessin des collines (1600 × 520),
// le bas de l'image sur le bas du dessin
const FS = 1600 / FW;
const refit = (d) => d.replace(/(-?[\d.]+) (-?[\d.]+)/g, (_, x, y) => `${f(x * FS)} ${f((y - FH) * FS + 520)}`);

// Ombre portée commune à toutes les feuilles (collines et nuages) : douce et diffuse, comme du papier
// posé à quelques millimètres du suivant
const softShadow = (id) => `<filter id="${id}" x="-5%" y="-20%" width="110%" height="150%"><feDropShadow dx="0" dy="3" stdDeviation="9" flood-color="#0b1030" flood-opacity=".2"/></filter>`;

const land = [
  svg(0.05, `          <defs>
            <radialGradient id="sun-glow" gradientUnits="userSpaceOnUse" cx="${SUN[0]}" cy="${SUN[1]}" r="420">
              <stop offset="0" stop-color="#fff3d2" stop-opacity=".85"/><stop offset=".25" stop-color="#ffe2b4" stop-opacity=".35"/>
              <stop offset="1" stop-color="#ffe2b4" stop-opacity="0"/>
            </radialGradient>
          </defs>
          <circle cx="${SUN[0]}" cy="${SUN[1]}" r="420" fill="url(#sun-glow)"/>
          <circle class="sun" cx="${SUN[0]}" cy="${SUN[1]}" r="40"/>`, "land", 200, "", false,
  // Le visage de Lucas, à peine visible dans le soleil (HTML posé par-dessus le disque, voir .sun-face)
  `
        <span class="sun-face" aria-hidden="true"><img src="soleil-lucas.jpg" alt="" width="240" height="240" decoding="async"></span>`),
  ...LAYERS.map((L, i) => {
    const hills = ridge(L);
    const pts = hills;
    const trees = L.forest ? forest(hills, L.forest.zones, L.forest.h) : "";
    const top = Math.min(...hills.map((p) => p[1]));
    const last = i === LAYERS.length - 1;
    const y2 = L.base + L.valley + 70;
    const floor = mix(L.top, L.mist, Math.min(1, Math.max(0, (520 - top) / (y2 - top))));
    return svg(L.depth, `          <defs><linearGradient id="ink${i}" gradientUnits="userSpaceOnUse" x1="0" y1="${f(top)}" x2="0" y2="${f(y2)}"><stop offset="0" stop-color="${L.top}"/><stop offset="1" stop-color="${L.mist}"/></linearGradient>${softShadow(`soft${i}`)}</defs>
          <g fill="url(#ink${i})" filter="url(#soft${i})">
          <path d="${path(pts)}${i === CATHEDRAL.layer ? town(hills, CATHEDRAL.x - 80, CATHEDRAL.x - 4) + cathedral(hills, CATHEDRAL.x, CATHEDRAL.k) + town(hills, CATHEDRAL.x + 190 * CATHEDRAL.k + 2, CATHEDRAL.x + 190 * CATHEDRAL.k + 70) : ""}${trees}"/>${L.frame ? `
          <path fill-rule="evenodd" d="${refit(FRAME.layers[L.frame])}"/>` : ""}
          </g>`, last ? "land land--fg" : "land", 0, floor, last);
  }),
].join("\n");

// ---------- Nuages en papier découpé, en haut ----------
// Trois feuilles pendent du haut de l'écran, peintes comme les collines : une encre en dégradé, plus
// claire vers le bas (le soleil couché les éclaire par en dessous), et la même ombre douce.
const TOP_H = 640;                                      // bande de l'image utilisée
const CLOUDS = [
  { key: "cloud-back", depth: 0.05, top: "#34407f", mist: "#6c6aaa" },
  { key: "cloud-mid", depth: 0.08, top: "#6f6cae", mist: "#b597c6" },
  { key: "cloud-front", depth: 0.12, top: "#c093bd", mist: "#f2c0c2" },
];
const sky = CLOUDS.map((L, i) => `      <div class="layer layer--paper layer--paper-top" data-depth="${L.depth}" style="--i: ${i}">
        <svg class="paper paper--top" viewBox="0 0 ${FW} ${TOP_H}" preserveAspectRatio="none">
          <defs><linearGradient id="cloud${i}" gradientUnits="userSpaceOnUse" x1="0" y1="0" x2="0" y2="${TOP_H * 0.5}"><stop offset="0" stop-color="${L.top}"/><stop offset="1" stop-color="${L.mist}"/></linearGradient>${softShadow(`cloud-soft${i}`)}</defs>
          <path fill="url(#cloud${i})" fill-rule="evenodd" filter="url(#cloud-soft${i})" d="${FRAME.layers[L.key]}"/>
        </svg>
      </div>`).join("\n");

const file = fileURLToPath(new URL("../index.html", import.meta.url));
let page = readFileSync(file, "utf8");
const inject = (name, html) => {
  const re = new RegExp(`(<!-- scene:${name} -->)[\\s\\S]*?(\\n\\s*<!-- \\/scene:${name} -->)`);
  if (!re.test(page)) throw new Error(`Marqueurs scene:${name} introuvables dans index.html`);
  page = page.replace(re, (_, a, b) => a + "\n" + html + b);
};
inject("land", land);
inject("sky", sky);
writeFileSync(file, page);
console.log("index.html : paysage régénéré");
