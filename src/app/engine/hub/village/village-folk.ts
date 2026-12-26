import type { VillagerLook } from "../hub-props";

/**
 * Les habitants du village de départ (le 1er village où l'on arrive après le tunnel
 * du prélude), en données à la main comme les donneurs des défis : l'île n'est pas
 * régénérée. Le modèle de Vieux Brumaire (hub-props.ts villagerModel) à d'autres
 * couleurs, à l'échelle réaliste (un adulte ≈ 1,3 kart de haut).
 *
 * - les FIXES (`walk` absent) : le crieur, le garagiste, la marchande, le guide de
 *   l'école, la jardinière, le puisatier ; leur ombre au sol (hub-shadows.ts setFixed),
 *   un petit geste (`gesture`) ;
 * - les PROMENEURS (`walk`) : une boucle fermée sur la place, parcourue à pied (pas
 *   d'ombre fixe).
 *
 * Tous ont une bulle (hub-talk.ts), en français et en anglais, qui oriente le nouveau
 * joueur : l'école au sud, les relais, les sceaux, les défis des PNJ.
 * Points contrôlés sur les données de l'île : tools/challenges/plan-village.ts.
 */

/** Le geste d'un habitant fixe (une image : hub-village.ts) */
export type FolkGesture =
  /** Debout, il se balance un peu d'un pied sur l'autre */
  | "idle"
  /** Le crieur : il se dresse et se tourne d'un côté puis de l'autre */
  | "call"
  /** Penché sur son ouvrage (la jardinière, le puisatier) */
  | "work";

export interface VillageFolk {
  id: string;
  name: string;
  /** (absent : son nom français) */
  nameEn?: string;
  /** Ses pieds (px de la carte) */
  x: number;
  y: number;
  /** Sa hauteur, quand il n'est pas sur le sol de l'île (le vaisseau, la station) */
  h?: number;
  /** Son cap (degrés du kart : 0 vers le sud, 90 vers l'est) */
  rotation: number;
  /** Px par unité du modèle (VILLAGER.top unités de haut) */
  scale: number;
  look: VillagerLook;
  gesture: FolkGesture;
  /** Une boucle à pied (px de la carte, fermée), sa vitesse (px/s) : un promeneur */
  walk?: { path: readonly (readonly [number, number])[]; speed: number };
  lines: readonly string[];
  /** (absentes : ses répliques françaises) */
  linesEn?: readonly string[];
}

/** Un adulte : ~7 px de haut (3,5 px le mètre : tools/hub/world_scale.py), un enfant */
export const ADULT = 0.74;
export const CHILD = 0.5;

/** Clémence, au garage : près d'elle, la boutique des véhicules (hub-page) */
export const GARAGE_KEEPER = "village-mechanic";

