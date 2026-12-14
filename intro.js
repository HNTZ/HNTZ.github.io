// Animation d'arrivée, en trois temps :
// 1. Au milieu d'un écran de la couleur du premier plan, les lettres de « Bonjour » tombent une à
//    une, des u s'ajoutent au même rythme (« Bonjouuuuuuuuuuur ») comme un élastique qu'on tire, le r
//    tombe en dernier, puis tout claque et le mot revient à ses proportions normales (les lettres
//    s'affinent avec un petit effet boomerang, puis la hauteur redescend).
// 2. Une fois l'image du soleil chargée, les crêtes du paysage tombent une à une, de l'avant vers le
//    fond, pendant que le mot rétrécit en remontant à sa place.
// 3. Ensemble : le ciel s'anime et le texte apparaît.
// Piloté par des ressorts : écrasement et étirement, mouvements qui se chevauchent.
// Rien de tout ça sans JS ou avec prefers-reduced-motion : le HTML affiche directement « Bonjour ».

// ---------------------------------------------------------------------------------------------
// Réglages. Temps en secondes, distances en em (taille du mot). Pour un ressort : k = raideur
// (plus haut = plus vif), c = frottement (bas = ça rebondit, haut = ça se pose sans osciller).
// ---------------------------------------------------------------------------------------------
const R = {
  // 2. Crêtes (des pans plein écran ; départ un écran plus haut : .arrive .layer--ridge dans styles.css)
  sceneAfterText: 0.15,   // pause entre la fin du « Bonjour » et la chute de la première crête
  sceneGap: 0.16,         // délai entre deux couches
  sceneGravity: 8,        // gravité, en hauteurs d'écran / s²
  sceneLand: { k: 1400, c: 52 },   // amorti à l'atterrissage (la couche s'enfonce un peu puis remonte)

  // 3. Final : ciel (styles.css : .sky) et texte (styles.css : .go)
  shrinkDuration: 1.1,    // pendant la chute des crêtes, le mot rétrécit en remontant à sa place
  shrinkEase: "cubic-bezier(0.65, 0, 0.3, 1)", // départ lent (ease in), arrivée douce
  finalAfterScene: 0.15,  // pause entre l'atterrissage de la dernière crête et le final (ciel + texte)
  skyDuration: 3.4,       // durée de l'animation du ciel (doit couvrir les animations .sky de styles.css)

  // 1. Rythme des lettres
  gap: 0.045,             // délai entre l'apparition de deux lettres
  extraU: 10,             // nombre de u ajoutés
  holdAfterR: 0.14,       // pause entre l'atterrissage du r et le claquement

  // Chute de chaque lettre
  dropFrom: -0.7,         // hauteur de départ, au-dessus de sa place
  gravity: 30,            // gravité (em/s²) : plus haut = chute plus rapide
  fadeIn: 10,             // vitesse d'apparition (1 / durée du fondu)
  fallStretch: 0.02,      // étirement vertical selon la vitesse de chute
  landSquash: 0.9,        // force de l'écrasement à l'atterrissage
  landSpring: { k: 500, c: 30 },   // retour après l'écrasement
  uOpen: { k: 300, c: 35 },        // ouverture de la place d'un u ajouté

  // Étirement du mot pendant que les u s'ajoutent
  fitMargin: 0.97,        // part de la largeur disponible que le mot peut occuper
  stretchHeight: 0.5,     // combien il grandit en hauteur quand il se serre (0 = pas du tout)
  stretchSpring: { k: 420, c: 41 },

  // Claquement
  uCollapse: { k: 1100, c: 60 },   // rétractation des u
  uCollapseStagger: 0.007,         // décalage entre deux u qui se rétractent (du dernier au premier)
  widthSpring: { k: 300, c: 12 },  // largeur des lettres qui revient à la normale (c bas = boomerang)
  widthKick: 2.6,                  // élan du boomerang (vers plus étroit)
  heightSpring: { k: 130, c: 19 }, // hauteur qui redescend aux proportions normales (k bas = plus lent)
  // Taille finale du mot : --hello-small dans styles.css ; taille pendant l'animation : .arrive .hello-word
};

const root = document.documentElement;
const word = document.querySelector(".hello-word");

