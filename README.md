# Roam Riders

Un jeu de kart rétro en 3D low poly, dans le navigateur (anciennement Retro NG Kart). On roule librement sur une île immense (montagnes, volcan, déserts, ville, forêts, météo, jour et nuit), on y découvre des lieux et des animaux, et les circuits et arènes posés sur l'île se jouent sur place : courses contre 7 pilotes IA, coupes, objets, batailles et autres modes d'arène. Au clavier, au tactile ou à la manette, sur ordinateur, tablette et téléphone ; installable comme une application.

**Jouer en ligne : https://jasonconard.github.io/retro-ng-kart/**

Angular 22 (standalone, zoneless, signals) et three.js (WebGPU, repli WebGL 2).

## Démarrer

Node.js 22.22+, 24.15+ ou 26+ (voir `.nvmrc`).

```bash
npm install
npm start          # http://localhost:4200/
```

Réglages modifiables à la main (jauge de départ, noms des lieux, stats des pilotes) : fichiers JSON de [`src/data/`](src/data/README.md).

## Commandes utiles

| Commande | Rôle |
| --- | --- |
| `npm start` | Serveur de dev sur `http://localhost:4200/`. |
| `npm run build` | Build de production dans `dist/`. |
| `npm test` | Tests unitaires (Vitest), en continu. |
| `npx ng test --watch=false` | Tous les tests, une fois. |
| `npx ng test --watch=false --include src/app/chemin/fichier.spec.ts` | Un seul fichier de tests. |
| `npm run lint` | ESLint + Prettier : vérifie le code (guillemets doubles, 80 colonnes, un attribut HTML par ligne, règles unicorn). |
| `npm run lint:fix` | Corrige le formatage ; à lancer avant chaque commit. |
| `AI_BENCH=1 npx ng test --watch=false --include "**/ai-bench.spec.ts"` | Banc d'essai des IA (une vingtaine de secondes, sans navigateur) : écrit `tmp/ai-bench.md` et `tmp/ai-bench.json` (voir « Banc d'essai des IA » dans [TECHNIQUE.md](TECHNIQUE.md)). |