export const VILLAGE_FOLK: readonly VillageFolk[] = [
  {
    id: "village-crier",
    name: "Gaspard le crieur",
    nameEn: "Gaspard the crier",
    x: 10_950,
    y: 11_572,
    rotation: 290,
    scale: ADULT,
    look: {
      tunic: "#c0392b",
      tunicDark: "#8e2a20",
      hat: "#1d2a44",
      hatDark: "#c9a23a",
    },
    gesture: "call",
    lines: [
      "Oyez, oyez ! Nouveau venu ? L'école des armes a ouvert, juste au sud du village !",
      "Oyez ! Des relais de cristal dans chaque zone : le bronze à ses 3 défis l'allume, puis voyage d'un relais à l'autre !",
      "Oyez ! Des habitants de toute l'île te lancent des défis : duels, poursuites, livraisons…",
      "Oyez ! Chaque médaille rapporte des sceaux : ils ouvrent les grandes étapes de l'aventure !",
      "Oyez ! On dit qu'un boss se réveille dans une zone dont les 3 défis ont le bronze…",
    ],
    linesEn: [
      "Hear ye, hear ye! New here? The weapons school has opened, just south of the village!",
      "Hear ye! A crystal relay in every zone: bronze on its 3 challenges lights it, then travel from relay to relay!",
      "Hear ye! Folks all over the island have challenges for you: duels, chases, deliveries…",
      "Hear ye! Every medal earns seals: they open the great steps of the adventure!",
      "Hear ye! They say a boss wakes up in a zone once its 3 challenges have bronze…",
    ],
  },
  {
    id: GARAGE_KEEPER,
    name: "Clémence la garagiste",
    nameEn: "Clémence the mechanic",
    x: 11_090,
    y: 11_700,
    rotation: 320,
    scale: ADULT,
    look: {
      tunic: "#2f5d8a",
      tunicDark: "#22445f",
      hat: "#e67e22",
      hatDark: "#22445f",
    },
    gesture: "idle",
    lines: [
      "Le garage est ouvert ! La Kaminari, la Tsubame et la monoplace n'attendent que tes pièces.",
      "Des pièces ? Gagne des courses, des médailles aux défis, et bats les boss !",
      "La moto néon, le tracteur, la carpe volante ? Ils ne s'achètent pas : on les gagne contre des boss.",
      "Un rover martien et un traîneau de Noël ? Ça se mérite : regarde à la boutique ce qu'il faut réussir.",
    ],
    linesEn: [
      "The garage is open! The Kaminari, the Tsubame and the single-seater are waiting for your coins.",
      "Coins? Win races, win medals in challenges, and beat the bosses!",
      "The neon bike, the tractor, the flying carp? Not for sale: you win them from bosses.",
      "A Mars rover and Santa's sleigh? You have to earn them: the shop tells you how.",
    ],
  },
  {
    id: "village-tailor",
    name: "Paillette la marchande",
    nameEn: "Paillette the merchant",
    x: 10_690,
    y: 11_705,
    rotation: 40,
    scale: ADULT,
    look: {
      tunic: "#9b59b6",
      tunicDark: "#6c3483",
      hat: "#f5b7d2",
      hatDark: "#6c3483",
    },
    gesture: "idle",
    lines: [
      "Casques, foulards, autocollants… Ma boutique à moi ouvre bientôt ! Pour un véhicule, va voir Clémence, au garage.",
      "Mes étoffes arrivent par bateau. Reviens bientôt, mon petit !",
    ],
    linesEn: [
      "Helmets, scarves, stickers… My own shop opens soon! For a vehicle, see Clémence at the garage.",
      "My fabrics come by boat. Come back soon, dear!",
    ],
  },
  {
    id: "village-guide",
    name: "Firmin le cantonnier",
    nameEn: "Firmin the roadman",
    x: 10_898,
    y: 12_158,
    rotation: 180,
    scale: ADULT,
    look: {
      tunic: "#7f8c3a",
      tunicDark: "#5b6629",
      hat: "#d4ac0d",
      hatDark: "#5b6629",
    },
    gesture: "idle",
    lines: [
      "L'école des armes ? Tout droit au sud, derrière moi : le stand aux piquets rouges et blancs.",
      "Commandante Mirabelle fait passer les permis : débutant, majeur, maître. Chaque permis rend ton arme plus forte.",
      "Ton permis missile du prélude compte déjà : passe le majeur !",
    ],
    linesEn: [
      "The weapons school? Straight south, behind me: the range with red and white posts.",
      "Commander Mirabelle runs the licences: beginner, major, master. Each one makes your weapon stronger.",
      "Your missile licence from the prelude already counts: go for the major!",
    ],
  },
  {
    id: "village-gardener",
    name: "Mémé Capucine",
    nameEn: "Granny Capucine",
    x: 10_915,
    y: 11_990,
    rotation: 90,
    scale: ADULT,
    look: {
      tunic: "#d35400",
      tunicDark: "#a04000",
      hat: "#f4d03f",
      hatDark: "#a04000",
    },
    gesture: "work",
    lines: [
      "Mes choux poussent bien cette année ! Les relais, eux, s'allument quand une zone a ses 3 défis en bronze.",
      "Un relais allumé, et hop : tu voyages depuis le menu Progression. Pratique pour mes vieilles jambes !",
    ],
    linesEn: [
      "My cabbages are doing well this year! The relays light up once a zone's 3 challenges have bronze.",
      "A lit relay, and off you go: travel from the Challenges tab. Handy for my old legs!",
    ],
  },
  {
    id: "village-well",
    name: "Lucien le puisatier",
    nameEn: "Lucien the well-keeper",
    x: 11_226,
    y: 11_634,
    rotation: 315,
    scale: ADULT,
    look: {
      tunic: "#5d6d7e",
      tunicDark: "#3e4a56",
      hat: "#a04000",
      hatDark: "#3e4a56",
    },
    gesture: "work",
    lines: [
      "Ouf, ce seau est lourd ! Tu viens de la petite île du sud ? Par le tunnel sous la mer ?",
      "Vieux Brumaire, au nord, prédit la météo. Il en sait long sur les animaux rares, aussi.",
    ],
    linesEn: [
      "Phew, this bucket is heavy! You came from the little southern island? Through the tunnel under the sea?",
      "Old Brumaire, up north, forecasts the weather. He knows a lot about rare animals, too.",
    ],
  },
  {
    id: "village-walker-1",
    name: "Odette",
    nameEn: "Odette",
    x: 10_780,
    y: 11_600,
    rotation: 90,
    scale: ADULT,
    look: {
      tunic: "#1abc9c",
      tunicDark: "#148f77",
      hat: "#fdfefe",
      hatDark: "#148f77",
    },
    gesture: "idle",
    walk: {
      path: [
        [10_780, 11_600],
        [10_880, 11_640],
        [11_000, 11_620],
        [11_040, 11_560],
        [10_980, 11_520],
        [10_840, 11_530],
      ],
      speed: 11,
    },
    lines: [
      "Belle journée pour une balade ! Tu as vu l'école des armes, au sud ?",
      "Il paraît que les champions des zones adorent les duels…",
    ],
    linesEn: [
      "Lovely day for a stroll! Have you seen the weapons school, down south?",
      "They say the zone champions love a good duel…",
    ],
  },
  {
    id: "village-walker-2",
    name: "Anatole",
    nameEn: "Anatole",
    x: 11_150,
    y: 11_420,
    rotation: 0,
    scale: ADULT,
    look: {
      tunic: "#795548",
      tunicDark: "#5d4037",
      hat: "#27ae60",
      hatDark: "#5d4037",
    },
    gesture: "idle",
    walk: {
      path: [
        [11_150, 11_420],
        [11_160, 11_500],
        [11_120, 11_600],
        [11_050, 11_640],
        [11_030, 11_560],
        [11_080, 11_460],
      ],
      speed: 9,
    },
    lines: [
      "Je fais le tour de la place, comme chaque matin. Et toi, tu fais le tour de l'île ?",
      "Ma cousine habite près d'un relais. Elle dit que le cristal brille quand on l'a mérité.",
    ],
    linesEn: [
      "I walk round the square, like every morning. And you, going round the island?",
      "My cousin lives near a relay. She says its crystal glows once you've earned it.",
    ],
  },
  {
    id: "village-child",
    name: "Petit Jules",
    nameEn: "Little Jules",
    x: 10_860,
    y: 11_580,
    rotation: 0,
    scale: CHILD,
    look: {
      tunic: "#f1c40f",
      tunicDark: "#b7950b",
      hat: "#e74c3c",
      hatDark: "#b7950b",
    },
    gesture: "idle",
    walk: {
      path: [
        [10_860, 11_580],
        [10_930, 11_600],
        [10_960, 11_660],
        [10_900, 11_690],
        [10_830, 11_650],
      ],
      speed: 22,
    },
    lines: [
      "Vroum vroum ! Plus tard, j'aurai mon permis maître du shuriken !",
      "Tu sais faire des mini-turbos rouges ? Moi je m'entraîne dans ma tête !",
    ],
    linesEn: [
      "Vroom vroom! When I grow up I'll get my shuriken master licence!",
      "Can you do red mini-turbos? I practise in my head!",
    ],
  },
];

