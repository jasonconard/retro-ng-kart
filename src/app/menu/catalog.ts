import { Difficulty, GameMode } from "../engine/models/rules";
import { DriverStats } from "../engine/models/driverStats";

/**
 * Content of the menus. What the engine can't play yet is marked `available: false`
 * (placeholders: new circuits, arenas, challenges...), to be completed later.
 */

const IMG = "assets/img/menu/";

export type StatKey = keyof Omit<DriverStats, "width">;

/** Stats shown in the menus, in this order */
export const STATS: { key: StatKey; label: string; short: string }[] = [
  { key: "speed", label: "Vitesse", short: "Vitesse" },
  { key: "acceleration", label: "Accélération", short: "Accél." },
  { key: "weight", label: "Poids", short: "Poids" },
  { key: "handling", label: "Maniabilité", short: "Maniab." },
  { key: "traction", label: "Adhérence", short: "Adhérence" },
  { key: "luck", label: "Chance", short: "Chance" },
];

/** Stat bonuses (+) and penalties (-) of a garage part */
export type StatDeltas = Partial<Record<StatKey, number>>;

export interface ModeInfo {
  mode: GameMode;
  index: string;
  label: string;
  description: string;
  icon: string;
  /** First page of the mode */
  link: string[];
  /** Steps shown in the top bar */
  steps: string[];
}

export const MODES: ModeInfo[] = [
  {
    mode: GameMode.race,
    index: "01",
    label: "Course",
    description: "8 pilotes, 3 tours, un seul vainqueur.",
    icon: "flag",
    link: ["/pilote", GameMode.race],
    steps: ["Pilote", "Garage", "Circuit"],
  },
  {
    mode: GameMode.sandbox,
    index: "02",
    label: "Sandbox",
    description: "Roule librement, sans chrono ni adversaire.",
    icon: "map",
    link: ["/pilote", GameMode.sandbox],
    steps: ["Pilote", "Garage", "Circuit"],
  },
  {
    mode: GameMode.challenge,
    index: "03",
    label: "Défi",
    description: "4 mondes, 8 défis et un boss par monde.",
    icon: "trophy",
    link: ["/defis"],
    steps: ["Monde", "Défi"],
  },
  {
    mode: GameMode.arena,
    index: "04",
    label: "Arène",
    description: "Ballons, objets et coups bas : dernier debout.",
    icon: "swords",
    link: ["/pilote", GameMode.arena],
    steps: ["Pilote", "Garage", "Arène"],
  },
];

export function modeInfo(mode: GameMode): ModeInfo {
  return MODES.find((info) => info.mode === mode) ?? MODES[0];
}

// ---- Circuits and arenas ----

export interface Place {
  id: string;
  name: string;
  meta: string;
  image: string;
  /** Can be played (else: placeholder, "Bientôt") */
  available: boolean;
}

export interface CircuitInfo extends Place {
  cup: string;
  tags: { icon: string; label: string }[];
  laps: number;
  length: string;
}

export const CIRCUITS: CircuitInfo[] = [
  {
    id: "city",
    name: "Retro City",
    meta: "Nuit · Pluie · 3 tours",
    image: IMG + "track-city.jpg",
    available: true,
    cup: "Coupe Néon · Circuit 1",
    tags: [
      { icon: "moon", label: "Nuit" },
      { icon: "rain", label: "Pluie" },
      { icon: "waves", label: "Eau" },
    ],
    laps: 3,
    length: "2,4 km",
  },
  {
    id: "harbour",
    name: "Neon Harbour",
    meta: "Docks · Bruine · 3 tours",
    image: IMG + "track-harbour.jpg",
    available: true,
    cup: "Coupe Néon · Circuit 2",
    tags: [
      { icon: "moon", label: "Nuit" },
      { icon: "rain", label: "Bruine" },
      { icon: "waves", label: "Pontons" },
    ],
    laps: 3,
    length: "2,8 km",
  },
  {
    id: "frost",
    name: "Frost Peak",
    meta: "Neige · Verglas · 3 tours",
    image: IMG + "world-frost.jpg",
    available: false,
    cup: "Coupe Néon · Circuit 3",
    tags: [{ icon: "snow", label: "Neige" }],
    laps: 3,
    length: "—",
  },
  {
    id: "lava",
    name: "Lava Works",
    meta: "Fonderie · Chaleur · 3 tours",
    image: IMG + "world-lava.jpg",
    available: false,
    cup: "Coupe Néon · Circuit 4",
    tags: [{ icon: "flame", label: "Lave" }],
    laps: 3,
    length: "—",
  },
];

