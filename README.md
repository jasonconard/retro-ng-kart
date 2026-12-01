# Retro NG Kart

Jeu de course rétro en 3D (Angular + Three.js), sur le moteur de ng-awesome-kart.

- **Course** : 3 tours contre 7 pilotes IA tirés au hasard (100cc), décompte, classement en direct, résultats.
- **Pilotes** : 12 pilotes, chacun avec ses stats.
- **Retro City** : de nuit sous la pluie, éclairée par les lampadaires ; l'étang du parc fait tomber les karts.
- **Neon Harbour** : un port de nuit sous la bruine, entre entrepôts et piles de conteneurs, avec un long ponton sans garde-fou au-dessus de l'eau.
- **Sandbox** : conduite libre dans la ville, tours chronométrés.
- **Défis** (à venir) : objectifs à remplir sur chaque circuit.

En ligne : https://jasonconard.github.io/retro-ng-kart/ (publié sur la branche `gh-pages` à chaque push sur `main`, voir `.github/workflows/gh-pages.yml` : lint, tests, build avec `--base-href /retro-ng-kart/`).

Node.js 22.22+, 24.15+ ou 26+ (voir `.nvmrc`).

## Commandes

- `npm start` : serveur de dev sur `http://localhost:4200/`.
- `npm run build` : build de production dans `dist/`.
- `npm test` : tests unitaires (Vitest).
- `npm run lint` / `npm run lint:fix` : ESLint + Prettier (mêmes règles que pk-project : guillemets doubles, 80 colonnes, un attribut HTML par ligne, règles unicorn). Lancer `lint:fix` avant de commiter.

## Organisation du code

