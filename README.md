# Retro NG Kart

Jeu de course rétro en 3D (Angular + Three.js), sur le moteur de ng-awesome-kart.

- **Course** : 3 tours contre 7 pilotes IA tirés au hasard (100cc), décompte, classement en direct, résultats.
- **Pilotes** : 12 pilotes, chacun avec ses stats.
- **Sandbox** : conduite libre dans la ville, tours chronométrés.
- **Défis** (à venir) : objectifs à remplir sur chaque circuit.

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
  - `ai/racing-line.ts` : trajectoire des IA, calculée une fois par circuit à partir des sols et des checkpoints (A* qui évite les murs et l'herbe, lissé). `ai/ai-driver.ts` : le pilote IA, avec les mêmes commandes que le joueur (accélérer, tourner, lever le pied en virage, se dégager d'un mur).
  - `race/` : l'écran de course (canvas + HUD), `stick/` : joystick tactile.
  - `models/rules.ts` : modes de jeu (`GameMode`), cylindrées (`Difficulty`), règles d'une course (`laps: null` = sans fin). `models/challenge.ts` : modèle des futurs défis.
- `src/app/pages/` : les écrans (titre, choix du pilote, sandbox, modes à venir).
- `src/assets/json/` : données du jeu (`gamedata.json` : pilotes et circuits, `maps/*.json` : un circuit).
- `src/assets/players/<pilote>/` : `sprite.png`, planche de 10×10 cases (640 px, cases de 64, ou 1280 px, cases de 128) : ligne 0 = virage gauche / tout droit / virage droite (colonnes 1 à 3), lignes 1 à 3 = drift gauche (colonnes 0 à 2) et droite (3 à 5) avec fumée, étincelles bleues, rouges ; `bg.png`, fond de la case de sélection. Les 8 pilotes en 128 px viennent de PixelLab (vues nord-ouest, nord, nord-est).

Angular 22 standalone, zoneless, signals, `OnPush`.

## Circuits

Un circuit = une image du sol (`map`), une image des zones roulables (`normales` : le rouge donne l'adhérence, 0 = mur), un fond panoramique, une musique (`music`, `musicVolume`), des checkpoints, des bâtiments, des sprites et des objets. Voir `src/assets/json/maps/city.json`.

- **Checkpoints** : dans l'ordre du tour, le **dernier est la ligne d'arrivée**. Le circuit doit être une boucle (de l'arrivée, on doit pouvoir rouler jusqu'au premier checkpoint).
- **Départ** : `startPosition` est l'avant de la grille, juste derrière la ligne d'arrivée, et `direction` le sens de départ (0 = vers le bas de l'image, 90 = vers la droite, 180 = vers le haut, 270 = vers la gauche). Les karts se placent derrière, sur deux colonnes, le joueur en dernier.

## Crédits

- Musique de Retro City : « Pixel Speedster », générée avec [Suno](https://suno.com) (offre Basic : usage non commercial, crédit obligatoire).