export const ARENAS: Place[] = [
  {
    id: "rooftop",
    name: "Toit Néon",
    meta: "Parking · Nuit · 8 joueurs",
    image: IMG + "arena-parking.jpg",
    available: false,
  },
  {
    id: "dojo",
    name: "Dojo Sakura",
    meta: "Cour · Lanternes · 6 joueurs",
    image: IMG + "arena-dojo.jpg",
    available: false,
  },
  {
    id: "ice",
    name: "Patinoire Glacier",
    meta: "Glace · Glissant · 8 joueurs",
    image: IMG + "arena-ice.jpg",
    available: false,
  },
  {
    id: "crater",
    name: "Cratère",
    meta: "Désert · Rampes · 8 joueurs",
    image: IMG + "arena-crater.jpg",
    available: false,
  },
];

// ---- Engine class (race mode) ----

export interface DifficultyInfo {
  id: string;
  label: string;
  name: string;
  /** 1 to 4: bars of the gauge */
  level: number;
  value: Difficulty;
}

export const DIFFICULTIES: DifficultyInfo[] = [
  {
    id: "cc50",
    label: "50cc",
    name: "Balade",
    level: 1,
    value: Difficulty.cc50,
  },
  {
    id: "cc100",
    label: "100cc",
    name: "Urbain",
    level: 2,
    value: Difficulty.cc100,
  },
  {
    id: "cc150",
    label: "150cc",
    name: "Turbo",
    level: 3,
    value: Difficulty.cc150,
  },
  {
    id: "cc200",
    label: "200cc",
    name: "Nitro",
    level: 4,
    value: Difficulty.cc200,
  },
];

// ---- Free settings (sandbox, arena) ----

export interface Setting {
  id: string;
  label: string;
  options: string[];
}

/** Sandbox settings: not applied by the engine yet (placeholders) */
export const SANDBOX_SETTINGS: Setting[] = [
  { id: "time", label: "Heure", options: ["Jour", "Nuit"] },
  { id: "weather", label: "Météo", options: ["Sec", "Pluie"] },
  { id: "rivals", label: "Adversaires", options: ["Aucun", "Fantôme"] },
  { id: "items", label: "Objets", options: ["Off", "On"] },
];

export const ARENA_SETTINGS: Setting[] = [
  { id: "balloons", label: "Ballons", options: ["3", "5"] },
  { id: "duration", label: "Durée", options: ["3 min", "5 min"] },
  { id: "teams", label: "Équipes", options: ["Solo", "Duo"] },
  { id: "items", label: "Objets", options: ["Normaux", "Fous"] },
];

// ---- Challenges ----

export interface ChallengeInfo {
  id: string;
  name: string;
  goal: string;
  /** What gives 1, 2 and 3 stars */
  criteria: [string, string, string];
}

export interface WorldInfo {
  id: string;
  index: number;
  name: string;
  image: string;
  available: boolean;
  challenges: ChallengeInfo[];
  boss: { name: string; goal: string; driverId: string };
}

function placeholderChallenges(world: string): ChallengeInfo[] {
  return Array.from({ length: 8 }, (_, i) => ({
    id: `${world}-${i + 1}`,
    name: `Défi ${i + 1}`,
    goal: "À venir",
    criteria: ["À venir", "À venir", "À venir"],
  }));
}

