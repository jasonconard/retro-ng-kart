import type { ShopZone } from "../engine/hub/village/zone-merchants";

/**
 * Les peintures des karts : leurs noms, d'où elles viennent. Leurs teintes et leur pose
 * sur la carrosserie : engine/kart3d/kart-paint.ts ; leurs dessins :
 * design/paints/draw_paints.py. Un identifiant, une fois sorti, ne change plus : il est
 * dans les sauvegardes et chez les amis en ligne.
 *
 * Trois sortes : en vente partout ; chez le marchand d'une seule zone (`zone`,
 * zone-goods.ts) ; et celles qui se gagnent sans jamais se vendre (`champion`, `cup`, `quest`,
 * `fair`, `crater` : gardées par StyleRewardsService sous le même identifiant).
 */
export interface Paint {
  id: string;
  name: string;
  nameEn: string;
  description: string;
  descriptionEn: string;
  /** En pièces ; 0 : elle ne se vend pas */
  price: number;
  /** Vendue par le marchand de cette zone seulement */
  zone?: ShopZone;
  /** Gagnée à la revanche du champion d'une zone : son nom */
  champion?: string;
  /** Gagnée avec l'or de cette coupe (menu/catalog.ts, CUPS), dans une cylindrée */
  cup?: string;
  /** Gagnée en finissant les quêtes des habitants */
  quest?: true;
  /** Gagnée au carnet de fête de la kermesse, tous ses tampons */
  fair?: true;
  /** Gagnée au Cratère de la météorite : sa quête et ses deux défis */
  crater?: true;
}

