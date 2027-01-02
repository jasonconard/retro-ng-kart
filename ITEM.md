# Les objets — fiche détaillée

Ce document décrit chaque objet des boîtes tel que le code le fait aujourd'hui. Les valeurs sont celles du code ; « px » = pixels de la carte du jeu (un kart fait environ 6 px de long), « ms » = millisecondes, « tick » = un pas de physique (60 par seconde, environ 16,7 ms).

**Où sont les réglages dans le code :**

- `src/app/engine/models/power.ts` : la fiche de chaque objet (`POWERS` : nom, pilote, icône, genre, utilisations, visée, tenu derrière, destructible) et ses **chances par place** (champ `chance`), le tirage (`powerWeights`, `drawPower`, chance du pilote `LUCK_SHIFT`), le tirage des objets fous (`drawCrazy`, `CRAZY_UFO`).
- `src/app/engine/world/powers.ts` : le moteur (constantes en tête : vitesses, portées, rayons, durées ; `UFO_MAX` ; boîtes `BOX_*` ; coups `SPIN_*`, `SAFE_AFTER_HIT` ; IA `AI_*`).
- `src/app/engine/world/power-aim.ts` : la visée (`AIM_CHARGE`, `LOB_MIN_SHARE`, tactile, stick).
- `src/app/engine/models/flip.ts` : l'impact lourd (`HEAVY_SPIN`).
- Batailles : place pour le tirage `battlePlace` / `BATTLE_PLACE` (`power.ts`) ; `src/app/engine/services/game.service.ts` et `src/app/engine/hub/race/hub-battle.ts` (`CRAZY_BOX_RESPAWN`).

## Les objets