Viser les objets (rocher, potion, shuriken, chapeau, étoiles filantes, foudre ; le missile montre seul sa cible, le kart devant ; les autres partent dès l'appui) :

- tactile : maintenir le bouton objet et glisser le doigt (haut : devant, bas : derrière, côtés : de côté ; la longueur du glissement règle la portée des lancers en cloche), relâcher pour lancer ; un appui court lance droit devant ;
- manette : maintenir LB (ou X) et viser au stick droit (direction, et portée selon l'inclinaison), relâcher ; stick droit au repos : comme au clavier ;
- clavier : maintenir F (flèche Bas en plus : derrière), relâcher ; plus on maintient, plus un lancer en cloche porte loin ; la foudre verrouille seule le kart visé.

Écran d'aide (pause de l'île → Options → Aide ; maquette `design/roam-riders.pen`, page « 8 · Aide ») : deux onglets, **Objets** (les 19 objets triés par genre — Vitesse, Attaque, Piège, Défense, Zone —, un filtre par genre, une fiche par objet avec précédent / suivant : ce qu'il fait, ciblage, tenu derrière, destructible, « Reçu surtout » calculé depuis les vraies chances des boîtes `chanceTable`, astuces et commandes) et **Astuces de jeu**. Clavier : flèches, Entrée ouvre, F change d'onglet ; dans une fiche ← → ou Entrée passent à la suivante, Échap revient à la liste (manette : A, X, B). Les données : `src/app/shared/help/help-items.ts` (textes des objets ; nom, icône, genre, visée, etc. viennent de `POWERS`) et `src/app/shared/help/help-tips.ts`. **Ajouter une astuce** : une entrée dans `HELP_TIPS` de `help-tips.ts` (titre, résumé, icône Lucide, niveau `beginner` / `advanced`, `isNew` pour le badge « NOUVEAU », étapes, astuces, image facultative sous `src/assets/img/help/`) ; sa place dans la liste est sa place à l'écran. Un nouvel objet : ses textes dans `HELP_TEXTS` (un test vérifie qu'aucun ne manque).

Objet tenu derrière (étoile filante, chapeau, rocher, potion) : tant qu'on maintient le bouton objet, l'objet reste accroché derrière le kart, visible ; la visée choisit seulement où il part au relâchement (un appui court le lance aussitôt devant). Tenu, il protège des objets venus de derrière : une étoile ou un chapeau est détruit à la place du kart ; un rocher explose sur le porteur, une potion se casse sur lui. Un kart qui heurte un rocher ou une potion tenus en subit l'effet. Mettre en pause garde l'objet sans le lancer. Les 3 étoiles de l'étoile filante ×3 tournent autour du kart (elles le protègent, touchent les karts au contact) ; chaque appui en lance une.

Impact lourd (rocher explosif, rayon de l'O.V.N.I, comète) : le kart fait un salto (saut et tour complet vers l'avant) au lieu d'un tête-à-queue, et reste plus longtemps sans contrôle ; le bouclier l'arrête comme un autre choc ; en bataille il enlève un cœur.

Sons des objets (synthétisés, sans fichier, au volume des effets, d'autant plus faibles que l'objet est loin du joueur, rien de très loin ; courses à part et sur l'île) : l'O.V.N.I fait « bip-bip » de plus en plus vite à l'approche du kart visé (fort pour la cible) ; une alarme sonne tant qu'un missile nous suit, et le missile part dans un « woosh » ; le rocher explose, la potion se brise comme du verre, le chapeau part dans un coup de vent, la trace d'huile fait un petit bruit de flaque.

Son du moteur (synthétisé, sans fichier, kart du joueur seulement, île et courses à part) : un grondement grave (dents de scie + carré une octave sous elle, pulsé, un peu de souffle filtré, le tout passe-bas), de 52 Hz au ralenti à 150 Hz en haut du 4ᵉ rapport, jamais au-dessus de 175 Hz. Quatre rapports (fin à 26 / 50 / 75 / 100 % de la vitesse max) : le régime monte dans chacun puis retombe à mi-régime au passage, avec une coupure de 0,12 s. Le volume suit la charge (accélérateur, lu sur la montée du régime) plus que la vitesse : 0,11 à fond, 0,05 en roue libre, 0,035 au ralenti (× volume des effets ; muet et pause : coupé). Effets légers : boost (+5 % de note, un peu plus de mordant), dérapage, saut, eau (étouffé). Chaque pilote a sa note (±10 %) et son timbre (±15 %). Réglages : constantes `ENGINE_*` de `src/app/engine/race/engine-sound.ts`.

Jauge de départ (courses à part et de l'île) : pendant le décompte, tenir l'accélérateur (flèche haut, gâchette, ou le stick tenu sur écran tactile) pousse le curseur ; lâcher le fait revenir. Au GO : vert « Départ turbo ! », jaune « Bon départ », gris départ normal, rouge « Calé ! » (1 s immobile). Détails dans [JEU.md](JEU.md), crans dans `engine/race/start-gauge.ts`.

Effets de vitesse au turbo (île et courses à part, rien de coûteux, pas de post-traitement) : la vue s'élargit puis revient en douceur (sauf vue cinéma), la caméra recule sur un ressort, une courte secousse sur les turbos forts, et des traits de vitesse sur les bords de l'écran (orange pour la comète, jaune et bleu pour la boule elek), jamais au centre. L'intensité dépend de la source (dérapage, objet, plaque, comète…) : table `SPEED_FX` dans `engine/world/speed-fx.ts`. Réglages (Paramètres, Affichage) : « Effet de vitesse » (vue et recul), « Traits de vitesse », « Tremblements de caméra » (secousse).

Flou de vitesse (profil Ultra seulement, île et courses à part) : pendant un turbo, les côtés de l'écran se floutent vers le centre (8 échantillons le long de la ligne vers le milieu, le kart reste net), avec montée et descente douces ; force par source dans la colonne `blur` de `SPEED_FX`, longueur et zone nette dans `engine/render/motion-blur.ts` (`BLUR_LENGTH`, `BLUR_INNER`, `BLUR_OUTER`). L'image ne passe par une cible intermédiaire que pendant le flou : sans turbo, rien de plus n'est dessiné (environ 2 ms de GPU en plus pendant le flou, mesuré en Ultra). Réglage « Flou de vitesse » (Affichage, Confort) : activé par le profil Ultra, désactivable ; coupé si le système demande moins d'animations. Les anciennes sauvegardes prennent la valeur de leur profil.

Flou de chaleur (profils Qualité et Ultra) : près de la lave, l'image ondule légèrement (quelques sinusoïdes qui montent le long de l'écran, décalage de 0,4 % de la hauteur au plus, fort en bas de l'écran, rien en haut), sans flou. Son intensité (0..1) suit la lave la plus proche de la caméra : sur l'île, les points marqués lave (`ATTR_LAVA`) cherchés sur des anneaux autour d'elle toutes les 4 images, forte à moins de 18 unités, nulle au-delà de 120 ou à plus de 90 au-dessus de la lave ; en course, la distance au lac du volcan du circuit (`craterHeat`). Réglages dans `engine/render/heat-haze.ts` (`HAZE_AMPLITUDE`, `HAZE_FREQ`, `HAZE_RISE`, `HAZE_TOP`/`HAZE_BOTTOM`, `HEAT_NEAR`/`HEAT_REACH`, `HEAT_LOW`/`HEAT_HIGH`). Il passe par la même cible et le même passage que le flou de vitesse (le quad du flou lit ses échantillons à travers le décalage ; seul, un quad à un échantillon) : loin de la lave ou coupé, rien de plus n'est dessiné. Coût mesuré sur Mac (1908 × 1302) : environ 1,2 à 1,5 ms de GPU près de la lave, presque tout dû au passage plein écran en plus (un quad rouge uni coûte autant). Réglage « Flou de chaleur » (Affichage, Confort), coupé sur le profil Mobile de l'île et si le système demande moins d'animations ; les anciennes sauvegardes prennent la valeur de leur profil. Console : `hubDebug.haze(1)` force l'intensité, `hubDebug.haze()` rend celle de la lave.

Profils de performance (Paramètres, Affichage, en tête du groupe Image) : Auto (selon l'appareil, les réglages par défaut), Économie, Équilibré, Qualité, Ultra et Personnalisé. Un profil règle d'un coup les détails de l'île (Mobile, Tablette, PC, Ultra), la distance d'affichage (anneaux de terrain, décors et monuments repris d'un autre profil : Courte à Maximale), la distance des modèles simplifiés (Tôt, Normale, Loin), la qualité du rendu, l'anticrénelage, la netteté maximale, la résolution adaptative, les images par seconde, la météo, les impacts de pluie, les pixels rétro, l'effet, les traits et le flou de vitesse, le flou de chaleur (`RENDER_PRESETS` dans `shared/services/settings.service.ts`). « Personnaliser » déplie ces réglages ; en changer un passe le profil en Personnalisé, revenir à un profil les réécrit. Les anciennes sauvegardes passent en Auto si rien n'avait été touché, en Personnalisé sinon (valeurs gardées). Le menu pause de l'île montre tous ces réglages à plat ; les distances rechargent l'île au retour en jeu.

Volutes de vent sur l'île : quand la météo est venteuse, de petites volutes blanches traversent le ciel de temps en temps devant la caméra, s'enroulent en boucle puis s'effacent (façon Wind Waker) ; quelques-unes à la fois selon le profil de performance, aucune quand la météo est coupée dans les réglages.

Impacts de pluie sur l'île : sous la pluie (averse, orage, bruine, pluies acide et toxique…), de petits anneaux blanc bleuté, un peu inclinés vers la caméra, éclaboussent le sol devant et autour du kart, s'élargissent et s'effacent en 0,3 s ; sur l'eau, des anneaux plus larges ; aucun sous une voûte de tunnel, un toit ou une roche. Leur nombre suit la force de la pluie, dans une réserve fixe recyclée selon le profil (64 sur téléphone à 256 en Ultra). Réglage « Impacts de pluie » (Affichage) : Profil (coupés sur téléphone), Oui ou Non ; aucun quand la météo est coupée.

Brume sur l'île : calculée dans les shaders de l'île (sol, eau, herbe, décors, animaux, île lointaine), sans modèle 3D. Des nappes de bruit qui dérivent avec le vent, plus légères près de la caméra et en hauteur, jamais opaques ; leur force suit la météo (brume, brouillard) avec une transition douce, leur couleur l'heure (pâle le jour, bleu sombre la nuit). La brume du matin de la Gorge rouage reste au fond du canyon. Le brouillard de distance de la scène ne garde que le voile lointain. Profil bas : une seule couche de bruit ; rien n'est calculé sans brume.

Écran des scores (maquette Pencil « 10 · Scores ») : à l'arrivée d'une course de l'île, le kart du joueur continue seul sur la ligne des IA (70 % de sa vitesse) et fête sa place, filmé en vue cinéma (victoire : saut avec figure, poing levé, confettis ; travelling latéral, plan bas devant le kart, puis orbite lente de 12 s en boucle ; autre place : petit signe, poursuite 3/4 arrière puis orbite). L'écran apparaît en 4 temps (caméra seule, titre, classement ligne par ligne, récompenses avec le compteur de pièces et le tampon « NOUVEAU RECORD ») ; A, Entrée ou un toucher passent directement à la fin, « Continuer » n'est pris que 0,4 s après. Panneau à droite (en bas sur un téléphone en portrait) : classement des 8 pilotes (les temps des autres arrivent à mesure qu'ils franchissent la ligne), meilleur tour et record du circuit (gardés sur l'appareil), pièces gagnées selon la place (1er 80, top 3 40, top 5 20, sinon 10) et prochain palier ; Continuer (retour à l'île), Rejouer, Quitter (écran titre). Les courses à part (hors combats et défis) utilisent le même écran, sans pièces ni caméra animée. Les combats gardent l'ancien écran.

Pour déboguer l'île :

- `http://localhost:4200/#/hub?hubView=village` ouvre l'île sur un point de vue figé (heure, météo et caméra fixées) ;
- dans la console : `hubDebug.list()`, `hubDebug.go("mine-night")` puis `hubDebug.release()` ; `hubDebug.perf` donne les mesures de l'image ; `hubDebug.race("tina")` lance la course de l'île, `hubDebug.boss("sand-serpent")` lance le combat du Serpent des sables (débloqué ou non), `hubDebug.finish(5)` termine aussitôt la course avec le joueur 5e (l'écran des scores), `hubDebug.give("rock")` donne un objet au joueur (nouveaux : `rainbow`, `ufo`, `missile`, `tripleMissile`, `elekBall`, `comet`) (`hubDebug.give(null)` : un impact lourd) ; sur place, sans téléportation : `hubDebug.hour(7)` met l'horloge à 7 h et le temps continue (`hubDebug.hour(7, true)` : l'heure reste bloquée) et `hubDebug.weather("fog")` la météo (sans argument : retour à la normale ; un nom inconnu liste les météos).

Combats de boss : l'arène d'un boss apparaît sur l'île quand sa zone du carnet est découverte à 80 % (notification, repère sur la mini-carte, pastille de guidage) ; on y roule pour se battre seul contre lui (premier boss : le Serpent des sables, dans le désert), avec un carton de présentation, la jauge du boss en bas, ses cœurs (3 à 7) et des alertes au sol rouge / violet. Victoire : 250 pièces, l'accessoire « Crête des dunes » et le succès « Charmeur de serpent ». Détails dans [JEU.md](JEU.md).

Montagnes du nord : leur relief est adouci à la génération (`tools/hub/north_relief.py` : les plis anguleux du bruit lissés, le style low poly gardé) ; un saut (petit bond) ne fait plus grimper les pentes : la pente freine et fait glisser le kart pendant le bond comme au sol (`racer.service.ts`), donc sauter sur une pente ne fait pas monter plus haut que rouler, et les murs à plus de 70° restent infranchissables. Chaque lieu de la montagne reste atteignable en roulant depuis une route (sentiers en pente d'au plus 0,62, vérifié par `check_island.py`).

Repaire des Forbans (côte nord-est, vers x 22 184, y 2 370 px) : un canal taillé dans le flanc de la montagne relie la mer à une petite crique de roche ; un navire pirate (coque sombre, deux mâts, voiles noires déchirées, pavillon à tête de mort, sabords et canons) y est amarré le long d'un ponton, caché entre les falaises. Au fond, une vraie grotte s'ouvre dans la falaise : on y entre en kart sur 180 px (lanternes allumées, stalactites, un coffre au trésor qui brille au bout). Une rampe et un sentier y descendent depuis le chemin de la Mine du Filon gris. Lieu du carnet (Le littoral). Génération : `tools/hub/pirate_cove.py`.

Lava Works dans le volcan (à venir) : les modèles du décor de l'usine du cratère sont prêts, pas encore posés sur l'île : grande cheminée de brique (balise rouge la nuit), cheminées jumelles sur leur chaufferie éclairée, haut-fourneau (gueule et rigole de fonte qui rougeoient), grue à portique jaune dont le chariot va et vient, grand engrenage contre la paroi qui tourne avec ses deux pignons, poche de fonte sur son portique (axe de bascule prévu pour la faire verser), tuyaux et passerelles à garde-corps (droits, en coude), atelier éclairé, robot soudeur avec ses étincelles, contremaître robot (sa réplique est prête), ouvrier, cascade de lave animée ; fumée sombre des cheminées. Types `lavaworks`, `lavaprop`, `lavafall` (`hub-props.ts`), un maillage par pièce et un modèle de loin.
Cratère du volcan (Mont Ombaki, nord-est de l'île ; étape 1 du nouveau Lava Works, le terrain seul, sans piste) : le volcan est 1,3 fois plus large et s'ouvre sur un grand cratère à fond plat de 2 640 px de large, 470 unités sous son rebord (fond à 170, rebord vers 640), aux parois raides avec deux corniches. Au fond : un lac de lave autour d'une cheminée, une ravine au nord-ouest, une cuvette à l'ouest et un bassin au sud-est (la lave repêche le kart comme ailleurs) ; le reste se roule, avec une bande libre au pied des parois et le sud libre pour de futures tribunes (le site « Lava Works » y est, vers x 23 497, y 6 377 px, sur la ligne droite depuis l’étape 2). On y entre par le tunnel des forges (portails industriels, 828 px dans la roche depuis la route de la vallée des forges) ou par la route du rebord : des lacets sur le flanc ouest jusqu'à un belvédère au nord (garde-corps, banc), puis une descente raide vers le fond. L'Observatoire du Volcan est monté sur le rebord nord-est ; une lueur orange monte du cratère la nuit. L'ancienne piste de Lava Works (la chaussée sur la lave) n'est plus sur l'île (la course reste dans le jeu) ; la vallée des forges reste. Génération : `tools/hub/volcano_crater.py`.
Lava Works, étape 2 (le tracé et la piste au sol) : le tracé de la course est figé dans le cratère, 8 972 px le tour, dans le sens inverse des aiguilles d'une montre : la ligne droite des tribunes au sud (départ vers l'est, x 23 477, y 6 377 px), les lacets sur tréteaux qui montent le long de l'est, le tunnel sous l'arche (à plat), le pont haut de la fonderie au nord et son tremplin, le saut au-dessus d'une ravine de lave, la spirale à trois étages qui redescend, les rubans tordus le long de la paroi ouest, le mur de la tour-fourneau, puis la descente sur grilles jusqu'à la ligne. Sont posés dès maintenant les morceaux au sol : la ligne droite (pavés de basalte, damier de départ, huit cases de grille), les rubans tordus (une route qui se sépare en deux voies séparées par un muret : celle de gauche à 4 px au-dessus de la lave, qui l'entoure ; celle de droite, plus haute, attend l'anti-gravité) et le bas de la descente (caillebotis d'acier à bandes jaunes). Les tabliers, le tunnel, la spirale, le saut, le mur et le dôme viendront ensuite. Le site « Lava Works » est maintenant sur la ligne droite. Génération : `tools/hub/lava_track.py`.

Tabliers pour Lava Works (moteur et format seulement, rien de posé sur l'île) : un nouveau style de tablier `helix`, une rampe en spirale d'acier à plusieurs étages (décrite par son centre, son rayon, son angle de départ, son nombre de tours et son sens ; dévers vers l'intérieur), dont aucune pile ne passe sous la chaussée : des colonnes droites juste à l'extérieur et juste à l'intérieur de ses garde-corps, plus un mât central à balise rouge ; murets à bandes jaunes et noires surmontés d'un néon orange. Chaque kart reste sur l'étage par lequel il est arrivé ; les colonnes et le mât l'arrêtent. Et un bout de tablier `lip` laissé en l'air : le kart s'envole avec la vitesse que lui donne la pente (pas de palier au bout), sa réception (`catch`) peut être un autre tablier ; le vol est simulé à chaque vitesse : à pleine vitesse il doit atteindre la réception, lentement il doit tomber dans la lave ou sur le sol. Bandes jaunes et noires en travers du bout et de la réception. `python3 tools/hub/decks.py --selftest` vérifie une hélice de test (acceptée), une hélice trop serrée (refusée), un saut et sa réception ; ~1 300 triangles par étage.

L'île est générée hors ligne par les outils Python de `tools/hub/` (`python3 tools/hub/island1_map.py --export`) ; leur mode d'emploi est dans [tools/hub/README.md](tools/hub/README.md).

## Publier une version

Le skill Claude `/release` (`.claude/skills/release/`) écrit les notes de version, monte la version (`package.json`, `ngsw-config.json`) et fait le commit « Release vX.Y.Z ». Pousser ensuite le tag publie le jeu sur GitHub Pages :

```bash
git tag vX.Y.Z && git push origin vX.Y.Z
```

Le workflow `.github/workflows/gh-pages.yml` vérifie que le tag correspond aux versions, puis lance lint, tests et build.

## Documentation

- [JEU.md](JEU.md) : le jeu en détail (modes, île, carte, carnet, réglages, touches et manettes).
- [TECHNIQUE.md](TECHNIQUE.md) : l'organisation du code, les mesures de l'île, le format des circuits.
- [tools/hub/README.md](tools/hub/README.md) : la génération de l'île, étape par étape.

## Crédits

- Le moteur de course vient de ng-awesome-kart.
- Musique de Retro City : « Pixel Speedster », générée avec [Suno](https://suno.com) (offre Basic : usage non commercial, crédit obligatoire).
- Musique des menus : « Lap of Leisure », générée avec [Suno](https://suno.com) (offre Basic : usage non commercial, crédit obligatoire).