/** Une boucle à pied : sa longueur (px) */
export function loopLength(path: readonly (readonly [number, number])[]) {
  let length = 0;
  for (let k = 0; k < path.length; k++) {
    const [ax, ay] = path[k];
    const [bx, by] = path[(k + 1) % path.length];
    length += Math.hypot(bx - ax, by - ay);
  }
  return length;
}

/**
 * Le point d'une boucle à `distance` px de son début (prise en boucle) et son cap
 * (degrés du kart, vers le point suivant)
 */
export function alongLoop(
  path: readonly (readonly [number, number])[],
  distance: number,
  out: { x: number; y: number; rotation: number }
): { x: number; y: number; rotation: number } {
  const total = loopLength(path);
  let d = ((distance % total) + total) % total;
  for (let k = 0; k < path.length; k++) {
    const [ax, ay] = path[k];
    const [bx, by] = path[(k + 1) % path.length];
    const seg = Math.hypot(bx - ax, by - ay);
    if (d <= seg || k === path.length - 1) {
      const t = seg > 0 ? Math.min(1, d / seg) : 0;
      out.x = ax + (bx - ax) * t;
      out.y = ay + (by - ay) * t;
      out.rotation =
        ((((Math.atan2(bx - ax, by - ay) * 180) / Math.PI) % 360) + 360) % 360;
      return out;
    }
    d -= seg;
  }
  return out;
}