Genres (pour l'IA et les objets fous) : **boost** (aller plus vite), **attaque** (toucher un kart), **piège** (laisser derrière), **défense**, **zone** (autour du kart ou qui file droit).
Visées : **aucune** (part dès l'appui), **ligne** (tir droit), **cloche** (lancer en arc, la portée se règle), **verrouillage** (cible choisie sur un kart).

### Étoile filante — `shootingStar`
- Pilote : Luna Star (`luna-star`) · icône `assets/img/powers/shooting-star.png` · genre zone · 1 utilisation.
- Effet : une étoile file droit à 4 px/tick (plus la vitesse du kart), vit 150 ticks (2,5 s), rebondit jusqu'à 4 fois sur les murs, barrières (le dôme de l'île), obstacles et falaises (une pente de plus de 70°, comme pour un kart), **comme une balle de Pong** : sa course est renvoyée en miroir selon l'angle de ce qu'elle touche (normale estimée sur la grille de collision autour du point d'impact, `src/app/engine/world/bounce.ts`), tout droit en arrière seulement dans un coin pris de face ; le premier kart touché (rayon 5 px) fait un tête-à-queue court (750 ms). Après un rebond, elle peut toucher son lanceur.
- Visée : ligne, devant ou derrière (ligne de visée de 110 px).
- Destructible (un autre objet la casse) ; peut être tenue derrière.
- IA : la lance devant si un kart est à moins de 110 px dans l'axe, derrière si un kart suit à moins de 80 px ; la tient derrière si un kart la suit à moins de 45 px.

### Étoile filante ×3 — `tripleStar`
- Pilote : Luna Star · icône `shooting-star.png` · genre zone · 3 utilisations.
- Effet : 3 étoiles tournent autour du kart (rayon 9 px, un tour en 700 ms). Tant qu'elles tournent, elles protègent (un objet qui arrive en casse une à la place du kart) et un kart qui s'approche à moins de 11 px fait un tête-à-queue court (750 ms), une étoile en moins. Chaque appui en lance une droit devant (comme l'étoile filante, avec ses 4 rebonds).
- Visée : ligne, devant ou derrière. Destructible ; pas tenue derrière (elle tourne autour).
- IA : comme l'étoile filante.

### Onde de choc — `shockwave`
- Pilote : Dark Bald (`dark-bald`) · icône `shockwave.png` · genre zone · 1 utilisation.
- Effet : un anneau autour du kart, rayon 76 px : chaque kart dedans est repoussé (poussée 1 + 3,2 × (1 − distance/76)) et perd la moitié de son élan. Pas de tête-à-queue.
- Visée : aucune. Indestructible. Pas tenue.
- Interactions : un bouclier électrique encaisse l'onde et disparaît ; la boule elek n'est pas repoussée.
- IA : l'utilise si un kart est à moins de 46 px (60 % du rayon).

### Vol à l'arraché — `snatch`
- Pilote : Punk Fox (`punk-fox`) · icône `snatch.png` · genre attaque · 1 utilisation.
- Effet : un grappin tourne en lasso autour du kart, de plus en plus large (0,6 s), attrape et rapporte l'icône de l'objet volé (0,4 s ; un dessin seulement, l'objet change de main tout de suite ; `world/item-lasso.ts`). Un anneau montre la portée, rayon 68 px : le kart le plus proche qui a un objet (tiré, pas en train de tourner dans la fente) le perd, et le voleur le récupère avec ses utilisations restantes.
- Visée : aucune (autour du kart, devant comme derrière). Indestructible. Pas tenu.
- IA : l'utilise dès qu'un kart à portée a un objet.

### Chapeau magique — `magicHat`
- Pilote : Hat-Trick (`hat-trick`) · icône `magic-hat.png` · genre attaque · 1 utilisation.
- Effet : lancé devant à 4 px/tick (plus la vitesse du kart), il part 28 ticks puis revient vers son lanceur (boomerang, vie 90 ticks au plus ; une barrière le fait revenir aussitôt). Le premier kart touché (rayon 5 px) **échange sa place** avec le lanceur.
- Visée : ligne (90 px), devant ou sur les côtés, jamais derrière. Destructible ; peut être tenu derrière.
- Interactions : un objet tenu derrière ou des étoiles en orbite chez la cible cassent le chapeau sans échange.
- IA : le lance si un kart est à moins de 100 px dans l'axe.

### Shuriken — `shuriken`
- Pilote : Ninja Drift (`ninja-drift`) · icône `shuriken.png` · genre attaque · 3 utilisations.
- Effet : tir droit à 4,5 px/tick (plus la vitesse du kart), vie 80 ticks (1,3 s), s'arrête sur un mur ; le kart touché (rayon 5 px) fait un tête-à-queue (1 100 ms).
- Visée : ligne (80 px), devant ou derrière. **Indestructible** (il casse les objets destructibles qu'il croise et continue). Pas tenu.
- IA : tire si un kart est à moins de 110 px, presque dans l'axe.

### Foudre de guerre — `lightning`
- Pilote : Loki (`loki`) · icône `lightning.png` · genre attaque · 1 utilisation.
- Effet : un rond suit le kart verrouillé (jusqu'à 320 px, dans un cône d'environ 37° autour de la visée), puis se fige là où le kart sera ; l'éclair y tombe 1,5 s après le tir (figé les 450 dernières ms, rayon 13 px) et touche tout kart dans le rond, sauf le tireur : tête-à-queue (1 100 ms). On y échappe en freinant, avec un turbo ou un bouclier. Personne en vue : l'éclair tombe sur la route 160 px devant. Dessin (`world/item-storm.ts`) : un petit nuage d'orage au-dessus du rond, une foudre épaisse et ramifiée qui clignote, un rond de fumée et une onde d'étincelles au sol.
- Visée : verrouillage, devant ou de côté. Indestructible (rien ne l'arrête sauf bouclier, boule elek, comète, invulnérabilité). Pas tenu.
- IA : l'utilise si un kart est dans sa portée et son cône.

### Trace d'huile — `oil`
- Pilote : Turbo Tina (`turbo-tina`) · icône `oil.png` · genre piège · 1 utilisation.
- Effet : une flaque (18 px) posée 14 px derrière le kart, 20 s ; un kart qui passe dessus (rayon 8 px) glisse (tête-à-queue court, 750 ms). Son poseur en est à l'abri 1,2 s.
- Visée : aucune (toujours derrière). Indestructible. Pas tenue.
- IA : la pose si un kart suit à moins de 70 px (ou après 6 s d'attente).

### Bouclier électrique — `shield`
- Pilote : Captain Bolt (`captain-bolt`) · icône `shield.png` · genre défense · 1 utilisation.
- Effet : 10 s de protection (13 s pour Nonna Nitro, son talent) : il encaisse **un** coup (objet, impact lourd, onde de choc, poussée de la boule elek, potion) puis disparaît ; un kart qui touche le porteur fait un tête-à-queue (1 100 ms) et le bouclier disparaît.
- Visée : aucune. Destructible (un coup le casse). Pas tenu.
- IA : l'active dès qu'elle peut.

### Potion douteuse — `potion`
- Pilote : Nonna Nitro (`nonna-nitro`) · icône `potion.png` · genre piège · 1 utilisation.
- Effet : lancée en cloche (4 px/tick, vol 22 ticks ; portée réglable de 40 % à 100 %, environ 94 px au plus plus l'élan du kart), elle se casse en flaque verte (rayon 8 px, 9 s). Un kart dedans : vue troublée 3 s et vitesse ×0,7 pendant 2 s. Visée derrière : la flaque est posée 9 px derrière.
- Visée : cloche, devant ou derrière. Destructible ; peut être tenue derrière (un kart qui la heurte est empoisonné ; un objet venu de derrière la casse sur le porteur, qui est empoisonné).
- Interactions : bouclier, boule elek et comète protègent du poison.
- IA : la lance sur un kart devant à portée (au moins 40 % de la portée), sinon derrière si un kart suit à moins de 70 px.

### Rocher explosif — `rock`
- Pilote : Rex Rumble (`rex-rumble`) · icône `rock.png` · genre attaque · 1 utilisation.
- Effet : lancé en cloche (4,8 px/tick, vol 30 ticks ; portée de 40 % à 100 %, environ 150 px au plus plus l'élan), il explose à l'atterrissage : rayon 34 px, **impact lourd** (salto) pour tous les karts dedans, lanceur compris, repoussés ; il casse aussi les objets destructibles dans le souffle.
- Visée : cloche, devant ou de côté (jamais derrière). Destructible ; peut être tenu derrière (un kart qui le heurte fait un salto ; un objet venu de derrière le fait exploser sur son porteur).
- IA : le lance pour qu'il tombe sur un kart devant à portée.

### Carotte turbo — `carrot` et Hamburger — `burger`
- Pilotes : Tooney (`tooney`), Chef Pepper (`chef-pepper`) · icônes `carrot.png`, `burger.png` · genre boost · 1 utilisation.
- Effet (identique) : vitesse de pointe ×1,45 pendant 1 300 ms.
- Visée : aucune. Indestructibles. Pas tenus.
- IA : les utilise dès qu'elle peut.

### Fleur arc-en-ciel — `rainbow`
- Pilote : Luna Star · icône `rainbow.png` · genre boost · 1 utilisation.
- Effet : le boost de la carotte, deux fois plus long (×1,45 pendant 2 600 ms) ; le kart brille et laisse une traînée arc-en-ciel.
- Visée : aucune. Indestructible. Pas tenue.
- IA : l'utilise si elle est au-delà du premier quart du classement, ou sur une ligne droite.

### O.V.N.I — `ufo`
- Pilote : Loki · icône `ufo.png` · genre attaque · 1 utilisation.
- Effet : une soucoupe part devant le kart, monte à 18 px au-dessus du sol (passe au-dessus des montagnes) et vole vers **le premier** (au moins 4,5 px/tick, toujours plus vite que lui) ; arrivée sur lui, un rayon de 40 ticks le foudroie à mi-rayon : **impact lourd** (salto). Puis elle s'envole (70 ticks). Vie maximale 1 500 ticks.
- Cas particuliers : lancé par le premier lui-même, il s'envole sans effet. **2 au plus par course** (tous les karts ensemble : `UFO_MAX`) ; au-delà, la boîte retire un autre objet. En bataille, il vise le meneur aux cœurs (à égalité : celui qui a donné le plus de coups).
- Visée : aucune. Indestructible. Pas tenu. Le bouclier l'encaisse ; la boule elek et la comète en protègent.
- IA : le lance dès qu'elle peut.

### Missile — `missile`
- Pilote : Captain Bolt · icône `missile.png` · genre attaque · 1 utilisation.
- Effet : verrouillé sur le kart **le plus proche devant** soi, jamais derrière (à moins de 60 px : face au kart ; plus loin : devant sur la route, d'un demi-tour au plus ; personne : il file tout droit) ; suit la ligne de course (au moins 5 px/tick, toujours 2,5 px/tick plus vite que sa cible) jusqu'à 34 px de la cible, puis fonce droit sur elle ; explose à 6 px : **zone d'impact** de 24 px autour de la cible, chaque kart dedans (le lanceur compris) fait un tête-à-queue (1 100 ms), aux règles habituelles (invulnérable, bouclier, boule elek, comète). Si la cible se rétablit encore d'un coup (tête-à-queue, salto, invulnérabilité qui suit), le missile explose sans effet sur elle : pas de missiles en série. Vie 720 ticks (12 s), 90 ticks sans cible.
- En bataille (pas de classement) : le kart le plus proche à moins de 220 px.
- Visée : verrouillage automatique (la cible s'affiche). Indestructible. Pas tenu.
- Interactions : arrivant par derrière, il est arrêté par l'objet tenu derrière (ou les étoiles en orbite) ; bouclier, boule elek, comète protègent.
- IA : le lance dès qu'elle a une cible.

### Missiles ×3 — `tripleMissile`
- Pilote : Captain Bolt · icône `missile-3.png` (`-2`, puis `missile.png` : autant d'objets qu'il en reste ; de même pour les étoiles ×3 et les shurikens) · genre attaque · 3 utilisations.
- Effet : comme le missile, un par appui.

### Boule elek — `elekBall`
- Pilote : Captain Bolt · icône `elek-ball.png` · genre boost · 1 utilisation.
- Effet : 5 s de bouclier doré **incassable** (aucun coup ne passe) ; en course (courses à part et courses de l'île), le kart du lanceur (joueur ou IA) suit le **milieu de la route comme sur un rail** (`src/app/engine/race/rail.ts`) : ni la maniabilité, ni l'adhérence, ni le poids, ni l'accélération ne comptent, seule sa vitesse de pointe, ×1,5 (il la rejoint vite, `RAIL_PICKUP`, et revient au milieu en une demi-seconde, `RAIL_CENTER`) ; un kart touché (rayon 10 px) est écarté sur le côté (poussée 3,2, élan ÷2, une fois toutes les 450 ms) ; un bouclier électrique encaisse la poussée et disparaît.
- En bataille : pas de ligne à suivre, le joueur garde le volant (vitesse ×1,5 et bouclier quand même).
- Visée : aucune. Indestructible. Pas tenue.
- IA : comme la fleur.

### Comète — `comet`
- Pilote : Rex Rumble · icône `comet.png` · genre boost · 1 utilisation.
- Effet : boule de feu 2 s : vitesse de pointe ×2 ; en course, le kart suit le milieu de la route sur un rail comme avec la boule elek (seule sa vitesse de pointe compte) ; en bataille, le joueur garde le volant ; tout kart touché (rayon 10 px) fait un **impact lourd** (salto). Pendant ce temps le kart ne peut pas être touché.
- Visée : aucune. Indestructible. Pas tenue.
- IA : comme la fleur.

## Règles communes

- **IA en 200cc** (`src/app/engine/ai/top-class.ts`, seulement la classe la plus haute, pas en bataille) : effet élastique, une IA derrière le joueur roule au-delà de sa vitesse de pointe, +5 % juste derrière jusqu'à +10 % à 3 portes ou plus (rien quand elle est devant) ; objets mieux utilisés : attente de 0,3 à 0,9 s après le tirage (au lieu de 0,6 à 3,1 s), 0,4 s entre deux utilisations (au lieu de 0,7 s), shuriken, chapeau, étoiles, rocher et potion visés droit sur la cible et pris dans un cône plus large. Les mêmes objets que dans les autres classes.

- **Coup normal** : tête-à-queue de 1 100 ms (objets d'attaque) ou 750 ms (huile, étoiles : une glissade), l'élan réduit à 25 %.
- **Impact lourd** (rocher, rayon de l'O.V.N.I, comète) : salto (saut et tour complet vers l'avant), au moins 1 800 ms sans contrôle ; le bouclier l'encaisse comme un autre coup.
- **Sons des coups** (`item-sounds.ts`) : tête-à-queue `spin` (choc et tournoiement), salto `flip` ; ceux du joueur à plein volume, ceux des IA selon la distance (rien au-delà de 260 px).
- **Invulnérabilité après un coup** : 1 500 ms après la fin du tête-à-queue ou du salto.
- **Bouclier, boule elek, comète** : le bouclier encaisse un coup et disparaît ; la boule elek et la comète rendent intouchable tant qu'elles durent.
- **Objets lancés** : de vrais modèles cernés d'encre (`world/item-models.ts`), leur traînée derrière eux (`world/item-trails.ts`) : étoile ronde et shuriken couchés à plat, penchés vers leur lanceur ; haut-de-forme en toupie ; bloc de lave et flacon à tête de mort qui culbutent. Un objet cassé, un rebond d'étoile : un petit « pouf » de fumée.
- **Explosions** (missile « BOOM » ; rocher et O.V.N.I « KA-BOOM ») : des nuages de feu et de fumée à l'encre, le mot dedans, et un anneau de fumée qui court au sol jusqu'au bord de la zone touchée (rocher et missile). Sur le kart du joueur, plus petites et au-dessus de lui.
- **Autour des karts** : le bouclier est une bulle bleue, un motif d'alvéoles près du bord ; la boule elek, une bulle dorée qui roule, avec des traits de vitesse et des étincelles ; la comète, des boules de feu qui filent vers l'arrière (de l'écume sous l'eau) ; la fleur arc-en-ciel, un ruban de six couleurs posé sur le chemin du kart. Onde de choc : un rond de fumée qui court au sol. Huile et potion cassée : des flaques plates à l'encre, des bulles qui montent.
- **Objet tenu derrière** (étoile filante, chapeau, rocher, potion) : tant que le bouton est maintenu, l'objet reste 6 px derrière le kart et le protège des objets venus de derrière (étoile/chapeau cassés à la place du kart ; rocher qui explose sur le porteur ; potion qui se casse sur lui). Un kart qui touche un rocher ou une potion tenus (7 px) en subit l'effet.
- **En l'air** : un objet lancé qui passe un bord (saut, côté d'un tablier) ou part d'un kart en vol continue dans les airs et retombe avec la gravité des karts ; il ne touche alors que les karts à sa hauteur (12 px). Rocher et potion éclatent où ils retombent.
- **Comète et boule elek en saut** : le kart garde son élan jusqu'à la réception, et ne touche pas un kart qui roule plus de 12 px sous lui. Une porte survolée compte.
- **Objets qui se croisent** (à 6 px) : un objet destructible (étoiles, chapeau) est cassé ; le shuriken, indestructible, casse l'autre et continue.
- **Boîtes** (course) : 4 rangées de 4 boîtes posées en travers de la ligne de course à 12 %, 38 %, 63 % et 86 % du tour (espacées de 9 px) ; ramassées à 6 px ; réapparition 2,5 s (sur l'île : réglage du circuit). Tirage : décidé au ramassage (chances par place inchangées), puis montré par la **roulette** de la case d'objet (`ROLL_TIME` = 1,1 s, `power.ts`) : les icônes des objets défilent vite puis ralentissent et s'arrêtent sur l'objet tiré, qui apparaît avec un petit rebond et un éclair blanc (`src/app/shared/power-slot`) ; l'objet n'est utilisable qu'à la fin de la roulette, pour le joueur comme pour les IA (même attente). Partout où il y a des objets : courses classiques, courses de l'île, Bataille, et en ligne (le tirage vient de l'hôte, la roulette tourne côté invité dès qu'il passe dans la boîte et s'arrête sur l'objet que l'hôte a tiré). Avec « réduire les animations » du système : pas de défilement, un « ? » qui clignote doucement. Sons (`item-sounds.ts`, canal Effets) : boîte ramassée (`pickup`) puis roulette (`roulette`, ses tics ralentissent sur 1,1 s) pour le joueur ; la boîte d'une IA s'entend selon la distance. Un kart qui a déjà un objet ne ramasse pas. Après la roulette, les IA attendent 0,6 à 3,1 s de plus avant d'utiliser le leur (au plus 6 s : passé ce délai, elles l'utilisent devant, ou derrière pour un piège).
- **Visée** (objets à visée) : maintenir le bouton objet vise, relâcher lance ; un appui court lance droit devant à pleine portée.
  - tactile : glisser le doigt sur le bouton objet (haut : devant, bas : derrière, côtés : de côté ; la longueur du glissement règle la portée des lancers en cloche) ;
  - manette : maintenir LB (ou X) et viser au stick droit (direction, et portée selon l'inclinaison) ;
  - clavier : maintenir F (flèche Bas en plus : derrière) ; la portée d'un lancer en cloche croît avec le temps de maintien (pleine en 900 ms).
  - Un lancer en cloche porte entre 40 % et 100 % de sa portée maximale. Un objet qui ne va pas derrière, visé derrière, part sur le côté (ou devant).
- **Objets fous** (option de bataille) : les boîtes ne donnent que des objets d'attaque et de zone (onde de choc, foudre, chapeau, rocher, shuriken, étoile filante, étoile filante ×3, vol à l'arraché, missile, missiles ×3, O.V.N.I), à chances égales quelle que soit la place, l'O.V.N.I quatre fois moins souvent (et 2 au plus par partie) ; les boîtes reviennent en 1,2 s.

## Chances par place

Chaque objet a dans sa fiche (`chance` dans `power.ts`) une **plage de places préférée** `[from, to]`, en part du classement (0 = premier, 1 = dernier, donc valable pour n'importe quel nombre de karts ; écrite en places sur 8 avec `place(n)`), un **poids** dans cette plage, et hors de la plage une **décroissance douce** (une cloche de largeur `fall`, 0,14 par défaut, soit environ une place sur 8) jusqu'à un **plancher** (`floor`, 8 % du poids par défaut : « surtout » n'est pas « seulement »). Les objets rares hors de leur plage ont un plancher nul (O.V.N.I, boule elek, comète : jamais en tête) ; le bouclier a une décroissance plus raide avant la 2e place (rare pour le premier). Les chances d'une place sont les poids de tous les objets, ramenés à 100 %.

Principe : les objets pour rattraper (fleur, boule elek, comète, missiles ×3, O.V.N.I) vont aux derniers ; les attaques à cible unique (missile, foudre, chapeau) surtout de la 2e à la 4e (le premier ne reçoit ni missile ni missiles ×3 : personne devant lui à viser ; `first: false` dans sa fiche), les autres attaques et zones au milieu ; les protections et pièges (huile, bouclier) en tête.

**Place utilisée** : en course, la place au classement (`rankOf` : 0 pour le premier, 1 pour le dernier). En bataille, il n'y a pas de classement en continu : la place dépend des cœurs perdus (`battlePlace` dans `power.ts`) : avec tous ses cœurs, un kart tire comme à la place 0,3 (environ 3e sur 8 : attaques et zones du milieu, `BATTLE_PLACE`), et chaque cœur perdu le recule jusqu'à 1 (le dernier cœur perdu : les objets pour rattraper) ; avec 3 cœurs : 0,3, 0,53, 0,77. Ainsi les karts touchés reçoivent de quoi revenir, et le meneur n'est pas noyé sous les pièges. La **chance du pilote** décale la place : chaque point au-dessus de 3 tire comme 0,06 place plus loin (plus d'objets pour rattraper), au-dessous comme plus devant.

Table pour 8 karts, chance moyenne (en %, chaque colonne fait 100 %) :

| Objet | 1er | 2e | 3e | 4e | 5e | 6e | 7e | 8e |
|---|---:|---:|---:|---:|---:|---:|---:|---:|
| Onde de choc | 2.2 | 4.1 | 7.6 | 6.3 | 7.1 | 6.9 | 3.8 | 1.1 |
| Foudre de guerre | 9.7 | 11.6 | 7.6 | 6.3 | 2.5 | 0.5 | 0.9 | 1.1 |
| Carotte turbo | 2.7 | 1.2 | 3.3 | 7.9 | 8.9 | 8.6 | 4.8 | 1.4 |
| Chapeau magique | 9.7 | 11.6 | 7.6 | 6.3 | 2.5 | 0.5 | 0.9 | 1.1 |
| Trace d'huile | 34.3 | 14.5 | 9.5 | 7.9 | 3.1 | 0.7 | 1.1 | 1.4 |
| Bouclier électrique | 4.5 | 14.5 | 9.5 | 7.9 | 1.2 | 0.7 | 1.1 | 1.4 |
| Potion douteuse | 2.2 | 4.1 | 7.6 | 6.3 | 7.1 | 6.9 | 3.8 | 1.1 |
| Rocher explosif | 2.2 | 4.1 | 7.6 | 6.3 | 7.1 | 6.9 | 3.8 | 1.1 |
| Shuriken | 2.5 | 4.6 | 8.5 | 7.1 | 8.0 | 7.7 | 4.3 | 1.3 |
| Hamburger | 2.7 | 1.2 | 3.3 | 7.9 | 8.9 | 8.6 | 4.8 | 1.4 |
| Étoile filante | 20.6 | 8.7 | 5.7 | 4.8 | 5.4 | 5.1 | 8.1 | 10.7 |
| Vol à l'arraché | 1.9 | 3.6 | 6.6 | 5.5 | 6.2 | 6.0 | 3.3 | 1.0 |
| Étoile filante ×3 | 1.6 | 3.1 | 5.7 | 4.8 | 5.4 | 5.1 | 2.9 | 0.9 |
| Fleur arc-en-ciel | 3.3 | 1.4 | 0.9 | 3.4 | 10.7 | 10.3 | 16.2 | 21.4 |
| O.V.N.I | 0.0 | 0.0 | 0.0 | 0.1 | 1.1 | 1.0 | 1.6 | 2.1 |
| Missile | 0.0 | 10.9 | 7.1 | 5.9 | 2.4 | 0.5 | 0.8 | 1.1 |
| Missiles ×3 | 0.0 | 0.7 | 2.0 | 4.8 | 5.4 | 5.1 | 8.1 | 10.7 |
| Boule elek | 0.0 | 0.0 | 0.0 | 0.1 | 3.5 | 9.4 | 14.9 | 19.7 |
| Comète | 0.0 | 0.0 | 0.0 | 0.1 | 3.5 | 9.4 | 14.9 | 19.7 |

Les 3 plus probables :
- 1er : Trace d'huile 34 %, Étoile filante 21 %, Foudre de guerre 10 %
- 2e : Trace d'huile 15 %, Bouclier électrique 15 %, Foudre de guerre 12 %
- 3e : Trace d'huile 9 %, Bouclier électrique 9 %, Shuriken 9 %
- 4e : Carotte turbo 8 %, Trace d'huile 8 %, Bouclier électrique 8 %
- 5e : Fleur arc-en-ciel 11 %, Carotte turbo 9 %, Hamburger 9 %
- 6e : Fleur arc-en-ciel 10 %, Boule elek 9 %, Comète 9 %
- 7e : Fleur arc-en-ciel 16 %, Boule elek 15 %, Comète 15 %
- 8e : Fleur arc-en-ciel 21 %, Boule elek 20 %, Comète 20 %

Pour la régénérer après un réglage : `node tools/item-chances.mjs` (ou `node tools/item-chances.mjs 4` pour 4 karts), puis recopier la sortie ici. Le test `draws each object mostly at its places (8 karts)` dans `src/app/engine/world/powers.spec.ts` vérifie les grandes lignes.
