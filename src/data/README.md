# Données modifiables à la main (`src/data/`)

Quelques réglages du jeu rangés dans des fichiers JSON simples, pour les changer sans
chercher dans le code. Ils sont intégrés au jeu **à la compilation** : après une
modification, relancer `npm start` (ou le build). Chaque valeur est vérifiée au
chargement : une valeur manquante ou invalide reprend la valeur par défaut, avec un
avertissement dans la console du navigateur (« src/data/… »).

Le JSON n'accepte pas de commentaires : chaque champ est expliqué ici. Garder les
guillemets, les virgules entre les lignes, et un point (pas une virgule) dans les
nombres décimaux.

## `jauge-depart.json` — la jauge de départ

La jauge du décompte (tenir l'accélérateur pousse le curseur de 0 à 1). Où il se
trouve au « GO » donne le départ : gris normal, jaune « Bon départ », vert
« Départ turbo ! », rouge « Calé ! ».

| Champ | Défaut | Sens |
| --- | --- | --- |
| `bonDepartDes` | 0.6 | début du jaune (part de la jauge, 0 à 1) |
| `turboDes` | 0.7 | début du vert |
| `caleDes` | 0.75 | début du rouge, jusqu'au bout |
| `monteeMs` | 1200 | accélérateur tenu : temps pour traverser toute la jauge à l'allure 1 (ms) |
| `descenteMs` | 1200 | lâché : temps pour revenir du bout au début à l'allure 1 (ms) |
| `allureAppui` | 0.3 | dès l'appui (ou le lâcher), le curseur part à cette part de sa vitesse |
| `allureMax` | 1.6 | tenu longtemps, il finit à cette part de sa vitesse |
| `allureMaxMs` | 1200 | il l'atteint après ce temps tenu (ms), peu à peu |
| `ralentiDansLeVert` | 0.6 | dans le vert, le curseur monte à cette part de sa vitesse |
| `caleMs` | 1000 | calé : le kart reste immobile ce temps après le GO (ms) |

Les trois crans doivent rester dans l'ordre `bonDepartDes ≤ turboDes ≤ caleDes`,
sinon les trois reprennent leur valeur par défaut. Les IA visent ces mêmes zones.

## `lieux.json` — les noms des lieux de l'île

`"identifiant": "Nom affiché"`, pour les lieux nommés (phares, villages, fermes, ports,
lacs, cols…) : grande carte, carnet, nom de zone en haut de l'écran. Ne pas changer
les identifiants (à gauche), seulement les noms.

Les lieux sont générés par `tools/hub/place_names.py` (dans
`src/app/engine/hub/carnet/island-places.ts`) : ce fichier les **renomme** par-dessus,
sans toucher au générateur. Un lieu absent du fichier garde son nom généré (ainsi les
nouveaux lieux d'une future génération) ; une ligne dont l'identifiant n'existe plus
est ignorée.

## `pilotes.json` — les pilotes et leurs stats

Par identifiant de pilote : `nom` (affiché) et ses stats, de 1 (faible) à 6 environ
(0 à 20 accepté) :

| Champ | Sens |
| --- | --- |
| `speed` | vitesse de pointe (n'ajoute qu'un peu : +8 % de 1 à 6) |
| `acceleration` | accélération |
| `weight` | poids (chocs, poussées) |
| `handling` | maniabilité (virage) |
| `traction` | adhérence (dérapage, hors-piste) |
| `luck` | chance (objets tirés) |
| `width` | largeur du kart |

Ces valeurs l'emportent sur celles de `src/assets/json/gamedata.json` (qui restent la
valeur par défaut, et que les bancs d'essai des tests lisent encore). Un pilote absent
du fichier garde celles de `gamedata.json`.