// Ressort amorti : la valeur x suit la cible t avec raideur k et frottement c
class Spring {
  constructor(x, k = 170, c = 14) { this.x = x; this.v = 0; this.t = x; this.k = k; this.c = c; }
  step(dt) {
    const a = -this.k * (this.x - this.t) - this.c * this.v;
    this.v += a * dt;
    this.x += this.v * dt;
  }
  get resting() { return Math.abs(this.x - this.t) < 0.002 && Math.abs(this.v) < 0.01; }
}

const wait = (ms) => new Promise((r) => setTimeout(r, ms));

// Les crêtes tombent une à une, de l'avant vers le fond, et s'amortissent en se posant.
// On passe par la propriété « translate », qui s'ajoute à la parallaxe (« transform ») sans la gêner.
// La promesse se résout dès que la dernière couche touche : le texte enchaîne pendant l'amorti.
function dropScene() {
  const layers = [...document.querySelectorAll(".scene .layer--ridge")].reverse().map((el, i) => ({
    el, start: i * R.sceneGap, y: -1, vy: 0, landed: false, spring: null,
  }));
  return new Promise((resolve) => {
    let t = 0, last = performance.now(), resolved = false;
    requestAnimationFrame(function step(now) {
      const dt = Math.min((now - last) / 1000, 1 / 20);
      last = now;
      t += dt;
      const H = window.innerHeight;
      for (const l of layers) {
        if (t < l.start) continue;
        if (!l.landed) {
          l.vy += R.sceneGravity * dt;
          l.y += l.vy * dt;
          if (l.y >= 0) {
            l.landed = true;
            l.spring = new Spring(l.y, R.sceneLand.k, R.sceneLand.c);
            l.spring.t = 0;
            l.spring.v = l.vy;   // garde l'élan : s'enfonce un peu sous sa place, puis remonte
          }
        } else {
          for (let s = 0; s < 6; s++) l.spring.step(dt / 6);
          l.y = l.spring.x;
        }
        l.el.style.translate = `0 ${(l.y * H).toFixed(2)}px`;
      }
      if (!resolved && layers[layers.length - 1].landed) { resolved = true; resolve(); }
      if (layers.every((l) => l.landed && l.spring.resting)) {
        for (const l of layers) l.el.style.translate = "0 0";
        return;
      }
      requestAnimationFrame(step);
    });
  });
}

// Temps 2 et 3. Le mot est alors en grand au milieu de l'écran ; ratio = taille finale / grande taille.
async function revealScene(ratio) {
  // 2. On attend l'image du soleil (le visage), puis les crêtes tombent
  const face = document.querySelector(".sun-face img");
  if (face && !face.complete) {
    await Promise.race([new Promise((r) => { face.onload = face.onerror = r; }), wait(2000)]);
  }
  if (face) await face.decode().catch(() => {});
  await wait(R.sceneAfterText * 1000);

  // Pendant que les crêtes tombent, le mot rétrécit en remontant à sa place.
  // La page passe tout de suite à sa mise en page finale (le texte, encore invisible, est à sa place) ;
  // le mot, lui, part de son apparence d'avant (grand, au milieu) par une transformation qui se
  // relâche : rien n'est recalculé dans la mise en page pendant le mouvement, donc c'est fluide.
  const before = word.getBoundingClientRect();
  const beforeCenter = before.top + before.height / 2;
  word.style.fontSize = "";
  word.style.transform = "";
  root.classList.add("said");                   // le mot prend sa taille finale (voir styles.css)
  const after = word.getBoundingClientRect();
  const dy = beforeCenter - (after.top + after.height / 2);
  word.style.transformOrigin = "50% 50%";
  word.style.transform = `translateY(${dy.toFixed(2)}px) scale(${(1 / ratio).toFixed(4)})`;
  word.getBoundingClientRect();                 // fixe l'état de départ avant la transition
  word.style.transition = `transform ${R.shrinkDuration}s ${R.shrinkEase}`;
  word.style.transform = "none";
  const shrunk = wait(R.shrinkDuration * 1000 + 50).then(() => {
    word.style.transition = "";
    word.style.transform = "";
    word.style.transformOrigin = "";
    word.style.opacity = "";
  });

  await dropScene();
  await wait(R.finalAfterScene * 1000);

  // 3. Ensemble : le ciel s'anime et le texte apparaît
  root.classList.add("sky", "go");
  await shrunk;

  await wait(1500);
  root.classList.remove("arrive");
  for (const el of document.querySelectorAll(".scene .layer--ridge")) el.style.translate = "";
}

