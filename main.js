// Paysage : mise en image des couches, puis parallaxe au mouvement de la souris.

// ---------- 1. Mise en image (« baking ») ----------
// Les couches sont dessinées en SVG avec des filtres coûteux (nuages, crêtes, flou).
// Si on les déplace telles quelles, le navigateur peut recalculer ces filtres à chaque image : ça rame.
// On rend donc chaque SVG une seule fois en image (<img> d'un SVG autonome, styles recopiés),
// et la parallaxe ne déplace plus que des images déjà calculées. Sans JS, les SVG restent affichés.

const SVG_NS = "http://www.w3.org/2000/svg";
const STYLE_PROPS = [
  "fill", "fill-opacity", "fill-rule", "stroke", "stroke-width", "stroke-opacity",
  "stroke-linecap", "stroke-linejoin", "opacity", "mix-blend-mode", "filter", "clip-path",
];
const sharedDefs = document.querySelector(".defs defs");
const sources = [...document.querySelectorAll(".scene svg")];
const baked = new Map(); // svg d'origine -> <img>

// url("http://…/index.html#ridge") -> url(#ridge) : les références doivent rester internes au SVG autonome
const localUrl = (value) => value.replace(/url\("?[^#")]*(#[^")]+)"?\)/g, "url($1)");

function standalone(svg, width, height) {
  const clone = svg.cloneNode(true);
  const from = [...svg.querySelectorAll("*")];
  const to = [...clone.querySelectorAll("*")];
  from.forEach((el, i) => {
    const cs = getComputedStyle(el);
    const style = STYLE_PROPS
      .map((p) => [p, cs.getPropertyValue(p)])
      .filter(([, v]) => v)
      .map(([p, v]) => `${p}:${localUrl(v)}`)
      .join(";");
    to[i].removeAttribute("class");
    if (style) to[i].setAttribute("style", style);
  });
  clone.removeAttribute("class");
  clone.removeAttribute("style");
  clone.setAttribute("xmlns", SVG_NS);
  clone.setAttribute("width", width);
  clone.setAttribute("height", height);
  clone.insertBefore(sharedDefs.cloneNode(true), clone.firstChild);
  return new XMLSerializer().serializeToString(clone);
}

async function bake(svg) {
  const old = baked.get(svg);
  if (old) { old.style.display = "none"; svg.style.display = ""; }

  const { width, height } = svg.getBoundingClientRect();
  if (!width || !height) return;
  const url = URL.createObjectURL(new Blob([standalone(svg, Math.round(width), Math.round(height))], { type: "image/svg+xml" }));

  const img = old || document.createElement("img");
  const previous = img.src;
  img.alt = "";
  img.decoding = "async";
  img.className = svg.getAttribute("class");
  img.src = url;
  try {
    await img.decode();
  } catch {
    // Si le navigateur refuse l'image, on garde le SVG vivant
    URL.revokeObjectURL(url);
    if (old) old.remove();
    baked.delete(svg);
    svg.style.display = "";
    return;
  }
  if (previous) URL.revokeObjectURL(previous);
  if (!old) { svg.after(img); baked.set(svg, img); }
  img.style.display = "";
  svg.style.display = "none";
}

const bakeAll = () => Promise.all(sources.map(bake));

let resizeTimer = 0;
window.addEventListener("resize", () => {
  clearTimeout(resizeTimer);
  resizeTimer = setTimeout(bakeAll, 250);
});
bakeAll();

// ---------- 2. Parallaxe ----------
// Chaque couche [data-depth] glisse à l'opposé du pointeur, de quelques pixels,
// d'autant plus qu'elle est proche. Le mouvement est lissé (lerp) dans requestAnimationFrame
// et s'arrête quand il est au repos. Rien ne bouge sur tactile ni avec prefers-reduced-motion.

const MAX_SHIFT = 16;   // déplacement maximal en px, pour la couche de profondeur 1
const VERTICAL = 0.55;  // le paysage bouge moins en hauteur qu'en largeur
const EASE = 0.075;     // part du chemin parcourue à chaque image (à 60 i/s)

const layers = [...document.querySelectorAll("[data-depth]")].map((el) => ({
  el,
  depth: Number(el.dataset.depth) || 0,
}));


const reducedMotion = matchMedia("(prefers-reduced-motion: reduce)");
const finePointer = matchMedia("(hover: hover) and (pointer: fine)");

let target = { x: 0, y: 0 };
let current = { x: 0, y: 0 };
let frame = 0;
let last = 0;
let active = false;

function render() {
  for (const { el, depth } of layers) {
    const dx = -current.x * depth * MAX_SHIFT;
    const dy = -current.y * depth * MAX_SHIFT * VERTICAL;
    el.style.transform = `translate3d(${dx.toFixed(2)}px, ${dy.toFixed(2)}px, 0)`;
  }
}

function tick(now) {
  const dt = last ? Math.min(now - last, 64) : 16.7;
  last = now;
  // Lissage indépendant de la fréquence d'affichage
  const k = 1 - Math.pow(1 - EASE, dt / 16.7);
  current.x += (target.x - current.x) * k;
  current.y += (target.y - current.y) * k;
  render();

  if (Math.abs(target.x - current.x) < 0.0005 && Math.abs(target.y - current.y) < 0.0005) {
    frame = 0;
    last = 0;
    return;
  }
  frame = requestAnimationFrame(tick);
}

function wake() {
  if (!frame) frame = requestAnimationFrame(tick);
}

function onPointerMove(event) {
  if (event.pointerType && event.pointerType !== "mouse") return;
  target.x = (event.clientX / window.innerWidth) * 2 - 1;
  target.y = (event.clientY / window.innerHeight) * 2 - 1;
  wake();
}

function recenter() {
  target.x = 0;
  target.y = 0;
  wake();
}

function enable() {
  if (active) return;
  active = true;
  window.addEventListener("pointermove", onPointerMove, { passive: true });
  document.documentElement.addEventListener("pointerleave", recenter);
  window.addEventListener("blur", recenter);
}

function disable() {
  if (!active) return;
  active = false;
  window.removeEventListener("pointermove", onPointerMove);
  document.documentElement.removeEventListener("pointerleave", recenter);
  window.removeEventListener("blur", recenter);
  cancelAnimationFrame(frame);
  frame = 0;
  last = 0;
  target = { x: 0, y: 0 };
  current = { x: 0, y: 0 };
  for (const { el } of layers) el.style.transform = "";
}

function update() {
  if (finePointer.matches && !reducedMotion.matches) enable();
  else disable();
}

reducedMotion.addEventListener("change", update);
finePointer.addEventListener("change", update);
update();