export const WORLDS: WorldInfo[] = [
  {
    id: "city",
    index: 1,
    name: "Retro City",
    image: IMG + "track-city.jpg",
    available: true,
    challenges: [
      {
        id: "city-1",
        name: "Premier tour",
        goal: "Finis 1 tour de Retro City",
        criteria: [
          "Finir le tour",
          "… en moins de 0:40",
          "… sans toucher un mur",
        ],
      },
      {
        id: "city-2",
        name: "Contre-la-montre",
        goal: "3 tours en moins de 3:40",
        criteria: ["Moins de 3:40", "Moins de 3:20", "Moins de 3:00"],
      },
      {
        id: "city-3",
        name: "Dérapages",
        goal: "Enchaîne 10 mini-turbos",
        criteria: ["10 mini-turbos", "15 mini-turbos", "20 mini-turbos"],
      },
      {
        id: "city-4",
        name: "Slalom néon",
        goal: "Passe les 12 portes roses",
        criteria: ["8 portes", "10 portes", "12 portes"],
      },
      {
        id: "city-5",
        name: "Pas une goutte",
        goal: "2 tours sans tomber à l'eau",
        criteria: [
          "Finir sans tomber",
          "… en moins de 1:05",
          "… sans toucher un mur",
        ],
      },
      {
        id: "city-6",
        name: "Rattrapage",
        goal: "Pars dernier, finis 3ᵉ",
        criteria: ["Finir 3ᵉ", "Finir 2ᵉ", "Gagner"],
      },
      {
        id: "city-7",
        name: "Collecteur",
        goal: "Ramasse 30 pièces en 2 tours",
        criteria: ["20 pièces", "25 pièces", "30 pièces"],
      },
      {
        id: "city-8",
        name: "Course sous l'orage",
        goal: "Gagne sous une pluie battante",
        criteria: ["Finir 3ᵉ", "Finir 2ᵉ", "Gagner"],
      },
    ],
    boss: {
      name: "Duel : Dark Bald",
      goal: "Bats-le en tête-à-tête sur 3 tours",
      driverId: "dark-bald",
    },
  },
  {
    id: "harbour",
    index: 2,
    name: "Neon Harbour",
    image: IMG + "world-harbour.jpg",
    available: false,
    challenges: placeholderChallenges("harbour"),
    boss: { name: "Duel : Loki", goal: "À venir", driverId: "loki" },
  },
  {
    id: "frost",
    index: 3,
    name: "Frost Peak",
    image: IMG + "world-frost.jpg",
    available: false,
    challenges: placeholderChallenges("frost"),
    boss: { name: "Duel : Luna Star", goal: "À venir", driverId: "luna-star" },
  },
  {
    id: "lava",
    index: 4,
    name: "Lava Works",
    image: IMG + "world-lava.jpg",
    available: false,
    challenges: placeholderChallenges("lava"),
    boss: {
      name: "Duel : Rex Rumble",
      goal: "À venir",
      driverId: "rex-rumble",
    },
  },
];

/** Challenges to succeed in a world to face its boss */
export const BOSS_REQUIRED = 6;

// ---- Garage ----

export interface GaragePart {
  id: string;
  name: string;
  icon: string;
  description: string;
  deltas: StatDeltas;
  /** How to unlock it (locked when set, except in the sandbox) */
  unlock?: string;
}

export interface Livery {
  id: string;
  name: string;
  /** The two colors of the swatch, null: the driver's own */
  colors: [string, string] | null;
  /** CSS filter chain: the garage's preview, and the kart in the race (engine/livery) */
  filter: string;
  unlock?: string;
}

export const LIVERIES: Livery[] = [
  { id: "original", name: "D'origine", colors: null, filter: "none" },
  {
    id: "neon",
    name: "Néon",
    colors: ["#FF4FA0", "#2A1640"],
    filter: "hue-rotate(290deg) saturate(1.5)",
  },
  {
    id: "glacier",
    name: "Glacier",
    colors: ["#7FD3FF", "#F5F2FA"],
    filter: "hue-rotate(170deg) saturate(1.2) brightness(1.1)",
  },
  {
    id: "ember",
    name: "Brasier",
    colors: ["#FF7A1A", "#2B0E08"],
    filter: "hue-rotate(-25deg) saturate(1.8)",
  },
  {
    id: "gold",
    name: "Or",
    colors: ["#FFC83D", "#6B4A00"],
    filter: "sepia(0.8) saturate(2.4) brightness(1.1)",
    unlock: "Termine tous les défis de Retro City",
  },
];

export const NO_PART: GaragePart = {
  id: "none",
  name: "Aucun",
  icon: "circle-off",
  description: "Le kart tel qu'il sort de l'usine",
  deltas: {},
};

