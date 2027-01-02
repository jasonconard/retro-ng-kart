/** What changed in one version of the game, in simple words for the players. */
export interface ReleaseNote {
  /** Version number, as in package.json (without the "v"). */
  version: string;
  /** Release date (YYYY-MM-DD). */
  date: string;
  /** One simple sentence per change, in French, from the player's point of view. */
  notes: string[];
}

/**
 * Release notes shown in the game (Paramètres → Données, « À propos »). The latest
 * version comes first. Updated at each release by the `release` Claude skill
 * (.claude/skills/release/SKILL.md).
 */
export const RELEASE_NOTES: ReleaseNote[] = [
  {
    version: "0.1.85",
    date: "2027-01-02",
    notes: [
      "Les duels et les contre-la-montre deviennent de grands tours de plus d'une minute, avec des pièces et des tremplins. Tes médailles sont gardées, tes records repartent de zéro.",
      "Les objets ont de nouveaux dessins et de nouvelles animations : explosions, éclair, comète, boucliers, et un grappin pour le vol à l'arraché.",
      "Une bulle et des sons te préviennent quand un objet arrive sur toi. L'éclair s'annonce par un rond au sol : tu peux l'esquiver.",
      "Le missile vise le kart le plus proche devant toi. Le premier de la course n'en reçoit plus.",
      "L'icône des objets triples montre combien il t'en reste.",
      "Nouvelles musiques pour les duels, les défis, le podium et DJ Néon, avec des passages plus doux d'un morceau à l'autre.",
    ],
  },
  {
    version: "0.1.84",
    date: "2027-01-01",
    notes: [
      "Cinq nouvelles musiques de course : le Feu, les Jardins de l'ouest, le Vaisseau alien, le Grand Prix Riviera, et une pour la Cité rouage et la Mine de cristaux.",
      "Les arènes ont leur propre musique, Bumper Brawl.",
      "Les nouveaux morceaux s'ajoutent au lecteur de musique quand tu les as entendus.",
      "Au dernier tour, la musique accélère plus doucement.",
      "En 200cc, les adversaires derrière toi te rattrapent moins vite.",
    ],
  },
  {
    version: "0.1.83",
    date: "2026-12-31",
    notes: [
      "Les courses ont leurs propres musiques, selon la région : un orchestre au Cœur de l'île, un chœur viking dans le Grand Nord.",
      "La Station orbitale et la Soirée de Gala ont chacune la leur.",
      "Au dernier tour, la musique accélère.",
      "Les fins de course et les combats de boss ont de nouvelles musiques.",
      "Menu Musiques : réécoute les morceaux que tu as entendus et choisis tes favoris.",
      "Tu peux garder ta musique en roulant sur l'île, comme un autoradio.",
    ],
  },
  {
    version: "0.1.82",
    date: "2026-12-31",
    notes: [
      "Sur iPad et iPhone, l'image ne clignote plus en noir pendant la conduite.",
      "Sur tablette et téléphone, l'île demande moins de mémoire au chargement.",
      "Si le navigateur coupe l'affichage, l'île se recharge toute seule et te remet au même endroit.",
      "Après une coupure, l'île garde plus souvent ses belles couleurs.",
    ],
  },
  {
    version: "0.1.81",
    date: "2026-12-30",
    notes: [
      "Sur iPad : l'île est bien plus fluide sur les routes, surtout au départ de la Kermesse.",
      "Sur iPad : si l'image se coupe, l'île se recharge toute seule et ton kart revient au même endroit. Fini l'écran noir qui obligeait à relancer le jeu.",
      "Sur iPad : après une coupure, le jeu allège les sols peints de certains circuits pour que ça arrive moins souvent. Ils peuvent paraître un peu plus flous.",
    ],
  },
  {
    version: "0.1.80",
    date: "2026-12-30",
    notes: [
      "En ligne : compose une coupe et joue-la avec tes amis, jusqu'à huit karts. Ouvre-la au stand de Barnabé Programme ou depuis l'onglet En ligne.",
      "Coupe en ligne : tes amis te rejoignent d'où ils sont, voient la coupe se remplir et te proposent des circuits. C'est toi qui choisis.",
      "Coupe en ligne : le classement s'affiche entre deux courses, et la suite part quand tout le monde est prêt. À la fin, un podium vous attend, juste pour le plaisir.",
      "Coupe en ligne : si un ami s'en va, l'ordinateur conduit son kart. Il garde ses points et reprend sa place à la course suivante s'il revient.",
      "En ligne : quand une course demande une capacité que tu n'as pas encore, elle t'est prêtée et une carte te l'annonce au départ. Après la course, tu retrouves l'endroit d'où tu es parti.",
      "Course des vagues : les karts flottent sur la houle dès la grille de départ.",
    ],
  },
  {
    version: "0.1.79",
    date: "2026-12-30",
    notes: [
      "Destruction : chaque choc fait voler des étincelles, et les plus violents arrachent des morceaux de tôle.",
      "Destruction : plus tu arrives vite, plus le kart touché est poussé loin et dévié de sa route.",
      "Destruction : vise les flancs, ils sont plus fragiles et le moteur prend aussi. Foncer de l'avant t'abîme deux fois moins.",
      "Destruction : la fumée montre l'état des moteurs. Blanche, il est touché ; grise, il souffre ; noire, il va lâcher.",
      "Arènes de l'île : tes adversaires ne restent plus coincés au pied des falaises.",
    ],
  },
  {
    version: "0.1.78",
    date: "2026-12-30",
    notes: [
      "L'île : le Cratère de la météorite t'attend, avec sa gravité faible. Saute deux fois en l'air de rocher en rocher, prends le geyser d'étoiles et gagne une peinture qui brille la nuit.",
      "L'île : Retro City a son aéroport. Embarque pour le Grand Tour en avion et saute quand tu veux, ta voile s'ouvre toute seule.",
      "L'île : rebondis sur les ballons du Camp des Montgolfières, puis va au Bayou aux lanternes. Une promenade guidée part de chacun, en montgolfière et en bateau.",
      "Destruction se joue maintenant en ligne, jusqu'à huit karts, et a son propre stade : le Stade de la Casse, avec ses bosses, sa boue et son public. Une fois hors course, tu choisis le kart à suivre.",
      "Défis : beaucoup de parcours sont refaits, avec de longues courbes, des tremplins et des raccourcis. Un habitant t'accueille à chaque défi, et les portes et l'arrivée ne se voient que pendant le défi.",
      "La manette marche sur la grande carte et dans les fenêtres de fin, et vibre en jeu. Les boss t'attendent dans leur arène, et une carte te présente chaque pouvoir gagné.",
    ],
  },
  {
    version: "0.1.77",
    date: "2026-12-29",
    notes: [
      "L'île du prélude devient la Kermesse de Tante Rustine : une fête foraine où tu apprends à jouer en t'amusant. Rien n'est obligatoire, le tunnel vers la grande île est ouvert dès le départ.",
      "Dix attractions t'attendent : drifts, sauts, départ turbo, casse-boîtes, chasse au trésor, course des voisins… Remplis ton carnet de fête pour gagner un accessoire et une peinture.",
      "Monte dans Le Grand Tour, les montagnes russes de la kermesse : ton kart suit la voie tout seul, penche-toi pour attraper les 42 anneaux.",
      "Le Gardien t'attend dans un petit colisée, avec un combat plus lisible.",
      "Combats de boss : appuie sur « Regarder derrière » pour cibler le boss. La caméra le garde à l'écran avec ton kart ; un autre appui arrête.",
      "L'île : la foire, les toriis, Hautebranche, la Côte noire et les grenouilles ont maintenant leurs sons.",
    ],
  },
  {
    version: "0.1.76",
    date: "2026-12-28",
    notes: [
      "Courses : ramasse les pièces sur les circuits. Chacune te donne de l'argent et un petit coup de vitesse.",
      "Presque tous les circuits ont maintenant de petits tremplins et des planches de vitesse. Les caisses à objet changent aussi de look selon le décor.",
      "Nouveau mode d'arène, Destruction : fonce dans les autres karts pendant trois manches courtes, à 200cc. Il se joue en solo, dans les quatre arènes.",
      "L'île : seize bosses t'attendent entre les lieux, avec des pièces à attraper en plein saut.",
      "Archipel : la nuit, les lampes que tu poses éclairent autour d'elles.",
      "Au premier lancement, un test rapide te conseille les réglages adaptés à ton appareil. Sur iPad, le premier chargement est bien plus court et l'image est plus stable.",
    ],
  },
  {
    version: "0.1.75",
    date: "2026-12-28",
    notes: [
      "Nouveau pouvoir, le super saut : bats Wukong, garde la touche de saut, vise, puis lâche pour bondir à la hauteur d'un toit.",
      "Nouveau pouvoir, le vol : quand tu auras tous les autres pouvoirs et battu tous les boss de la terre ferme, ton kart sortira ses hélices.",
      "Découvre les Jardins suspendus, sept îles dans le ciel avec leurs habitants, leurs coffres, un marchand, trois défis et un nuage qui boude.",
      "Fais un rond avec le stick pendant un saut : ton kart fait une figure et repart plus vite si tu la finis avant de toucher le sol. Au clavier, c'est la touche X.",
      "Deux nouveaux véhicules : le nuage, gagné contre Wukong, et la fusée, réservée à qui a l'or aux cinq coupes.",
      "Le garage est tout neuf : ton kart s'affiche en grand, tu peux tout essayer et voir tes pouvoirs. Les achats se font chez les marchands de l'île.",
    ],
  },
  {
    version: "0.1.74",
    date: "2026-12-28",
    notes: [
      "Vallée des forges : une cité de taupes forgeronnes s'est installée au pied du volcan, avec ses rues, ses ateliers et sa place.",
      "Traverse la grande fonderie en kart, entre les fours, les engrenages et les forgeronnes au travail.",
      "La lave coule, bouillonne et charrie des croûtes de roche. La nuit, toute la vallée rougeoie.",
      "Monte dans le petit train de minerai à la Gare des Forges : il fait le tour de la vallée et passe sur ses viaducs.",
      "Nouvelle petite quête : L'enclume trop lourde. Marteline t'attend Place du Marteau, et ton kart va le sentir passer.",
      "La cité, la lave et la voie ferrée apparaissent sur la grande carte de l'île.",
    ],
  },
  {
    version: "0.1.73",
    date: "2026-12-27",
    notes: [
      "Soirée de Gala : le palais est entièrement refait, dehors et dedans, avec sa salle de bal, son banquet et sa galerie des glaces.",
      "Le bal bat son plein : un orchestre joue, des couples valsent et les invités s'écartent devant ton kart.",
      "Les jardins du palais ont des parterres fleuris, des fontaines, des kiosques et un labyrinthe qui cache une surprise.",
      "Quatre petits tremplins bordent les lignes droites du jardin. Saute au bon moment pour repartir plus vite.",
      "La nuit, les lustres, les lanternes et la piste du jardin s'illuminent.",
      "Le nouveau palais apparaît sur la grande carte de l'île.",
    ],
  },
  {
    version: "0.1.72",
    date: "2026-12-27",
    notes: [
      "Nouveau circuit : le Grand Prix Riviera, au bord de la mer, avec son palace, sa galerie et son grand saut au-dessus du port.",
      "La Coupe Prestige est complète, avec son trophée et sa peinture de kart.",
      "La ville : le quartier du port est réaménagé, avec une promenade, des jardins et un parking devant le palace.",
      "Deux nouveaux ponts mènent plus vite au port.",
      "Toit Néon : les voies lumineuses qui grimpent sur la façade sont de nouveau visibles.",
    ],
  },
  {
    version: "0.1.71",
    date: "2026-12-27",
    notes: [
      "Du haut d'une montagne, l'île se voit jusqu'au loin : arbres, maisons et champignons, avec les fenêtres allumées la nuit.",
      "Le ciel a de nouveaux nuages de dessin animé. Ils grossissent et s'assombrissent avant la pluie : tu la vois venir.",
      "La ville est plus fluide, et ses immeubles sont détaillés avant ton arrivée.",
      "Retro City : des flèches lumineuses annoncent les virages, les rues hors du circuit sont fermées, et la piste est bien éclairée la nuit.",
      "Au départ d'une course, la jauge du turbo accélère tant que tu tiens l'accélérateur, et ton moteur rugit avec elle.",
      "Toit Néon : en balade, tu peux sauter du toit de la tour, de tous les côtés.",
      "Toit Néon : ton kart reste visible pendant toute la montée de la façade.",
    ],
  },
  {
    version: "0.1.70",
    date: "2026-12-26",
    notes: [
      "Quatre coupes t'attendent sur l'île : Néon, Sauvage, Galaxie et Mystère. Un commissaire t'accueille à côté de chaque circuit.",
      "Chaque coupe gagnée met un trophée dans la nouvelle aile du musée. L'or donne une peinture exclusive pour ton kart.",
      "Compose ta propre coupe chez Barnabé Programme, au village : deux à huit circuits, l'heure, la météo, les objets et les adversaires. Tu peux en garder cinq.",
      "Les quatorze pilotes et leurs tenues ont été entièrement refaits : nouveaux visages, nouvelles silhouettes, et les mains tiennent vraiment le volant.",
      "Les portraits du garage, de la boutique et de la mini-carte montrent les nouveaux pilotes.",
      "Les courses ont toutes leur musique rythmée. Le jazz reste pour la balade.",
      "La grande carte montre maintenant tous les grands lieux de l'île.",
      "Les pilotes et les karts lointains sont plus légers à afficher.",
    ],
  },
  {
    version: "0.1.69",
    date: "2026-12-26",
    notes: [
      "L'île a sa musique jazz : chaque zone a son air, qui change la nuit et accélère en course. L'ancienne musique reste au choix dans les paramètres, avec le style « Discrète ».",
      "Les habitants te confient vingt-neuf petites quêtes : un mouton à ramener, une meule de fromage à livrer, un balai qui se sauve…",
      "Treize champions t'attendent, un par zone. Gagne leur revanche pour repartir avec leur peinture.",
      "Chaque pilote a maintenant son propre talent, à découvrir dans le garage.",
      "La boutique vend des tenues pour tes pilotes, des peintures et des pièces pour ton kart. Chaque zone a aussi son marchand et ses spécialités.",
      "Le Capitaine fantôme laisse mieux voir ses attaques, et il faut vraiment esquiver pour battre DJ Néon.",
      "Le casque de Loki et l'armure de Captain Bolt sont de nouveau bien visibles.",
      "Tes îles, tes quêtes et tes récompenses sont maintenant dans ton fichier de sauvegarde.",
    ],
  },
  {
    version: "0.1.68",
    date: "2026-12-26",
    notes: [
      "Construis tes propres îles : relief, biomes, décors et circuit en pièces, avec loopings, tremplins, raccourcis et pièges. La première est offerte, au large de la plage du sud.",
      "En ligne, tes amis visitent tes îles et courent sur tes circuits.",
      "Sept nouveaux boss : le Roi champignon, le Colosse de givre, le Titan de lave, le Capitaine fantôme, DJ Néon, la Moissonneuse et la Carpe céleste. Les battre donne de nouveaux pouvoirs, véhicules et pilotes.",
      "Rapetisse ton kart pour te glisser dans les terriers, visiter un village miniature et courir entre les brins d'herbe.",
      "L'île a dix-huit nouveaux lieux : une fête foraine, un golf géant, un village perché, une cité perdue, un grand canyon à traverser en planeur…",
      "Une nouvelle course t'attend au fond de la mer, dans la Cité engloutie.",
      "Treize trésors légendaires sont cachés sur l'île. Suis leurs indices et remplis ton musée.",
      "Le menu Progression réunit tes défis et tes découvertes, zone par zone, et la mini-carte est peinte comme la grande carte.",
      "Sur l'île, le kart roule toujours en 200cc. Tu choisis la cylindrée au départ de chaque course.",
      "En ligne, un joueur lent à charger ne disparaît plus de la course.",
    ],
  },
  {
    version: "0.1.67",
    date: "2026-12-24",
    notes: [
      "Le kart suit la pente : il lève le nez en montée, le baisse en descente et se penche dans les dévers.",
      "À la manette et sur écran tactile, le kart tourne plus ou moins selon la force avec laquelle tu pousses le stick. Au clavier, rien ne change.",
      "Quand tu remontes du fond de la mer, la caméra reste bien placée derrière le kart.",
    ],
  },
  {
    version: "0.1.66",
    date: "2026-12-24",
    notes: [
      "La carte de l'île est toute neuve : peinte vue du ciel, avec ses zones et leurs frontières. Plus tu zoomes, plus elle montre de détails.",
      "Quatre nouveaux boss t'attendent : Le Grand Bourbeux dans le marais, le Kraken en mer, le Dragon azur aux piliers de grès et l'Aigle des cimes en montagne.",
      "Chaque nouveau boss battu t'apprend quelque chose : rouler sur l'eau, plonger, planer ou grimper aux parois.",
      "Sous la mer, un monde entier à explorer, avec un village caché. Les taches sombres sur la carte montrent où plonger.",
      "Au large et dans le ciel, des îles secrètes, une course sur les vagues et une descente en planeur.",
      "Dix-sept animaux rares se cachent sur l'île. Chacun donne un autocollant pour ton kart, et une livrée légendaire attend qui les trouve tous.",
      "Au garage, une boutique propose de nouveaux véhicules à acheter avec tes pièces. D'autres se gagnent contre les boss.",
      "L'île a de vrais bruitages, et six défis d'itinéraire avec des flèches au sol.",
    ],
  },
  {
    version: "0.1.65",
    date: "2026-12-23",
    notes: [
      "L'île a sa musique : quelques notes douces, puis du silence. Elle change selon le lieu, l'heure, la pluie et ta vitesse.",
      "Arrête-toi quelques secondes : chaque lieu joue son petit air. Le volume se règle avec « Musique ».",
      "Montagne : un long sentier relie la Bergerie des Estives, le Refuge du Grand Névé, l'Ermitage des Nuées et la Tour de guet des Cimes.",
      "Valhalla : des runes lumineuses et des braseros bordent la piste.",
      "La nuit, des lampes éclairent aussi les ponts.",
      "Sur la carte, les grandes routes et les petits chemins se distinguent mieux.",
    ],
  },
  {
    version: "0.1.64",
    date: "2026-12-23",
    notes: [
      "La ville prend vie : des trottoirs en relief, des rues nettes, seize sortes de commerces, et des voitures et des bus qui s'arrêtent aux feux.",
      "Le kart est plus grand, et les habitants, les animaux et les bâtiments sont à la même échelle que lui. La caméra a reculé pour bien voir la route.",
      "Les routes changent selon le lieu : chemins de terre creusés, routes empierrées, pavés dans les villages, asphalte près de la ville. Presque toutes les maisons ont leur chemin.",
      "La nuit, des lanternes, des torches et des balises éclairent les routes, et les phares du kart portent plus loin.",
      "Circuits : une Usine de robots redécorée, des virages mieux signalés à Lava Works, Neon Harbour et Frost Peak, de vraies balustrades à la Patinoire Glacier et trois planches de vitesse à la Station orbitale.",
      "Les prairies, la neige et les pentes des montagnes sont plus belles, et la caméra ne traverse plus les murs quand on s'arrête dos à eux.",
    ],
  },
  {
    version: "0.1.63",
    date: "2026-12-22",
    notes: [
      "La Mine de cristaux se cache sous une vraie montagne rocheuse, avec une voûte naturelle pleine de cristaux. Dès l'entrée, on voit le départ de la course.",
      "Vaisseau alien : une ligne de départ, des pièges électriques à esquiver, des planches de vitesse et un intérieur plus décoré.",
      "Station orbitale : le kart suit bien la route dans les spirales et les loopings.",
      "Des passants se promènent dans les rues de Retro City et de la Visite Urbaine.",
    ],
  },
  {
    version: "0.1.62",
    date: "2026-12-22",
    notes: [
      "Une nouvelle aventure commence sur l'île du prélude : un mentor, trois leçons, le Gardien de la cuvette et un tunnel sous la mer jusqu'au hameau du Bout-du-Tunnel. Les parties déjà commencées peuvent la rejouer.",
      "Les défis sont refaits : drift en portes, saut sur cibles avec figures, contre-la-montre à portes avec fantôme, et de nouveaux défis propres à chaque zone qui rapportent des sceaux.",
      "L'école des armes ouvre au village de départ, qui s'anime avec ses habitants : passez vos permis, de débutant à maître, pour améliorer chaque arme.",
      "Tous les circuits se courent maintenant sur l'île : Usine de robots, Soirée de Gala, Forêt des Champignons, Labo Toxique, Mine de cristaux, Retro City et Visite Urbaine. On y roule librement, et une arche lance la course.",
      "Le Vaisseau alien plane au-dessus du crash : un rayon tracteur vous y emmène, et son téléporteur mène à la Station orbitale, avec ses loopings et ses routes qui se tordent.",
      "Les décors projettent des ombres qui suivent le relief (réglage « Ombres au sol », coupé par défaut sur tablette et téléphone), et le jeu est entièrement traduit en anglais.",
    ],
  },
  {
    version: "0.1.61",
    date: "2026-12-21",
    notes: [
      "L'île change de style : aplats de couleur, ombres colorées, sol plus calme, eau en trois tons et contours dessinés. Le réglage « Style dessiné » permet de revenir au style classique.",
      "Les arbres, les animaux et les décors sont redessinés, plus ronds et plus lisibles, et l'île est plus légère à afficher.",
      "Quatre nouvelles régions à découvrir : la Bambouseraie, la Toundra aux aurores, la Côte de basalte et les Piliers de grès, chacune avec ses animaux, sa météo, ses lieux et ses trois défis.",
      "L'île s'agrandit au sud : une nouvelle terre de piliers, de gorges, de cascades et de ponts de corde.",
      "Wukong est désormais le boss de la Bambouseraie. Si vous l'aviez déjà réveillé ou battu, il le reste.",
      "Les noms des défis ont le bon article, par exemple « Saut de l'Oratoire du Roi singe ».",
    ],
  },
  {
    version: "0.1.60",
    date: "2026-12-21",
    notes: [
      "Boss : le boss d'une zone apparaît dès que ses 3 défis (contre-la-montre, dérapage, saut) ont au moins le bronze.",
      "Les boss déjà débloqués le restent.",
      "L'île charge plus vite, surtout sur tablette.",
      "Sur iPad, l'image reste nette au lieu de passer toute seule en qualité basse.",
      "Lava Works : le piège à bombes du belvédère ne fait plus saccader le jeu.",
    ],
  },
  {
    version: "0.1.59",
    date: "2026-12-20",
    notes: [
      "Survie : hors de la zone, les météorites tombent en rafale et suivent ta trajectoire. On n'y tient que quelques secondes.",
      "Épidémie : les pilotes changent de tactique en cours de partie : ils tournent dans un sens ou dans l'autre, coupent par le centre ou vont chercher une boîte.",
      "Épidémie : des boîtes donnent une carotte ou un hamburger aux sains pour fuir, et une potion aux contaminés. Sa flaque verte contamine qui roule dedans.",
    ],
  },
  {
    version: "0.1.58",
    date: "2026-12-20",
    notes: [
      "Arènes : les sept jeux se jouent sur l'île : Bataille, Survie, Bombe, Épidémie, Zone, Drapeau et le nouveau mode Peinture.",
      "Peinture : deux équipes de quatre peignent le sol de leur couleur avec leur kart et leurs objets. On roule plus vite sur sa couleur, et l'équipe qui a peint le plus de surface gagne.",
      "En ligne : on peut jouer à plusieurs à tous les jeux d'arène, et un invité peut proposer une partie à l'hôte.",
      "Arènes : nouveaux écrans de choix du jeu, de pause et de scores. Les pilotes ont leur nom et leur avatar au-dessus du kart, et un compteur Geiger crépite quand un contaminé approche.",
      "Survie : un dôme rouge montre la zone qui se resserre, et les météorites visent là où tu vas. Drapeau : tu dois récupérer ton drapeau avant de marquer. Épidémie : les contaminés t'encerclent.",
      "Nouveaux sons pour les objets, et la glace de la Patinoire glisse aussi en arène.",
    ],
  },
  {
    version: "0.1.57",
    date: "2026-12-19",
    notes: [
      "Nouveau boss : Wukong, le roi singe, t'attend dans la bambouseraie des Collines sakura quand tu as découvert 80 % de la zone.",
      "Wukong : un combat en 4 phases, avec des éclairs, un coup de bâton en arc, des braises, des pics de roche, des rochers explosifs et, pour finir, trois Wukong à la fois.",
      "Wukong : il ne se laisse toucher que posé sur un bambou, juste après son coup de bâton ou quand il se pose au sol.",
      "L'île : la bambouseraie a sa clairière, son temple en ruine et des lampions qui l'éclairent la nuit. Elle est aussi un nouveau lieu du carnet.",
      "Combats de boss : tes cœurs s'affichent en arc au-dessus de ton kart.",
    ],
  },
  {
    version: "0.1.56",
    date: "2026-12-19",
    notes: [
      "Boss Serpent des sables : il surgit maintenant devant ton kart, là où tu vas passer, et la zone d'alerte reste bien visible à l'écran.",
      "Boss Serpent des sables : quand il est hors du sable, les missiles montent jusqu'à sa tête et explosent sur lui au lieu du sol.",
      "Boss Serpent des sables : les rochers explosifs éclatent aussi quand ils heurtent son corps.",
    ],
  },
  {
    version: "0.1.55",
    date: "2026-12-19",
    notes: [
      "L'île : un animal rare se cache près du Sanctuaire du Renard blanc. Il ne sort que la nuit, par temps de brume, et brille d'un éclat azur.",
      "L'île : une stèle gravée au bord d'une route des collines sakura donne un indice pour le trouver.",
      "Le carnet a un nouveau groupe, les animaux rares, avec l'indice lu et la rencontre.",
      "Le carnet garde une photo de chaque lieu et animal au moment de sa découverte. On peut la reprendre à la prochaine visite.",
      "Des habitants de l'île te parlent quand tu passes près d'eux.",
      "Sur mobile en paysage, la vue de découverte s'affiche en carré à côté de la notification. L'image du jeu ne se fige plus pendant cette vue.",
    ],
  },
  {
    version: "0.1.54",
    date: "2026-12-19",
    notes: [
      "Lava Works : la course se joue maintenant dans le cratère du grand volcan, en 2 tours. On y passe un tunnel, un saut à travers trois anneaux, une spirale et des rubans en anti-gravité.",
      "Lava Works : attention à la lave qui monte, aux poches de fonte, aux gerbes, aux bombes du volcan et aux tapis roulants.",
      "L'île : on peut entrer dans le cratère par le tunnel des forges ou par la route du bord, et le parcourir librement. On y trouve une fonderie animée et un nouveau lieu pour le carnet.",
      "Près de la lave, l'air ondule sous la chaleur (Options → Affichage).",
      "Le menu pause s'affiche bien sur iPad, et l'écran des scores montre le prochain palier en entier.",
      "Les pixels rétro changés dans la pause s'appliquent dès qu'on reprend.",
    ],
  },
  {
    version: "0.1.53",
    date: "2026-12-19",
    notes: [
      "Le turbo floute les côtés de l'écran en profil Ultra. On peut le couper dans Options → Affichage → Confort.",
      "Les courses et les arènes se préparent avant le décompte : plus de saccades au départ.",
      "En ligne, la course attend que tous les joueurs soient prêts, puis tout le monde part en même temps.",
      "Les menus réagissent : l'élément choisi grossit et brille, les boutons s'enfoncent, et l'écran titre fait son entrée.",
      "Écran des scores : Rejouer à gauche, Continuer à droite, et Échap continue.",
    ],
  },
  {
    version: "0.1.52",
    date: "2026-12-19",
    notes: [
      "L'île : le sol autour de la Gorge rouage et vers le nord-est retrouve la lumière du soleil.",
      "Gorge rouage : les rochers au pied des falaises sont en grès brun, comme les falaises.",
      "La petite vue en direct de l'animal ou du lieu découvert revient dans la notification.",
      "Le menu pause fait de nouveau ses petits sons.",
      "Fin de course : l'objet tenu ne reste plus affiché sur l'écran des scores, et les gouttes de pluie font des ronds à plat sur le sol.",
    ],
  },
  {
    version: "0.1.51",
    date: "2026-12-19",
    notes: [
      "Le jeu a de vrais sons : un moteur propre à chaque véhicule, les menus, les objets et les découvertes du carnet.",
      "L'île : on entend la nature selon l'endroit, la pluie, le vent, le tonnerre, les cascades et les animaux. Un nouveau curseur « Ambiance » règle leur volume dans Options → Son.",
      "L'île : un tréant se promène dans la forêt de champignons, un repaire pirate se cache sur la côte nord-est, et le Serpent des sables t'attend dans le désert.",
      "La brume et les gouttes de pluie arrivent sur l'île, et le turbo donne une vraie sensation de vitesse.",
      "Un mur pris en biais ne fait plus rebondir le kart : il glisse le long.",
      "Nouvel écran des scores en fin de course, avec des pièces selon ta place et tes records, écran d'aide sur les objets, profils de performance dans les réglages et menu pause animé.",
    ],
  },
  {
    version: "0.1.50",
    date: "2026-12-18",
    notes: [
      "Jauge de départ : accélère pendant le décompte et arrête le curseur dans le vert pour un départ turbo, dans le jaune pour un bon départ ; trop loin, tu cales !",
      "La comète et la boule elek suivent la route comme sur un rail, et l'étoile filante rebondit sur les murs selon leur angle.",
      "En 200cc, les adversaires sont plus coriaces : ils ne lâchent rien et visent mieux.",
      "Les objets ont leurs sons : l'O.V.N.I qui approche, l'alerte du missile, l'explosion du rocher, la potion qui se brise…",
      "L'île : les messages ne se chevauchent plus, chaque découverte montre les lieux et animaux trouvés dans la zone, et les pièces gagnées s'additionnent à l'écran.",
      "La carte écarte les repères posés au même endroit, des volutes de vent passent dans le ciel, et l'affichage des FPS a quatre niveaux.",
    ],
  },
  {
    version: "0.1.49",
    date: "2026-12-18",
    notes: [
      "Sur iPhone, plus de bande en bas de l'écran après avoir tourné le téléphone.",
      "Manette : l'objet se lance avec LB, pour viser plus facilement au stick droit.",
      "Tactile : pendant un dérapage, freiner n'arrête plus d'accélérer.",
      "Le missile explose autour de sa cible et touche tous les karts proches, même celui qui l'a lancé ; le premier en reçoit plus souvent.",
      "Un petit klaxon quand un kart te percute, un bruit d'eau quand tu roules dans l'eau, et la musique du menu revient sous la pause.",
      "L'île : moutons de la Bergerie des Estives à la bonne taille, plaques de vitesse plus petites et mieux visibles, Gorge rouage plus facile à négocier.",
    ],
  },
  {
    version: "0.1.48",
    date: "2026-12-17",
    notes: [
      "Les objets se visent : maintiens le bouton objet et fais glisser le doigt, ou utilise le stick droit à la manette, ou maintiens F au clavier (Bas pour viser derrière).",
      "Un viseur montre où part l'objet : une ligne, un tir en cloche ou une cible verrouillée sur le kart visé.",
      "Six nouveaux objets : la fleur arc-en-ciel, l'O.V.N.I, le missile, les missiles ×3, la boule elek et la comète.",
      "L'étoile filante rebondit sur les murs, et l'étoile filante ×3 tourne autour du kart.",
      "Maintiens le bouton pour garder l'étoile, le chapeau, le rocher ou la potion derrière toi : ils te protègent.",
      "Le rocher, l'O.V.N.I et la comète font faire un salto ; les objets dépendent maintenant de ta place dans la course.",
    ],
  },
  {
    version: "0.1.47",
    date: "2026-12-16",
    notes: [
      "Sur écran tactile : glisser le doigt de SAUT vers FREIN fait un dérapage freiné.",
    ],
  },
  {
    version: "0.1.46",
    date: "2026-12-16",
    notes: [
      "Les courses sont plus fluides : les karts sont plus légers à afficher.",
    ],
  },
  {
    version: "0.1.45",
    date: "2026-12-16",
    notes: [
      "L'île est plus légère à afficher : plus de flashs en course sur iPad.",
    ],
  },
  {
    version: "0.1.44",
    date: "2026-12-16",
    notes: [
      "Les courses sur l'île sont plus fluides : moins de saccades et de flashs.",
      "Nouvelle option d'affichage : résolution adaptative (Oui, 45 i/s, 30 i/s ou Non).",
    ],
  },
  {
    version: "0.1.43",
    date: "2026-12-16",
    notes: [
      "Les courses sur l'île démarrent sans saccade, les adversaires déjà en place.",
    ],
  },
  {
    version: "0.1.42",
    date: "2026-12-16",
    notes: [
      "Sur tablette, l'île ne change plus de netteté en roulant.",
      "L'écran de chargement montre mieux où il en est.",
    ],
  },
  {
    version: "0.1.41",
    date: "2026-12-16",
    notes: [
      "Nouvelles options d'affichage : anticrénelage, netteté maximale et images par seconde max.",
      "Sur tablette et téléphone, l'île est plus nette et plus fluide.",
    ],
  },
  {
    version: "0.1.40",
    date: "2026-12-16",
    notes: [
      "Sur tablette, le début de partie, le mur de la gorge et les découvertes sont plus fluides.",
    ],
  },
  {
    version: "0.1.39",
    date: "2026-12-16",
    notes: [
      "Sur tablette, le début de partie et les découvertes sont plus fluides.",
    ],
  },
  {
    version: "0.1.38",
    date: "2026-12-16",
    notes: [
      "Le détail du compteur d'images par seconde précise le coût des découvertes.",
    ],
  },
  {
    version: "0.1.37",
    date: "2026-12-16",
    notes: ["Les découvertes s'affichent sans à-coup."],
  },
  {
    version: "0.1.36",
    date: "2026-12-16",
    notes: [
      "Le détail du compteur d'images par seconde dit aussi d'où viennent les images lentes.",
    ],
  },
  {
    version: "0.1.35",
    date: "2026-12-16",
    notes: ["Sur tablette, l'île est plus fluide en roulant."],
  },
  {
    version: "0.1.34",
    date: "2026-12-16",
    notes: [
      "Un toucher sur le compteur d'images par seconde affiche le détail des ralentissements.",
    ],
  },
  {
    version: "0.1.33",
    date: "2026-12-16",
    notes: [
      "Sur l'île, l'image ne saute plus en approchant des zones chargées comme la gorge.",
      "Le rétroviseur des découvertes s'affiche sans à-coup.",
      "Le chargement de l'île prépare un peu plus de choses à l'avance.",
    ],
  },
  {
    version: "0.1.32",
    date: "2026-12-16",
    notes: [
      "L'illustration de l'écran titre et le décor de l'atelier du garage s'affichent de nouveau.",
      "Carte : un bouton au bord de la carte masque la colonne d'infos pour l'agrandir.",
      "Garage sur téléphone : l'onglet Pilote s'ouvre en premier, un toucher choisit le pilote et la liste défile jusqu'à son talent.",
      "Sur téléphone, le défi suivi ne touche plus les boutons du coin de l'écran.",
      "Écran titre : le bouton d'installation de la mise à jour reste dans son cadre sur les petits écrans.",
    ],
  },
  {
    version: "0.1.31",
    date: "2026-12-16",
    notes: [
      "Le jeu a une nouvelle icône : l'emblème Roam Riders, sur l'écran d'accueil comme dans l'onglet du navigateur.",
      "Le jeu installé s'appelle maintenant Roam Riders.",
      "Sur iPhone, retirez le jeu de l'écran d'accueil puis ajoutez-le de nouveau pour voir la nouvelle icône et le nouveau nom.",
      "Écran titre : pendant une mise à jour, une jauge montre où en est le téléchargement.",
    ],
  },
  {
    version: "0.1.30",
    date: "2026-12-16",
    notes: [
      "Le jeu devient Roam Riders : nouvel écran titre, nouvelles couleurs et nouveau garage, où l'on choisit d'abord le pilote, puis le véhicule et la cylindrée.",
      "L'île est tout le jeu : les courses et les arènes se lancent depuis l'île, et les anciens menus disparaissent.",
      "Le menu pause a des onglets : Carte, Défis, Carnet, Garage, En ligne et Options.",
      "L'île a des défis : contre-la-montre, drift, saut et défis du carnet, avec des médailles et des pièces à gagner.",
      "La carte montre les départs des défis, et la touche M, le bouton Select ou la mini-carte l'ouvrent directement.",
      "Le chargement de l'île affiche sa progression.",
    ],
  },
  {
    version: "0.1.29",
    date: "2026-12-15",
    notes: [
      "Le jeu utilise WebGPU quand l'appareil le permet, sinon il continue de marcher comme avant.",
      "L'île se charge plus vite, et le jeu est plus fluide.",
      "Le jeu est un peu plus léger à télécharger.",
      "Paramètres et menu pause : le réglage « Moteur de rendu » permet de revenir au mode de secours en cas de souci.",
    ],
  },
  {
    version: "0.1.28",
    date: "2026-12-15",
    notes: [
      "L'île : la touche V change l'angle de vue, avec une vue proche, une vue pilote et une vue cinéma.",
      "À la manette, on change de vue en enfonçant le stick gauche, et sur mobile avec le bouton appareil photo.",
      "L'île : le kart s'enfonce dans la mer comme dans les rivières, et l'aimant le ramène sur la côte.",
      "Une fois le kart trop enfoncé dans l'eau, on ne peut plus sauter.",
    ],
  },
  {
    version: "0.1.27",
    date: "2026-12-15",
    notes: [
      "L'île : neuf courses se lancent maintenant sur place, sous leur dôme, dont Circuit Tina, Frost Peak, le Dédale Ninja et la Jungle Volcanique avec ses éruptions.",
      "L'île : on peut jouer la Bataille du Cratère sur place, contre les adversaires.",
      "L'île : la montagne du nord a ses lieux, ses animaux et un pont suspendu à traverser en kart.",
      "L'île : la Plaine de Tharsis, au sud-ouest, a sa base martienne, son sol rouge et ses tourbillons de poussière.",
      "L'île : il y a de nouveaux animaux, des champs de maïs et de tournesols, et plus de panneaux. Le carnet compte 68 lieux et 39 espèces.",
      "Les adversaires passent mieux les pièges, et le jeu est plus fluide sur mobile.",
    ],
  },
  {
    version: "0.1.26",
    date: "2026-12-14",
    notes: [
      "Nouveau garage en 3D : chaque pilote a son portrait, et l'on choisit son véhicule (kart, drakkar ou carotte), ses roues, son accessoire et ses effets.",
      "L'île : ton kart, ceux des autres joueurs et ceux des adversaires en course sont maintenant en 3D, avec la fumée, les flammes et les étincelles des dérapages.",
      "L'île : plus une pente est raide, plus elle est dure à grimper, et seules les vraies falaises arrêtent le kart.",
      "L'île : on peut sauter par-dessus les murets et les décors bas, et retomber dessus.",
      "L'île : dans l'eau, le kart s'enfonce peu à peu, et moins vite s'il roule vite.",
      "Quand l'eau recouvre le kart, un aimant le sort de l'eau et le pose sur la rive la plus proche, ou sur la piste en course.",
    ],
  },
  {
    version: "0.1.25",
    date: "2026-12-14",
    notes: [
      "Jouer à plusieurs : les objets sont de la partie dans les courses de l'île.",
      "L'hôte voit plus vite quand un ami décroche, et un pilote prend aussitôt son kart.",
      "La proposition de course indique à quelle distance se trouve le circuit.",
      "La liste des joueurs est dans le même ordre pour tout le monde.",
    ],
  },
  {
    version: "0.1.24",
    date: "2026-12-14",
    notes: [
      "Jouer à plusieurs : quand l'hôte entre dans un circuit de l'île, ses amis sont invités à la course.",
      "Un invité peut aussi proposer un circuit à l'hôte.",
      "L'hôte règle la course pour tous, et des pilotes complètent la grille jusqu'à 8.",
      "Si un ami décroche pendant la course, un pilote prend le volant jusqu'à son retour.",
      "Nouveau : des émoticônes rapides à envoyer aux autres joueurs.",
      "Les autres joueurs apparaissent sur la carte et la mini-carte, et l'on peut les rejoindre.",
    ],
  },
  {
    version: "0.1.23",
    date: "2026-12-14",
    notes: [
      "Jouer à plusieurs : la partie fonctionne aussi entre appareils sur des réseaux différents, en 4G comme en Wi-Fi.",
    ],
  },
  {
    version: "0.1.22",
    date: "2026-12-14",
    notes: [
      "Nouveau : jouer à plusieurs sur l'île, jusqu'à 4 joueurs, depuis le menu pause.",
      "L'hôte partage un code, un lien ou un QR code ; ses amis arrivent sur l'île là où ils étaient.",
      "On voit les karts des autres joueurs rouler, avec leur pseudo au-dessus.",
      "L'heure et la météo sont celles de l'hôte pour tout le monde.",
    ],
  },
  {
    version: "0.1.21",
    date: "2026-12-14",
    notes: [
      "Le carnet : quand on découvre un lieu, une vue s'ouvre sur lui, comme pour les animaux.",
      "Le carnet : le dirigeable de Gorge rouage est une nouvelle curiosité à découvrir.",
      "Frost Peak : les pilotes passent mieux l'épingle est.",
      "Dédale Ninja : les pilotes ne heurtent plus les lanternes de la cour.",
    ],
  },
  {
    version: "0.1.20",
    date: "2026-12-14",
    notes: [
      "L'île : le décor de Gorge rouage a des matières en pixel art, comme le bois, le laiton, le cuivre, la brique et la pierre.",
      "L'île : un dirigeable fait le tour de Gorge rouage, très haut dans le ciel, et s'allume la nuit.",
      "L'île : une horloge géante sur la tour de la machinerie donne l'heure du jeu.",
      "L'île : à l'aube, une brume couvre le fond de Gorge rouage puis se dissipe dans la matinée.",
    ],
  },
  {
    version: "0.1.19",
    date: "2026-12-14",
    notes: [
      "Sur Android, le sol de l'île s'affiche à nouveau.",
      "Gorge rouage : la mine de la Veine rousse prend vie, avec ses chauves-souris qui s'envolent au passage du kart, un wagonnet qui roule tout seul, des gouttes qui tombent dans les flaques et un monte-charge dans le puits.",
      "Les chauves-souris de la mine se découvrent quand elles volent.",
    ],
  },
  {
    version: "0.1.18",
    date: "2026-12-13",
    notes: [
      "Gorge rouage : un tunnel en pente mène au plateau par l'arrière, depuis une nouvelle route du désert.",
      "Gorge rouage : la mine de la Veine rousse s'ouvre au bord de l'eau, avec ses galeries, ses filons de cuivre, ses wagonnets et ses lanternes qui éclairent vraiment.",
      "La carte de l'île montre la hauteur du kart, avec un bouton pour copier ses coordonnées.",
      "La nuit, les lanternes des lieux de la gorge éclairent le sol, et la vapeur des machines se voit mieux.",
      "Valhalla : après une chute d'un pont, le kart repart au bon niveau.",
      "Frost Peak et Retro City : on n'est plus ramené en arrière à tort en serrant un virage.",
    ],
  },
  {
    version: "0.1.17",
    date: "2026-12-13",
    notes: [
      "L'île : le désert de sel laisse place à la Gorge rouage, un canyon steampunk sur un haut plateau, avec ses torrents et cinq grandes cascades.",
      "L'île : nouvelle course « Cité rouage », avec des lacets sur tréteaux au-dessus du vide, un tunnel et un mur vertical à gravir.",
      "Cité rouage : un raccourci étroit et sans rambarde coupe les lacets, mais une chute coûte cher.",
      "La gorge est pleine de machines : engrenages géants, tuyaux, pistons et cheminées qui crachent de la vapeur.",
      "À découvrir dans la gorge : cinq nouveaux lieux, dont le hameau des Tourelles, et trois animaux pour le carnet : la marmotte, le cincle et le faucon cuivré.",
      "Courses de l'île : après une chute, le kart revient au dernier point de passage validé.",
    ],
  },
  {
    version: "0.1.16",
    date: "2026-12-12",
    notes: [
      "Courses : si tu manques un checkpoint, un aimant te ramène au dernier checkpoint validé.",
      "L'île : on peut rouler sur la soucoupe du désert et s'en servir de tremplin. Un grand tremplin à l'entrée du cratère permet de sauter jusqu'à elle.",
      "L'île : les temples à degrés se grimpent jusqu'au sommet, et plusieurs murs invisibles autour des grands décors ont disparu.",
      "Valhalla : on ne tombe plus quand on roule au bord des falaises. Après une chute d'un pont, on repart de la rive.",
      "L'île : les animaux sont à la bonne taille. Il y a des rennes dans la neige, des flamants au bord des rivières et des hiboux blancs sur les sapins enneigés.",
      "L'île : des piquets à fanion marquent les gués, et les rivières gardent leurs couleurs vues de loin.",
    ],
  },
  {
    version: "0.1.15",
    date: "2026-12-12",
    notes: [
      "L'île : Valhalla est maintenant au fond d'un cratère. On y entre par un tunnel, et la course se joue sur place.",
      "Valhalla : le circuit forme un 8 sur deux niveaux, avec des ponts de bois, deux tunnels qui se croisent et un virage sur la paroi du cratère.",
      "Course de la Forêt Potage sur l'île : il y a des objets, l'aspiration et la musique du circuit.",
      "Les adversaires freinent avant les virages et dérapent. Ils sont bien plus rapides en 200cc.",
      "L'île : seize nouveaux animaux à découvrir, comme l'écureuil, les singes, le crocodile, le scorpion et les rennes.",
    ],
  },
  {
    version: "0.1.14",
    date: "2026-12-11",
    notes: [
      "L'île : la course de la Forêt Potage se joue maintenant directement sur l'île, sous un grand dôme lumineux. Tu retrouves l'île dès la fin de la course.",
      "L'île : pendant cette course, la mini-carte montre la piste et le portrait de chaque pilote.",
      "L'île : si tu manques un checkpoint ou coupes la piste, tu es ramené sur la course.",
      "Frost Peak : fini les murs invisibles. On peut descendre les pentes de neige, et des filets orange marquent les vrais obstacles.",
      "L'île : une bande de sol manquante au bord de la carte est réparée.",
    ],
  },
  {
    version: "0.1.13",
    date: "2026-12-11",
    notes: [
      "L'île : des gués permettent de traverser les deux fleuves et le ruisseau du port. On les reconnaît à leur eau plus claire.",
      "L'île : les petits ruisseaux se traversent en kart, on ne s'y noie plus.",
      "L'île : quand tu découvres un animal, l'image le montre de près, et une petite flèche près du kart indique où il se trouve.",
      "L'île : la nuit, des lucioles dansent autour des lampes de la Forêt Potage. Ses murets en bois sont plus hauts.",
      "L'île : les phares du kart éclairent l'herbe d'une lumière plus naturelle.",
      "L'île : le château du Dédale Ninja et le pied des cascades sont plus soignés.",
    ],
  },
  {
    version: "0.1.12",
    date: "2026-12-11",
    notes: [
      "L'île : la Forêt Potage devient une vraie forêt de légumes, avec du relief, une marmite géante au centre, des poireaux-lampadaires, des lanternes et un virage anti-gravité.",
      "L'île : le kart allume ses phares la nuit. Ils suivent le kart dans les virages.",
      "L'île : des tapis de boost attendent sur les longues lignes droites.",
      "L'île : chaque circuit a sa grille de départ peinte au sol.",
      "L'île : les cascades sont bien posées sur les falaises et leur eau est plus jolie.",
      "L'île : les routes sont plus propres dans les virages serrés, et le château du Dédale Ninja retrouve ses murs.",
    ],
  },
  {
    version: "0.1.11",
    date: "2026-12-08",
    notes: [
      "L'île : tu peux rouler dans l'eau peu profonde et traverser les ruisseaux ; le kart s'y enfonce, éclabousse et laisse un sillage.",
      "L'île : les ponts, les pistes et les sentiers n'ont plus de bosses ni d'arêtes, et le relief ne se coupe plus entre deux zones.",
      "L'île : un œuf de dinosaure se cache dans le désert, et un squelette de dragon géant repose dans un petit désert de neige.",
      "L'île : le village viking de Skjaldvik s'installe au bord du lac de la taïga, avec son drakkar.",
      "L'île : les champs se couvrent de blé, de colza et de lavande, l'herbe des Collines Sakura devient rose, et l'herbe se couche quand tu passes.",
      "L'île : deux chemins partent du désert de cristaux vers la Jungle Volcanique et la Station orbitale.",
    ],
  },
  {
    version: "0.1.10",
    date: "2026-12-08",
    notes: [
      "L'île : en entrant dans une arène, tu choisis ton jeu et tes réglages avant de lancer la partie.",
      "L'île : quand tu découvres un animal, la fenêtre reste plus longtemps et le montre en direct dans un petit rétroviseur.",
      "Frost Peak : les filets orange longent proprement les talus et le bord du précipice.",
    ],
  },
  {
    version: "0.1.9",
    date: "2026-12-08",
    notes: [
      "L'île : les ponts sont plats, les routes n'ont plus de bosses et les avenues de la ville se raccordent proprement.",
      "L'île : on roule sur l'eau gelée, la neige se mêle naturellement à la roche autour de Frost Peak et de la Patinoire Glacier, et des sapins les entourent.",
      "L'île : Neon Harbour ressemble à son circuit, avec un vrai porte-conteneurs, des grues géantes, des conteneurs, le pont en arc et le portique de sortie.",
      "L'île : la Tour Néon s'escalade mieux, la Vallée des forges est remise en ordre, et le ruisseau contourne le château du Dédale Ninja.",
      "Courses : Frost Peak montre ses précipices et ses filets, Toit Néon a des boîtes d'objets sur la façade, et on ne peut plus couper par l'herbe.",
      "Sur la carte de l'île, les fenêtres passent devant les repères.",
    ],
  },
  {
    version: "0.1.8",
    date: "2026-12-08",
    notes: [
      "Circuit Tina : un nouveau tracé avec trois virages en anti-gravité où l'on roule sur les parois, en course comme sur l'île.",
      "Toit Néon : la course se joue sur le toit d'une immense tour, avec une descente par la façade en anti-gravité.",
      "L'île : la tour du Toit Néon se monte par sa porte ou en roulant sur sa façade, et s'illumine la nuit.",
      "L'île : le château du Dédale Ninja se voit de loin, Frost Peak a des filets le long de ses lacets, et la ville a de vrais quais.",
      "La carte de l'île donne un nom à chaque lieu et n'affiche que l'essentiel quand on dézoome.",
      "Les adversaires ne perdent plus de tour, et le jeu est plus fluide sur l'île.",
    ],
  },
  {
    version: "0.1.7",
    date: "2026-12-07",
    notes: [
      "Sur iPhone et iPad, l'interface ne passe plus sous la barre d'état, l'encoche ou la barre d'accueil.",
      "L'écran titre montre quand une nouvelle version est en cours de téléchargement.",
      "Si tu as choisi « Plus tard », un bouton sur l'écran titre permet de redémarrer avec la nouvelle version.",
      "Paramètres : la version du jeu s'affiche avec son état, et on peut chercher une mise à jour ou redémarrer.",
    ],
  },
  {
    version: "0.1.6",
    date: "2026-12-07",
    notes: [
      "L'île : un carnet garde la trace des lieux marquants et des animaux que l'on croise, avec leur fiche et leur place sur la carte.",
      "L'île : la carte se zoome et se déplace, montre les circuits, les lieux et les villes, et l'on peut masquer chaque type.",
      "L'île : sur la carte, on choisit un endroit puis on s'y téléporte avec un bouton, et les coordonnées s'affichent.",
      "Le jeu se met en pause tout seul, musique et sons compris, quand on change d'application ou d'onglet.",
      "En course, la pause coupe aussi la musique.",
    ],
  },
  {
    version: "0.1.5",
    date: "2026-12-07",
    notes: [
      "Le jeu se joue à la manette, sur mobile comme sur ordinateur : il suffit d'appuyer sur un bouton pour qu'elle soit reconnue.",
      "À la manette : la gâchette droite ou A accélère, la gauche ou B freine, X lance l'objet, et Start met en pause.",
      "Les menus se parcourent à la manette, et les aides à l'écran montrent ses boutons.",
      "Les courses ont maintenant une pause, avec Start ou la touche P.",
      "Paramètres : un schéma des commandes de la manette, et des réglages pour les vibrations et pour inverser A et B.",
    ],
  },
  {
    version: "0.1.4",
    date: "2026-12-07",
    notes: [
      "L'île : les pièges des circuits fonctionnent aussi en balade, avec les boules de neige et le tapis roulant de Frost Peak, et les lames, trappes, shurikens et flammes du château.",
      "L'île : la cylindrée choisie dans le menu pause change vraiment la vitesse du kart.",
      "Un compteur de vitesse s'affiche en bas de l'écran, sur l'île et en course.",
      "Sur mobile : les commandes ont la place pour les pouces, avec la carte en haut et un bouton « Jouer » près des circuits.",
      "L'île : les pistes de Frost Peak et du château sont lisses, et le château se voit mieux de loin.",
    ],
  },
  {
    version: "0.1.3",
    date: "2026-12-07",
    notes: [
      "Frost Peak devient une vraie descente de montagne : lacets relevés, forêt de sapins, tremplin, tunnels et remontée sur un tapis roulant.",
      "Frost Peak : des boules de neige dévalent la pente, grossissent et étourdissent les karts qu'elles touchent.",
      "Dédale Ninja devient un château japonais à étages, avec ses remparts, ses couloirs sombres et ses pièges : lames, trappes, shurikens et jets de flamme.",
      "L'île : les deux circuits y sont posés avec leur relief, et on peut rouler jusqu'à eux.",
      "L'île : Échap ouvre un menu pause pour changer de pilote et d'accessoires, choisir la cylindrée, régler le son, le plein écran et la qualité, ou revenir au titre.",
    ],
  },
  {
    version: "0.1.2",
    date: "2026-12-07",
    notes: [
      "L'île : tous les circuits sont maintenant posés dans le paysage, de Frost Peak à Neon Harbour, et on peut rouler jusqu'à eux.",
      "L'île : Toit Néon est un immeuble aux façades lumineuses, avec sa course sur le toit, où l'on monte par une rampe.",
      "L'île : la ville a des quais en pierre, une promenade au bord de la mer et une digue face au large.",
      "L'île : les rues de la ville rejoignent toutes les routes, et aucune ne mène plus dans l'eau.",
      "L'île : des panneaux indiquent la direction à chaque carrefour, et on les lit aussi la nuit.",
      "Le jeu est plus fluide quand on regarde au loin.",
    ],
  },
  {
    version: "0.1.1",
    date: "2026-12-07",
    notes: [
      "Le jeu a un numéro de version. Le jeu installé sur l'écran d'accueil propose la nouvelle version dès qu'elle est prête, jamais en pleine course.",
      "Courses contre 7 adversaires, coupes, défis et une arène avec 6 jeux, sur une vingtaine de circuits.",
      "Nouveau mode Île : une grande île à parcourir librement, avec le jour et la nuit et une météo propre à chaque région.",
      "L'île : chaque circuit a son site à visiter, et les courses en intérieur sont devenues des bâtiments.",
      "L'île : villages, ville, châteaux, tours de guet, temple sakura, marais lumineux, ruisseaux qui descendent des collines.",
      "L'île : sur la route de Frost Peak, un vrai tunnel sous le col et des galeries taillées dans la falaise.",
    ],
  },
];
