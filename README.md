# Portfolio de Lucas Heintz

Site d'une seule page en HTML, CSS et JS vanilla, sans build ni dépendance.

## Lancer en local

```powershell
node serve.mjs
```

Puis ouvrir http://localhost:4321. Ouvrir `index.html` directement dans le navigateur marche aussi.

## Fichiers

- `index.html` : contenu, filtre SVG des nuages et paysage en SVG inline.
- `styles.css` : ciel, typographie, grain, mise en page.
- `main.js` : au chargement (et après un redimensionnement), rend chaque couche SVG une seule fois en image, pour que les filtres ne soient pas recalculés à chaque mouvement ; puis parallaxe au mouvement de la souris (lerp dans requestAnimationFrame), coupée sur tactile et avec `prefers-reduced-motion`.
- `tools/generate-scene.mjs` : génère le cadre en papier (à partir de `tools/frame.json`), le soleil, les collines (bruit lissé, graine fixe), les lisières de sapins et les grands sapins du premier plan, la cathédrale et quelques toits, et les réinjecte dans `index.html` entre les marqueurs `scene:land`. À relancer avec `node tools/generate-scene.mjs` après avoir changé une couleur, une forme ou une forêt dans le tableau `LAYERS`.
- `tools/trace-frame.py` : trace l'image source du cadre (aplats de couleur sur fond magenta, une couleur par feuille) en chemins SVG dans `tools/frame.json`. Les ombres dessinées dans l'image comptent pour la feuille sur laquelle elles tombent (sinon la feuille du fond apparaît dans les creux), chaque feuille ne garde que ses propres morceaux (un petit nuage n'est pas recopié dans les feuilles derrière lui), les contours sont lissés et les miettes jetées. Python + Pillow, sans autre dépendance : `python tools/trace-frame.py image.png tools/frame.json`. L'image source n'est pas dans le dépôt (générée avec ChatGPT) ; `frame.json` suffit pour régénérer le site.
- `intro.js` : animation d'arrivée du « Bonjour ».
- `serve.mjs` : petit serveur statique pour la prévisualisation (html, css, js, svg, ico, jpg).
- `favicon.svg` : coucher de soleil sur les collines.
- `soleil-lucas.jpg` : le visage de Lucas (240 px, noir et blanc, sans métadonnées), recadré depuis sa photo, pour le soleil.

## Direction

- Collines rondes façon Vosges au coucher du soleil, accordées au ciel : les lointains prennent la brume lavande et rose de l'horizon, les plans proches le vert bleuté des sapins, jusqu'au vert nuit du premier plan. Les trois plans proches portent des lisières de forêt (deux rangs serrés d'épicéas de hauteurs inégales) ; les grands sapins des côtés et les fougères viennent du cadre en papier. Chaque épicéa est une flèche étroite dessinée branche par branche (pointes qui retombent, encoches irrégulières, côtés différents). Le soleil se couche dans la vallée, au centre.
- Pas de contour : des aplats en dégradé, plus clairs vers le bas (brume dans les vallées), et un grain sur toute la page.
- Nuages en papier découpé : trois feuilles pendent du haut de l'écran (indigo, lavande, rose), peintes comme les collines (dégradé plus clair vers le bas) ; elles descendent une à une quand le ciel s'anime. En bas, le sous-bois du même dessin (grands sapins, fougères, herbes hautes) est fondu dans les deux plans de collines les plus proches : un seul groupe, même encre, même mouvement. Toutes les feuilles, en haut comme en bas, portent la même ombre douce. Formes tracées depuis une image générée avec ChatGPT (voir `tools/trace-frame.py`) ; couleurs, ombres et animation sont celles du site.
- Titre : un grand « Bonjour » jaune (décoratif, `aria-hidden`), puis « Je suis Lucas Heintz, ingénieur logiciel full stack orienté UX ». Le `<h1>` se lit « Bonjour, je suis Lucas Heintz… » pour les lecteurs d'écran.
- Animation d'arrivée (`intro.js`), dans cet ordre :
  1. Au milieu d'un écran entièrement de la couleur du premier plan, « Bonjour » se construit en environ deux secondes : chaque lettre tombe d'au-dessus à sa place, une à une ; après le u, des u s'ajoutent au même rythme (le mot s'écrase en largeur et grandit en hauteur), le r tombe en dernier, puis tout claque et le mot revient à ses proportions normales (les lettres s'affinent avec un petit effet boomerang, puis la hauteur redescend).
  2. Une fois l'image du soleil chargée, les crêtes, des pans plein écran prolongés vers le bas par leur couleur (`--floor`, calculée par le générateur), tombent une à une de l'avant vers le fond et s'amortissent en se posant (propriété `translate`, qui se cumule avec la parallaxe). En même temps, le mot rétrécit en remontant à sa place (1,1 s, ease in) : la page passe d'un coup à sa mise en page finale et le mot part de son apparence d'avant par une transformation, rien n'est recalculé pendant le mouvement.
  3. Ensemble, lentement : le ciel s'anime (classe `sky` : le crépuscule se lève, le soleil monte un peu derrière les crêtes, le cadre en papier arrive feuille par feuille) et le texte apparaît (classe `go`).
  Tous les réglages sont en tête de `intro.js` (objet `R`). L'animation démarre une fois le décor peint, pour ne pas saccader. Ni avec `prefers-reduced-motion` ni sans JS : la page est alors affichée directement.
- Cathédrale de Strasbourg en silhouette sur le troisième plan, avec quelques toits de la ville à ses pieds, dans la couleur de sa brume.
- Le visage de Lucas, à peine visible dans le soleil (`.sun-face`, ajouté par le générateur dans la couche du soleil) : fondu en multiplication sur le disque, il dépasse de la crête. Il apparaît doucement (fondu de 2,4 s) pendant que le ciel s'anime, puis ne bouge plus. Affiché directement avec `prefers-reduced-motion`.
- Typographie : Instrument Serif (titre, phrase) et Instrument Sans (texte courant), via Google Fonts.