/** Rear gadgets (race and sandbox) */
export const KART_GADGETS: GaragePart[] = [
  NO_PART,
  {
    id: "wing",
    name: "Aileron",
    icon: "wind",
    description: "Tient mieux en dérapage",
    deltas: { handling: 1, speed: -1 },
  },
  {
    id: "jet",
    name: "Réacteur",
    icon: "flame",
    description: "Mini-turbos plus longs",
    deltas: { acceleration: 1, traction: -1 },
  },
  {
    id: "anchor",
    name: "Ancre",
    icon: "anchor",
    description: "Ne se fait plus pousser",
    deltas: { weight: 2, acceleration: -1 },
  },
  {
    id: "umbrella",
    name: "Parapluie",
    icon: "umbrella",
    description: "Ignore la glisse sous la pluie",
    deltas: { traction: 1, handling: -1 },
    unlock: "3 étoiles au défi « Pas une goutte »",
  },
];

/** Combat gadgets (arena) */
export const COMBAT_GADGETS: GaragePart[] = [
  NO_PART,
  {
    id: "bumper",
    name: "Pare-chocs",
    icon: "shield",
    description: "Renvoie les karts qui te percutent",
    deltas: { weight: 2, speed: -1 },
  },
  {
    id: "magnet",
    name: "Aimant",
    icon: "magnet",
    description: "Attire les objets proches",
    deltas: { luck: 1, handling: -1 },
  },
  {
    id: "smoke",
    name: "Fumigène",
    icon: "cloud",
    description: "Nuage qui cache ta trace",
    deltas: { acceleration: 1, weight: -1 },
  },
  {
    id: "decoy",
    name: "Leurre",
    icon: "ghost",
    description: "Un faux kart qui attire les tirs",
    deltas: { luck: 1, traction: -1 },
    unlock: "Gagne 5 combats en arène",
  },
];

export const TYRES: GaragePart[] = [
  {
    id: "standard",
    name: "Standard",
    icon: "circle-dot",
    description: "Polyvalents, sans surprise",
    deltas: {},
  },
  {
    id: "slicks",
    name: "Slicks",
    icon: "gauge",
    description: "Rapides sur le sec",
    deltas: { speed: 1, traction: -1 },
  },
  {
    id: "rain",
    name: "Pluie",
    icon: "rain",
    description: "Accrochent sur le mouillé",
    deltas: { traction: 1, speed: -1 },
  },
  {
    id: "offroad",
    name: "Tout-terrain",
    icon: "mountain",
    description: "À l'aise hors piste",
    deltas: { handling: 1, acceleration: -1 },
  },
];

/** Each driver's passive talent (no effect yet: placeholders) */
export const TALENTS: Record<string, { name: string; description: string }> = {
  "dark-bald": {
    name: "Côté obscur",
    description: "Ralentit un peu les karts tout proches.",
  },
  loki: {
    name: "Cœur de viking",
    description: "Encaisse mieux les chocs.",
  },
  tooney: {
    name: "Rebond toon",
    description: "Repart plus vite après une chute dans l'eau.",
  },
  "hat-trick": {
    name: "Tour de passe-passe",
    description: "Garde un objet en réserve dans son chapeau.",
  },
  "turbo-tina": {
    name: "Départ canon",
    description: "Meilleur départ au feu vert.",
  },
  "captain-bolt": {
    name: "Paratonnerre",
    description: "Insensible aux éclairs.",
  },
  "nonna-nitro": {
    name: "Recette secrète",
    description: "Les objets de soin durent plus longtemps.",
  },
  "rex-rumble": {
    name: "Rugissement",
    description: "Écarte les karts légers.",
  },
  "ninja-drift": { name: "Ombre", description: "Mini-turbos plus rapides." },
  "chef-pepper": {
    name: "Piment",
    description: "Boost plus long après un objet.",
  },
  "luna-star": { name: "Étoile filante", description: "Plus rapide la nuit." },
  "punk-fox": {
    name: "Riff",
    description: "Récupère plus vite après un tête-à-queue.",
  },
};

export interface GarageTab {
  id: "livery" | "gadget" | "tyres" | "talent";
  label: string;
  icon: string;
}

export const GARAGE_TABS: GarageTab[] = [
  { id: "livery", label: "Livrée", icon: "brush" },
  { id: "gadget", label: "Gadget", icon: "wind" },
  { id: "tyres", label: "Pneus", icon: "circle-dot" },
  { id: "talent", label: "Talent", icon: "sparkles" },
];