- `src/app/engine/` : le moteur de course.
  - `services/game.service.ts` : la boucle de jeu, un seul `requestAnimationFrame` avec une physique à pas fixe de 60 Hz et un rendu interpolé, hors de la détection de changements d'Angular. Le HUD ne lit que des signals (`time`, `lap`, `lapTimes`, `receivedItems`, `result`).
  - `services/racer.service.ts` : physique du kart (accélération, virages, saut, drift, turbo), checkpoints, objets.
  - `services/circuit.service.ts` : chargement d'un circuit (sol, décor, bâtiments, sprites, objets).
  - `world/` : le décor vivant. `lightmap.ts` (lumière de nuit : ambiance + lampadaires, précalculée), `water.ts` (zones d'eau tirées des couleurs de la map), `rain.ts` (pluie adaptée du `RainHelper` de pk-project : z vers le haut, sol à z = 0), `splash.ts` (éclaboussures des karts qui tombent à l'eau), `terrain.ts` (relief : hauteurs lues dans l'image de relief, maillage du sol), `glows.ts` (halos des lampadaires, tous dessinés en un seul appel). Pas de masquage à distance : three ignore déjà ce qui sort du champ de la caméra.
  - `ai/racing-line.ts` : trajectoire des IA, calculée une fois par circuit à partir des sols et des checkpoints (A* qui évite les murs et l'herbe, lissé). `ai/ai-driver.ts` : le pilote IA, avec les mêmes commandes que le joueur (accélérer, tourner, lever le pied en virage, se dégager d'un mur).
  - `race/` : l'écran de course (canvas + HUD), `stick/` : joystick tactile.
  - `models/rules.ts` : modes de jeu (`GameMode`), cylindrées (`Difficulty`), règles d'une course (`laps: null` = sans fin). `models/challenge.ts` : modèle des futurs défis.
- `src/app/pages/` : les écrans (titre, choix du pilote, sandbox, modes à venir).
- `src/assets/json/` : données du jeu (`gamedata.json` : pilotes et circuits, `maps/*.json` : un circuit).
- `src/assets/players/<pilote>/` : `sprite.png`, planche de 10×10 cases (640 px, cases de 64, ou 1280 px, cases de 128) : ligne 0 = virage gauche / tout droit / virage droite (colonnes 1 à 3), lignes 1 à 3 = drift gauche (colonnes 0 à 2) et droite (3 à 5) avec fumée, étincelles bleues, rouges ; `bg.png`, fond de la case de sélection. Les 12 pilotes viennent de PixelLab (planches de 1280 px ; vues de course nord-ouest, nord, nord-est). Lignes 4 à 7 (8 par ligne) : les 32 vues à 360° du menu de choix (`turntable: 32` dans `gamedata.json`), de face puis en tournant ; non sélectionné, le pilote est montré de face, sélectionné, il fait un tour en 4 s. Ces vues sont les 8 rotations PixelLab plus, entre deux voisines, 3 vues générées par `animate_image` (images de départ et d'arrivée fixées) ; `tools/turntable_sheet.py` les nettoie et les place dans la planche.

Angular 22 standalone, zoneless, signals, `OnPush`.

## Circuits

Un circuit = une image du sol (`map`), une image des zones roulables (`normales` : le rouge donne l'adhérence, 0 = mur), un fond panoramique, une musique (`music`, `musicVolume`), des checkpoints, des bâtiments, des sprites et des objets. Voir `src/assets/json/maps/city.json`.

- **Checkpoints** : dans l'ordre du tour, le **dernier est la ligne d'arrivée**. Le circuit doit être une boucle (de l'arrivée, on doit pouvoir rouler jusqu'au premier checkpoint).
- **Départ** : `startPosition` est l'avant de la grille, juste derrière la ligne d'arrivée, et `direction` le sens de départ (0 = vers le bas de l'image, 90 = vers la droite, 180 = vers le haut, 270 = vers la gauche). Les karts se placent derrière, sur deux colonnes, le joueur en dernier.

## Crédits

- Musique de Retro City : « Pixel Speedster », générée avec [Suno](https://suno.com) (offre Basic : usage non commercial, crédit obligatoire).
- **Météo** (`weather`) : `{ "type": "rain", "density": 0..1, "grip": 0..1 }`. `grip` < 1 rend le sol glissant : le kart suit sa direction avec un temps de retard (la stat `traction` aide).
- **Eau** (`water`) : `colors` (les pixels de la map de ces couleurs, à `tolerance` près, plus les murs qui les bordent), `respawnDelay` (ms). Un kart qui y entre (sauf en plein saut) coule, puis est repêché sur la trajectoire des IA, au point le plus proche de la berge, dans le sens de la course : le temps perdu est la pénalité.
- **Nuit** (`lighting`) : `ambient` + `ambientColor` partout, plus une lumière sous la tête de chaque sprite listé dans `lights` (`radius`, `intensity`, `color`, position de la tête `headX` / `headZ` dans le sprite, halo `glow` et sa couleur `glowColor`). Les sprites listés sont à pleine lumière : lampadaires, réverbères, et les flèches de virage, en panneaux lumineux. La lumière est précalculée une fois par circuit et multipliée dans la texture du sol ; karts et sprites prennent la lumière de leur position (`minKartLight` au minimum), le fond est assombri par `skyLight`.
- **Barrières en relief** (`barriers`) : les murs fins du sol (barrières roses dessinées sur la map) en pavés de `height` de haut, texture `sprites/barrier.png` (un clou de 8×8) répétée, au moins `minLight` de lumière. Les `rects` (`[x, y, largeur, hauteur]` en pixels de map) sont les murs de `city-grounds.png` hors immeubles, eau et socles de lampadaires, découpés en rectangles ; toutes les barrières sont dessinées en un seul appel. La collision reste celle de l'image des sols.
- **Neon Harbour** : sol en tuiles Wang 32 px générées avec PixelLab (4 tilesets chaînés : eau ↔ quai, eau ↔ ponton, quai ↔ asphalte, quai ↔ ponton, sur une palette commune dont les bleus sont réservés à l'eau) ; `tools/harbour_map.py` assemble la map, les sols et le JSON depuis la disposition décrite dans le script (terrain de chaque sommet de la grille, tracé, conteneurs, entrepôts, lampadaires, checkpoints). Façades des conteneurs, des entrepôts et du phare, et fond panoramique : PixelLab.
- **Relief du sol** (`heightmap`, `heightScale`) : une image en niveaux de gris de la taille de la map, 128 = niveau du sol, `heightScale` unités pour 127 niveaux. Le sol devient une grille en relief (un point tous les 4 px), karts, caméra, décor et pluie suivent sa hauteur, et les pentes ralentissent en montée et accélèrent en descente. Pour Retro City, `tools/city_heights.py` la génère depuis la map : herbe du parc à +2 (pentes douces vers le sable), eau à −4, ponts au niveau du sable.
- **Reliefs** (`reliefs`) : des morceaux de la map surélevés de `height` au-dessus de `base` (les bordures florales du parc, 3 px au-dessus de l'herbe), descendus jusqu'au sol le plus bas dessous (pas de vide sur une pente ; les barrières aussi) : le dessus montre la map elle-même, les côtés étirent ses pixels du bord (le bois). Les `rects` couvrent les bordures (bois + herbe + fleurs), qui sont aussi des murs dans `city-grounds.png`.
- **Façades** (`facades`, puis `facade` sur chaque bâtiment) : textures répétées sur les murs (2 pixels de texture par pixel de map), `ground` en option pour un rez-de-chaussée (vitrines). Textures PixelLab dans `src/assets/img/buildings/`.