async function run() {
  window.__introStarted = true;
  // Les largeurs dépendent de la police : on l'attend un court instant, sinon on joue avec la police de secours
  await Promise.race([document.fonts.load('italic 100px "Instrument Serif"'), wait(600)]);
  // On attend que le décor soit cuit et chargé : sinon les premières images saccadent et l'animation se traîne
  if (document.readyState !== "complete") {
    await Promise.race([new Promise((r) => addEventListener("load", r, { once: true })), wait(1200)]);
  }
  // Puis que le navigateur ait fini de peindre le décor : trois images fluides d'affilée (une seconde au plus)
  await new Promise((r) => {
    let prev = performance.now(), smooth = 0;
    const limit = prev + 1000;
    requestAnimationFrame(function check(now) {
      smooth = now - prev < 24 ? smooth + 1 : 0;
      prev = now;
      if (smooth >= 3 || now > limit) r(); else requestAnimationFrame(check);
    });
  });

  const letters = [...word.querySelectorAll(".ch")];
  const u = letters.find((el) => el.textContent === "u");
  const lastR = letters[letters.length - 1];
  const uWidth = u.getBoundingClientRect().width;
  for (const el of letters) el.style.opacity = "0";   // chaque lettre attend son tour
  word.style.opacity = "1";

  // Taille finale du mot (plus petite) : le mot s'y réduit en réaction, à la fin
  const bigSize = parseFloat(getComputedStyle(word).fontSize);
  const probe = document.createElement("div");
  probe.style.cssText = "position:absolute;visibility:hidden;font-size:var(--hello-small)";
  word.append(probe);                          // dans le mot, pour hériter de --hello-small
  const ratio = parseFloat(getComputedStyle(probe).fontSize) / bigSize;
  probe.remove();

  // Le mot se joue au milieu de l'écran (le texte dessous, invisible, occupe déjà sa place) :
  // décalage vertical entre sa place et le centre de l'écran
  const box = word.getBoundingClientRect();
  const offset = window.innerHeight / 2 - (box.top + box.height / 2);

  // Tout ce qui tombe : les lettres de « Bonjou », puis les u ajoutés, puis le r en dernier.
  // Chaque lettre tombe d'au-dessus, étirée par la vitesse, et s'écrase un peu en atterrissant.
  // Les u ajoutés ouvrent leur place (g : 0 → 1) pendant leur chute.
  const drops = [];
  const extras = [];
  function drop(el, extra) {
    const d = { el, extra, g: new Spring(extra ? 0 : 1, R.uOpen.k, R.uOpen.c), y: R.dropFrom, vy: 0, op: 0, landed: false,
      sq: new Spring(0, R.landSpring.k, R.landSpring.c), closing: false };
    d.g.t = 1;
    drops.push(d);
    if (extra) extras.push(d);
  }
  function addU() {
    const el = document.createElement("span");
    el.className = "ch ch--extra";
    el.textContent = "u";
    el.style.opacity = "0";
    (extras.length ? extras[extras.length - 1].el : u).after(el);
    drop(el, true);
  }

  // Le mot entier, en échelle visible par rapport à la grande taille. Pendant l'étirement il s'écrase
  // en largeur et grandit en hauteur (volume conservé), amorti critique : aucune oscillation.
  // Au claquement, d'un seul mouvement : la largeur des lettres revient à la normale en la
  // dépassant un peu (effet boomerang), et la hauteur, plus lente, redescend la rejoindre.
  const whole = { sx: new Spring(1, R.stretchSpring.k, R.stretchSpring.c), sy: new Spring(1, R.stretchSpring.k, R.stretchSpring.c) };

  const base = letters.slice(0, -1);          // B o n j o u
  let t = 0;
  let last = performance.now();
  let phase = "build";
  let next = 0;
  let collapseAt = 0;

  function fit() {
    let natural = 0;
    for (const el of letters) natural += el.offsetWidth;
    for (const e of extras) natural += uWidth * Math.max(0, e.g.x);
    return Math.min(1, (word.clientWidth * R.fitMargin) / natural);
  }

  function frame(now) {
    const dt = Math.min((now - last) / 1000, 1 / 20);
    last = now;
    t += dt;
    const steps = 6, h = dt / steps;

    // --- Déroulé : une lettre à la fois, à intervalle régulier ---
    while (phase === "build" && t >= next) {   // plusieurs d'un coup si une image saute
      if (drops.length < base.length) drop(base[drops.length], false);
      else if (extras.length < R.extraU) addU();
      else { drop(lastR, false); phase = "hold"; }
      next += R.gap;
    }
    // On lâche un court instant après que le r a atterri
    if (phase === "hold" && !collapseAt && drops.every((d) => d.landed)) collapseAt = t + R.holdAfterR;
    if (phase === "hold" && collapseAt && t >= collapseAt) {
      phase = "snap";
      whole.sx.t = 1; whole.sx.k = R.widthSpring.k; whole.sx.c = R.widthSpring.c; whole.sx.v -= R.widthKick;
      whole.sy.t = 1; whole.sy.k = R.heightSpring.k; whole.sy.c = R.heightSpring.c;
      // Ça lâche : les u se rétractent du dernier au premier, très vite
      extras.slice().reverse().forEach((e, i) => setTimeout(() => {
        e.closing = true; e.g.k = R.uCollapse.k; e.g.c = R.uCollapse.c; e.g.t = 0;
      }, i * R.uCollapseStagger * 1000));
    }
    if (phase === "snap" && extras.every((e) => e.g.x < 0.04)) {
      phase = "settle";
      for (const e of extras) { e.el.remove(); drops.splice(drops.indexOf(e), 1); }
      extras.length = 0;
    }

    // --- Physique ---
    for (const d of drops) {
      for (let s = 0; s < steps; s++) { d.g.step(h); d.sq.step(h); }
      d.op = Math.min(1, d.op + dt * R.fadeIn);
      if (!d.landed) {
        d.vy += R.gravity * dt;
        d.y += d.vy * dt;
        if (d.y >= 0) { d.y = 0; d.landed = true; d.sq.v += d.vy * R.landSquash; d.vy = 0; }
      }
    }

    if (phase === "build" || phase === "hold") {
      const f = fit();
      whole.sx.t = f;
      whole.sy.t = 1 + (1 - f) * R.stretchHeight;            // plus il est serré, plus il grandit
    }
    for (let s = 0; s < steps; s++) { whole.sx.step(h); whole.sy.step(h); }

    // --- Rendu ---
    for (const d of drops) {
      const g = Math.max(0, d.g.x);
      const fall = d.landed ? 0 : d.vy * R.fallStretch;  // étiré par la vitesse pendant la chute
      const sx = (d.closing ? g : 1) * (1 + d.sq.x - fall * 0.6);
      const sy = (1 - d.sq.x + fall) * (d.closing ? 0.6 + 0.4 * g : 1);
      if (d.extra) d.el.style.width = `${(uWidth * Math.min(g, 1)).toFixed(2)}px`;
      d.el.style.opacity = d.op.toFixed(3);
      d.el.style.transform = `translateY(${d.y.toFixed(4)}em) scale(${sx.toFixed(4)}, ${sy.toFixed(4)})`;
    }
    word.style.transform = `translateY(${offset.toFixed(2)}px) scale(${whole.sx.x.toFixed(4)}, ${whole.sy.x.toFixed(4)})`;

    const done = phase === "settle" && whole.sx.resting && whole.sy.resting && drops.every((d) => d.landed && Math.abs(d.sq.x) < 0.002);
    if (done || t > 6) return finish();
    requestAnimationFrame(frame);
  }

  function finish() {
    extras.forEach((e) => e.el.remove());
    for (const el of letters) { el.style.opacity = ""; el.style.transform = ""; }
    // Le mot reste en grand au milieu de l'écran pour la suite
    word.style.fontSize = `${bigSize}px`;
    word.style.transform = `translateY(${offset.toFixed(2)}px)`;
    revealScene(ratio);
  }

  requestAnimationFrame((now) => { last = now; requestAnimationFrame(frame); });
}

if (word && root.classList.contains("arrive")) run();