export const PAINTS: readonly Paint[] = [
  // ---- en vente partout ----
  {
    id: "pois",
    name: "À pois",
    nameEn: "Polka Dots",
    description:
      "Des gros pois crème sur rouge. Personne n'a jamais boudé devant.",
    descriptionEn: "Big cream dots on red. Nobody has ever sulked at one.",
    price: 150,
  },
  {
    id: "bonbon",
    name: "Sucre d'orge",
    nameEn: "Candy Cane",
    description: "Des rayures roses qui tournent. Ne pas lécher le capot.",
    descriptionEn: "Pink swirling stripes. Please do not lick the bonnet.",
    price: 200,
  },
  {
    id: "vache",
    name: "Belle Noiraude",
    nameEn: "Moo-tor",
    description:
      "Blanc, taches noires, regard placide. Le klaxon reste d'origine.",
    descriptionEn: "White, black patches, calm gaze. The horn is still stock.",
    price: 250,
  },
  {
    id: "zebre",
    name: "Zèbre pressé",
    nameEn: "Zebra in a Hurry",
    description: "Des rayures qui filent : on ne sait plus où finit le kart.",
    descriptionEn: "Racing stripes: nobody can tell where the kart ends.",
    price: 300,
  },
  {
    id: "damier",
    name: "Drapeau à damier",
    nameEn: "Chequered Flag",
    description: "L'arrivée, partout sur la carrosserie. Reste à la passer.",
    descriptionEn: "The finish line all over the body. Now go and cross it.",
    price: 350,
  },
  {
    id: "tartan",
    name: "Plaid écossais",
    nameEn: "Highland Plaid",
    description: "Rouge, vert et filet d'or : le kart est tricoté, dit-on.",
    descriptionEn: "Red, green and a gold thread. Knitted, or so they say.",
    price: 400,
  },
  {
    id: "pixels",
    name: "Huit bits",
    nameEn: "Eight-Bit",
    description: "L'arrière part en gros pixels. Pas de panique, c'est voulu.",
    descriptionEn:
      "The back dissolves into big pixels. Do not panic, it is on purpose.",
    price: 450,
  },
  {
    id: "pasteque",
    name: "Pastèque",
    nameEn: "Watermelon",
    description: "L'écorce sur les flancs, la chair et les pépins dessus.",
    descriptionEn: "Rind on the sides, red flesh and pips on top.",
    price: 500,
  },
  {
    id: "flammes",
    name: "Tout feu tout flamme",
    nameEn: "Hot Rod",
    description: "Les flammes partent du nez. Aussi rapide à l'arrêt.",
    descriptionEn: "Flames from the nose back. Looks fast standing still.",
    price: 700,
  },
  {
    id: "galaxie",
    name: "Voie lactée",
    nameEn: "Milky Way",
    description:
      "Une nuit violette, des étoiles d'or et trois petites planètes.",
    descriptionEn: "A violet night, golden stars and three little planets.",
    price: 800,
  },
  // ---- à gagner, jamais en vente ----
  {
    id: "champion-ville",
    name: "Haute Tension",
    nameEn: "High Voltage",
    description: "Les éclairs d'Ampère. Ça picote un peu au démarrage.",
    descriptionEn:
      "Ampère's lightning bolts. It tingles a little at the start.",
    price: 0,
    champion: "Ampère",
  },
  {
    id: "champion-campagne",
    name: "Blé mûr",
    nameEn: "Ripe Wheat",
    description: "Le champ d'Anselme, peint épi par épi sur la terre cuite.",
    descriptionEn: "Anselme's field, painted ear by ear on terracotta.",
    price: 0,
    champion: "Anselme",
  },
  {
    id: "champion-sakura",
    name: "Pluie de pétales",
    nameEn: "Petal Rain",
    description: "Les fleurs de Kaede. Elles ne tombent jamais, même à fond.",
    descriptionEn: "Kaede's blossoms. They never fall, even flat out.",
    price: 0,
    champion: "Kaede",
  },
  {
    id: "champion-bambou",
    name: "Bambouseraie",
    nameEn: "Bamboo Grove",
    description: "Les cannes de Maître Shun : plier, jamais rompre.",
    descriptionEn: "Master Shun's canes: bend, never break.",
    price: 0,
    champion: "Maître Shun",
  },
  {
    id: "champion-nord",
    name: "Grand sapin",
    nameEn: "Great Fir",
    description:
      "Le sapin de Sapinette, de la tête aux pare-chocs, neige comprise.",
    descriptionEn: "Sapinette's fir tree from nose to bumper, snow included.",
    price: 0,
    champion: "Sapinette",
  },
  {
    id: "champion-toundra",
    name: "Premier givre",
    nameEn: "First Frost",
    description: "Les flocons d'Ylva. Aucun n'est pareil, elle a vérifié.",
    descriptionEn: "Ylva's snowflakes. No two are the same, she checked.",
    price: 0,
    champion: "Ylva",
  },
  {
    id: "champion-montagne",
    name: "Neiges éternelles",
    nameEn: "Eternal Snow",
    description:
      "La roche ocre de Rocaille dessous, la neige des cimes dessus.",
    descriptionEn: "Rocaille's ochre rock below, summit snow on top.",
    price: 0,
    champion: "Rocaille",
  },
  {
    id: "champion-volcan",
    name: "Croûte de lave",
    nameEn: "Lava Crust",
    description: "Noire dessus, brûlante dessous. Braise conduit pieds nus.",
    descriptionEn: "Black on top, burning below. Braise drives barefoot.",
    price: 0,
    champion: "Braise",
  },
  {
    id: "champion-basalte",
    name: "Grandes orgues",
    nameEn: "Basalt Organ",
    description:
      "Les hexagones de Corentin, posés un par un, sans jamais compter.",
    descriptionEn: "Corentin's hexagons, laid one by one, never counted.",
    price: 0,
    champion: "Corentin",
  },
  {
    id: "champion-gres",
    name: "Mer de nuages",
    nameEn: "Sea of Clouds",
    description: "Les piliers de Mei-Lin, là où la brume se prend pour la mer.",
    descriptionEn: "Mei-Lin's pillars, where the mist thinks it is the sea.",
    price: 0,
    champion: "Mei-Lin",
  },
  {
    id: "champion-desert",
    name: "Dunes au couchant",
    nameEn: "Sunset Dunes",
    description:
      "Les dunes de Barkhane et leur soleil rouge. Du sable jusque-là.",
    descriptionEn:
      "Barkhane's dunes and their red sun. Sand simply everywhere.",
    price: 0,
    champion: "Barkhane",
  },
  {
    id: "champion-sud",
    name: "Serré à fond",
    nameEn: "Bolted Down",
    description:
      "Les écrous de Rosalie Boulon sur son vert acide. Rien ne bouge.",
    descriptionEn: "Rosalie Boulon's nuts on her acid green. Nothing rattles.",
    price: 0,
    champion: "Rosalie Boulon",
  },
  {
    id: "champion-cote",
    name: "Pavillon haut",
    nameEn: "Colours Flying",
    description: "La houle du Capitaine Embrun, et son étoile sur le capot.",
    descriptionEn: "Captain Embrun's swell, and his star on the bonnet.",
    price: 0,
    champion: "Capitaine Embrun",
  },
  {
    id: "kermesse",
    name: "Kermesse",
    nameEn: "Village Fair",
    description:
      "Le chapiteau, les fanions, les ampoules. Il ne manque que les frites.",
    descriptionEn: "Big top, bunting, light bulbs. Only the chips are missing.",
    price: 0,
    fair: true,
  },
  {
    id: "quetes-ile",
    name: "Carnet de route",
    nameEn: "Road Journal",
    description:
      "Papier kraft, ficelle, timbres et tampons : toute l'île est passée par là.",
    descriptionEn:
      "Brown paper, string, stamps and postmarks: the whole island is on it.",
    price: 0,
    quest: true,
  },
  {
    id: "meteorite",
    name: "Météorite",
    nameEn: "Meteorite",
    description:
      "Des cristaux qui brillent la nuit, des étoiles à chaque saut. Tombée du ciel, comme le pilote.",
    descriptionEn:
      "Crystals that glow at night, stars on every jump. It fell from the sky, much like the driver.",
    price: 0,
    crater: true,
  },
  // ---- l'or d'une coupe ----
  {
    id: "coupe-neon",
    name: "Enseigne de nuit",
    nameEn: "Night Sign",
    description: "Des néons sur du noir. Se gare facilement devant un karaoké.",
    descriptionEn:
      "Neon tubes on black. Blends in nicely outside a karaoke bar.",
    price: 0,
    cup: "neon",
  },
  {
    id: "coupe-prestige",
    name: "Grand yacht",
    nameEn: "Superyacht",
    description:
      "Bleu nuit, ivoire, liserés or. Les voituriers se battent pour la garer.",
    descriptionEn:
      "Midnight blue, ivory, gold trim. The valets fight over the keys.",
    price: 0,
    cup: "prestige",
  },
  {
    id: "coupe-sauvage",
    name: "Coup de griffe",
    nameEn: "Claw Mark",
    description:
      "Trois griffures et un peu de jungle. La bête court toujours. Derrière.",
    descriptionEn:
      "Three claw marks and a bit of jungle. The beast is still running. Behind.",
    price: 0,
    cup: "wild",
  },
  {
    id: "coupe-galaxie",
    name: "Mise en orbite",
    nameEn: "Into Orbit",
    description: "Tout tourne autour du capot. Le pilote trouve ça normal.",
    descriptionEn:
      "Everything revolves around the bonnet. The driver finds that normal.",
    price: 0,
    cup: "galaxy",
  },
  {
    id: "coupe-mystere",
    name: "Boule de gomme",
    nameEn: "Whodunnit",
    description: "Des questions, des serrures, et pas la moindre réponse.",
    descriptionEn: "Questions, keyholes, and not a single answer.",
    price: 0,
    cup: "mystery",
  },
  // ---- chez un seul marchand ----
  {
    id: "zone-ville-metro",
    name: "Plan de métro",
    nameEn: "Metro Map",
    description:
      "Six lignes, dix-sept stations, aucune correspondance logique.",
    descriptionEn: "Six lines, seventeen stations, not one sensible change.",
    price: 450,
    zone: "ville",
  },
  {
    id: "zone-campagne-vichy",
    name: "Nappe de pique-nique",
    nameEn: "Picnic Cloth",
    description:
      "Des carreaux rouges et trois marguerites. Fourmis non fournies.",
    descriptionEn: "Red checks and a few daisies. Ants not included.",
    price: 250,
    zone: "campagne",
  },
  {
    id: "zone-sakura-koi",
    name: "Carpe koï",
    nameEn: "Koi Carp",
    description:
      "Blanche, orange et noire, comme celles du bassin des lanternes.",
    descriptionEn: "White, orange and black, like those in the lantern pond.",
    price: 450,
    zone: "sakura",
  },
  {
    id: "zone-bambou-panda",
    name: "Pandas",
    nameEn: "Pandas",
    description: "Ils te regardent. Ils mangeraient bien quelque chose.",
    descriptionEn: "They are watching you. They could do with a snack.",
    price: 600,
    zone: "bambou",
  },
  {
    id: "zone-nord-tricot",
    name: "Pull de grand-mère",
    nameEn: "Grandma's Jumper",
    description: "Tricoté maille par maille. Gratte un peu dans les virages.",
    descriptionEn: "Knitted stitch by stitch. A bit itchy in the corners.",
    price: 400,
    zone: "nord",
  },
  {
    id: "zone-toundra-aurore",
    name: "Aurore boréale",
    nameEn: "Northern Lights",
    description:
      "Des rubans verts et violets sur la nuit. Silence, on regarde.",
    descriptionEn: "Green and violet ribbons on the night. Hush now, and look.",
    price: 700,
    zone: "toundra",
  },
  {
    id: "zone-montagne-fromage",
    name: "Tomme d'alpage",
    nameEn: "Alpine Cheese",
    description: "Affinée douze mois en grotte. Les trous sont garantis.",
    descriptionEn: "Aged twelve months in a cave. Holes guaranteed.",
    price: 300,
    zone: "montagne",
  },
  {
    id: "zone-volcan-obsidienne",
    name: "Éclats d'obsidienne",
    nameEn: "Obsidian Shards",
    description: "Du verre noir du cratère, et le feu qui se reflète dedans.",
    descriptionEn: "Black glass from the crater, with the fire caught inside.",
    price: 600,
    zone: "volcan",
  },
  {
    id: "zone-basalte-vitrail",
    name: "Vitrail du phare",
    nameEn: "Lighthouse Glass",
    description: "Les carreaux de l'ancienne lanterne, resserrés au plomb.",
    descriptionEn: "Panes from the old lantern room, leaded back together.",
    price: 500,
    zone: "basalte",
  },
  {
    id: "zone-gres-ecailles",
    name: "Dragon de jade",
    nameEn: "Jade Dragon",
    description: "Une écaille par nuage traversé, une crête d'or sur l'échine.",
    descriptionEn: "One scale per cloud crossed, a golden crest down the back.",
    price: 650,
    zone: "gres",
  },
  {
    id: "zone-desert-tapis",
    name: "Tapis du souk",
    nameEn: "Souk Rug",
    description: "Noué main. Le marchand jure qu'il volait, avant.",
    descriptionEn: "Hand-knotted. The seller swears it used to fly.",
    price: 550,
    zone: "desert",
  },
  {
    id: "zone-sud-chantier",
    name: "Engin de chantier",
    nameEn: "Heavy Plant",
    description: "Jaune, noir et rivets. Casque conseillé autour du kart.",
    descriptionEn: "Yellow, black and rivets. Hard hats advised nearby.",
    price: 350,
    zone: "sud",
  },
  {
    id: "zone-cote-mariniere",
    name: "Marinière",
    nameEn: "Sailor Stripes",
    description:
      "Des rayures et une ancre. Le mal de mer passe au bout d'un tour.",
    descriptionEn: "Stripes and an anchor. Seasickness fades after a lap.",
    price: 300,
    zone: "cote",
  },
  {
    id: "zone-ciel-aube",
    name: "Lever de soleil",
    nameEn: "Sunrise",
    description:
      "Des nuages roses et un soleil sur le capot. Se peint très tôt, en bâillant.",
    descriptionEn:
      "Pink clouds and a sun on the bonnet. Best painted early, while yawning.",
    price: 700,
    zone: "ciel",
  },
];

export function paintById(id: string | null | undefined): Paint | undefined {
  return id ? PAINTS.find((paint) => paint.id === id) : undefined;
}

/** Elle se gagne, sans jamais se vendre */
export function isPrize(paint: Paint): boolean {
  return !!(
    paint.champion ||
    paint.quest ||
    paint.cup ||
    paint.fair ||
    paint.crater
  );
}

/** La peinture de cette coupe (null : pas encore) */
export function paintOfCup(cup: string): Paint | null {
  return PAINTS.find((paint) => paint.cup === cup) ?? null;
}

/** Sa vignette (128 px, le capot vu du dessus) ; relative : le jeu vit sous un chemin */
export function paintThumb({ id }: Paint): string {
  return `assets/img/paints/thumbs/${id}.webp`;
}
