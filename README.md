# Retro NG Kart

Jeu de course rétro en 3D (Angular + Three.js), sur le moteur de ng-awesome-kart.

- **Sandbox** : conduite libre dans la ville, tours chronométrés.
- **Course** (à venir) : plusieurs tours contre des pilotes IA.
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
  - `race/` : l'écran de course (canvas + HUD), `stick/` : joystick tactile.
  - `models/rules.ts` : modes de jeu (`GameMode`), cylindrées (`Difficulty`), règles d'une course (`laps: null` = sans fin). `models/challenge.ts` : modèle des futurs défis.
- `src/app/pages/` : les écrans (titre, choix du pilote, sandbox, modes à venir).
- `src/assets/json/` : données du jeu (`gamedata.json` : pilotes et circuits, `maps/*.json` : un circuit).

Angular 22 standalone, zoneless, signals, `OnPush`.

## Circuits

Un circuit = une image du sol (`map`), une image des zones roulables (`normales` : le rouge donne l'adhérence, 0 = mur), un fond panoramique, une musique (`music`, `musicVolume`), des checkpoints (dans l'ordre du tour), des bâtiments, des sprites et des objets. Voir `src/assets/json/maps/city.json`.

## Crédits

- Musique de Retro City : « Pixel Speedster », générée avec [Suno](https://suno.com) (offre Basic : usage non commercial, crédit obligatoire).
