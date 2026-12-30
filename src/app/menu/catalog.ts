import type { CarnetRegionId } from "../engine/hub/carnet/carnet-catalog";
import { ArenaGame, Difficulty } from "../engine/models/rules";
import { ChallengeRules, Criterion } from "../engine/models/challenge";
import { CircuitWeather } from "../engine/models/circuit";
import { DriverStats } from "../engine/models/driverStats";
import {
  PARKING,
  YARD,
  PARK,
  PONDS,
  RING,
  STREETS,
  ZoneLayout,
} from "./challenge-zones";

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

/** A circuit built by tools/build_circuits.py (its picture: a shot in the game) */
function circuit(
  id: string,
  name: string,
  meta: string,
  cup: string,
  tags: { icon: string; label: string }[]
): CircuitInfo {
  return {
    id,
    name,
    meta,
    image: IMG + `track-${id}.jpg`,
    available: true,
    cup,
    tags,
    laps: 3,
    length: "—",
  };
}

export const CIRCUITS: CircuitInfo[] = [
  {
    id: "city",
    name: "Retro City",
    meta: "Avenues · Central Park · Néons · 3 tours",
    image: IMG + "track-city.jpg",
    available: true,
    cup: "Coupe Néon · Circuit 1",
    tags: [
      { icon: "moon", label: "Nuit" },
      { icon: "rain", label: "Pluie" },
      { icon: "map", label: "Parc" },
    ],
    laps: 3,
    length: "—",
  },
  {
    id: "harbour",
    name: "Neon Harbour",
    meta: "Pont · Conteneurs · 3 tours",
    image: IMG + "track-harbour.jpg",
    available: true,
    cup: "Coupe Néon · Circuit 2",
    tags: [
      { icon: "moon", label: "Nuit" },
      { icon: "rain", label: "Bruine" },
      { icon: "waves", label: "Pont" },
    ],
    laps: 3,
    length: "3,1 km",
  },
  {
    id: "alien-ship",
    name: "Vaisseau alien",
    meta: "Générateur · 3 étages · 2 tours",
    image: IMG + "track-alien-ship.jpg",
    available: true,
    cup: "Coupe Galaxie · Circuit 3",
    tags: [
      { icon: "zap", label: "Pièges" },
      { icon: "ghost", label: "Glauque" },
      { icon: "circle-off", label: "Gouffre" },
    ],
    laps: 2,
    length: "4,6 km",
  },
  circuit(
    "frost-peak",
    "Frost Peak",
    "Descente · Tunnels · 3 tours",
    "Coupe Néon · Circuit 3",
    [
      { icon: "snow", label: "Verglas" },
      { icon: "mountain", label: "Descente" },
    ]
  ),
  // (in the volcano's crater: a long lap, two of them)
  {
    ...circuit(
      "lava-works",
      "Lava Works",
      "Fonderie · Lave · 2 tours",
      "Coupe Néon · Circuit 4",
      [
        { icon: "flame", label: "Lave" },
        { icon: "moon", label: "Nuit" },
      ]
    ),
    laps: 2,
  },
  circuit(
    "tina",
    "Circuit Tina",
    "Grand circuit · Anti-gravité · 3 tours",
    "Coupe Prestige · Circuit 1",
    [{ icon: "flag", label: "Classique" }]
  ),
  circuit(
    "urban-tour",
    "Visite Urbaine",
    "Boulevards · Galerie · Restaurant · 3 tours",
    "Coupe Prestige · Circuit 2",
    [
      { icon: "map", label: "Ville" },
      { icon: "flame", label: "Cuisine" },
    ]
  ),
  circuit(
    "illusions",
    "Route des illusions",
    "Faux murs · Fausses routes · 3 tours",
    "Hors coupe",
    [
      { icon: "sparkles", label: "Illusions" },
      { icon: "circle-off", label: "Vide" },
    ]
  ),
  // (dans le palais agrandi et son jardin à la française, couru là où il est : ses
  // records et sa coupe gardés sous son id ; tools/hub/gala_palace.py)
  circuit(
    "gala",
    "Soirée de Gala",
    "Salle de bal · Banquet · Jardin · 3 tours",
    "Coupe Prestige · Circuit 3",
    [
      { icon: "sparkles", label: "Lustres" },
      { icon: "moon", label: "Nuit" },
    ]
  ),
  // (le Grand Prix Riviera : un circuit nouveau, couru sur l'île seulement, dans la baie
  // entre Neon Harbour et Retro City ; tools/hub/riviera.py)
  {
    ...circuit(
      "riviera",
      "Grand Prix Riviera",
      "Port · Corniche · Grand saut · 3 tours",
      "Coupe Prestige · Circuit 4",
      [
        { icon: "waves", label: "Port" },
        { icon: "mountain", label: "Corniche" },
      ]
    ),
    length: "4,9 km",
  },
  // (la Forêt des Champignons : un circuit nouveau, couru dans l'île au sud-est de la
  // forêt de champignons lumineux ; pas encore dans une coupe (les quatre sont
  // pleines) ; tools/hub/mushroom_forest.py)
  circuit(
    "mushroom-forest",
    "Forêt des Champignons",
    "Troncs creux · Rebonds · Toboggan · 3 tours",
    "Hors coupe",
    [
      { icon: "sparkles", label: "Lucioles" },
      { icon: "waves", label: "Toboggan" },
    ]
  ),
  // (la Mine de cristaux : un circuit nouveau, couru dans l'île, dans une caverne sous
  // une butte du désert de cristaux ; pas dans une coupe (les quatre sont pleines) ;
  // tools/hub/crystal_mine.py)
  circuit(
    "crystal-mine",
    "Mine de cristaux",
    "Montagnes russes · Spirale · Saut · 3 tours",
    "Hors coupe",
    [
      { icon: "gem", label: "Cristaux" },
      { icon: "mountain", label: "Sous terre" },
    ]
  ),
  circuit(
    "soup-forest",
    "Forêt Potage",
    "Légumes géants · 3 tours",
    "Coupe Sauvage · Circuit 1",
    [{ icon: "sparkles", label: "Enchantée" }]
  ),
  circuit(
    "ninja-maze",
    "Dédale Ninja",
    "Château · Étages · Pièges · 3 tours",
    "Coupe Sauvage · Circuit 2",
    [
      { icon: "swords", label: "Pièges" },
      { icon: "mountain", label: "Étages" },
    ]
  ),
  circuit(
    "volcano-jungle",
    "Jungle Volcanique",
    "Volcan · Éruptions · 3 tours",
    "Coupe Sauvage · Circuit 3",
    [
      { icon: "mountain", label: "Relief" },
      { icon: "flame", label: "Éruptions" },
    ]
  ),
  circuit(
    "valhalla",
    "Valhalla",
    "Forêt spectrale · Vide · 3 tours",
    "Coupe Sauvage · Circuit 4",
    [
      { icon: "ghost", label: "Spectral" },
      { icon: "circle-off", label: "Vide" },
    ]
  ),
  // (in the great hall north of the Mars base, raced where it lies: its records and
  // its cup kept under its id; tools/hub/robot_factory.py)
  circuit(
    "robot-factory",
    "Usine de robots",
    "Bras robotisés · Tapis · 3 tours",
    "Coupe Galaxie · Circuit 1",
    [
      { icon: "wrench", label: "Bras" },
      { icon: "zap", label: "Soudure" },
    ]
  ),
  // (dans le souterrain du labo, sous son bunker, couru là où il est : ses records et
  // sa coupe gardés sous son id ; tools/hub/toxic_lab.py)
  circuit(
    "toxic-lab",
    "Labo Toxique",
    "Puits · Poison · Paroi anti-gravité · 3 tours",
    "Coupe Galaxie · Circuit 2",
    [
      { icon: "cloud", label: "Poison" },
      { icon: "moon", label: "Souterrain" },
    ]
  ),
  circuit(
    "orbital-station",
    "Station orbitale",
    "Routes dans l'espace · 3 tours",
    "Coupe Galaxie · Circuit 4",
    [
      { icon: "star", label: "Espace" },
      { icon: "circle-off", label: "Vide" },
    ]
  ),
];

// ---- Cups ----

/** A race of a cup not built yet: its theme and the driver it belongs to */
export interface CupPlaceholder {
  id: string;
  name: string;
  /** The theme, in a few words */
  meta: string;
  /** The driver whose home it is (its colors and kart on the card) */
  driverId: string;
  icon: string;
}

export interface CupInfo {
  id: string;
  name: string;
  icon: string;
  /** The 4 races: playable circuits (CIRCUITS' ids) or placeholders */
  races: (string | CupPlaceholder)[];
}

/** Points by position at each race of a cup (8 karts) */
export const CUP_POINTS = [15, 12, 10, 8, 6, 4, 2, 1];

export const CUPS: CupInfo[] = [
  {
    id: "neon",
    name: "Coupe Néon",
    icon: "moon",
    races: ["city", "harbour", "frost-peak", "lava-works"],
  },
  {
    id: "prestige",
    name: "Coupe Prestige",
    icon: "crown",
    races: ["tina", "urban-tour", "gala", "riviera"],
  },
  {
    id: "wild",
    name: "Coupe Sauvage",
    icon: "mountain",
    races: ["soup-forest", "ninja-maze", "volcano-jungle", "valhalla"],
  },
  {
    id: "galaxy",
    name: "Coupe Galaxie",
    icon: "zap",
    races: ["robot-factory", "toxic-lab", "alien-ship", "orbital-station"],
  },
  {
    id: "mystery",
    name: "Coupe Mystère",
    icon: "gem",
    // (Cité rouage et la Cité engloutie : sur l'île seulement, hors de CIRCUITS)
    races: ["crystal-mine", "mushroom-forest", "gear-city", "sunken-city"],
  },
];

/** A race of a cup: a circuit of CIRCUITS, or a placeholder */
export function cupRace(
  race: string | CupPlaceholder
): CircuitInfo | CupPlaceholder {
  return typeof race === "string"
    ? (CIRCUITS.find((circuit) => circuit.id === race) ?? CIRCUITS[0])
    : race;
}

export function isPlayable(
  race: CircuitInfo | CupPlaceholder
): race is CircuitInfo {
  return "available" in race && race.available;
}

export const ARENAS: Place[] = [
  {
    id: "crater-arena",
    name: "Cratère",
    meta: "Désert · Mesa · Tremplins · 8 joueurs",
    image: IMG + "arena-crater.jpg",
    available: true,
  },
  {
    id: "rooftop-arena",
    name: "Toit Néon",
    meta: "Toit-terrasse · Néons · 8 joueurs",
    image: IMG + "arena-rooftop.jpg",
    available: true,
  },
  {
    id: "dojo-arena",
    name: "Dojo Sakura",
    meta: "Cour · Étang · Lanternes · 8 joueurs",
    image: IMG + "arena-dojo.jpg",
    available: true,
  },
  {
    id: "ice-arena",
    name: "Patinoire Glacier",
    meta: "Glace · Glissant · 8 joueurs",
    image: IMG + "arena-ice.jpg",
    available: true,
  },
  {
    id: "stadium-arena",
    name: "Stade de la Casse",
    meta: "Terre · Boue · Bosses · 8 joueurs",
    image: IMG + "arena-stadium.jpg",
    available: true,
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
    name: "Tranquille",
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

/** The games of the arena */
export interface ArenaGameInfo {
  id: ArenaGame;
  name: string;
  icon: string;
  /** Its rule in a few words, in full */
  short: string;
  description: string;
  /** Its settings (ids of ARENA_SETTINGS) */
  settings: string[];
  /** Item boxes in the arena */
  items: boolean;
  /** Played alone only, not with an online party yet */
  solo?: boolean;
  /** Sa cylindrée (sans elle : 100cc) */
  difficulty?: Difficulty;
  /** Its kind (the game choice's eyebrow) */
  kind: string;
  /** 3 key points of its rules: an icon, a value, what it is */
  rules: { icon: string; value: string; label: string }[];
}

export const ARENA_GAMES: ArenaGameInfo[] = [
  {
    id: "battle",
    name: "Bataille",
    icon: "heart",
    short: "Chaque objet reçu coûte un cœur.",
    description: "Chaque objet reçu coûte un cœur : le dernier debout gagne.",
    settings: ["hearts", "duration", "rivals", "items"],
    items: true,
    kind: "Élimination",
    rules: [
      { icon: "heart", value: "3 ou 5", label: "cœurs par pilote" },
      { icon: "zap", value: "1 objet", label: "= 1 cœur perdu" },
      { icon: "timer", value: "2 à 5 min", label: "puis le plus de cœurs" },
    ],
  },
  {
    id: "survival",
    name: "Survie",
    icon: "flame",
    short: "Les météorites tombent, l'arène rétrécit.",
    description:
      "Des météorites s'abattent, surtout au centre, et l'arène rétrécit. Touché : éliminé.",
    settings: ["duration", "rivals"],
    items: false,
    kind: "Élimination",
    rules: [
      { icon: "flame", value: "Météorites", label: "surtout au centre" },
      { icon: "target", value: "La zone", label: "rétrécit peu à peu" },
      { icon: "crown", value: "Le dernier", label: "en vie gagne" },
    ],
  },
  {
    id: "bomb",
    name: "Bombe",
    icon: "bomb",
    short: "Passe-la avant qu'elle explose.",
    description:
      "Percute un kart pour lui passer la bombe. Gardée 10 s, elle explose : partie finie.",
    settings: ["rivals"],
    items: false,
    kind: "Patate chaude",
    rules: [
      { icon: "bomb", value: "10 s", label: "et elle explose" },
      { icon: "zap", value: "Un choc", label: "pour la passer" },
      { icon: "timer", value: "Le moins", label: "de temps avec gagne" },
    ],
  },
  {
    id: "virus",
    name: "Épidémie",
    icon: "biohazard",
    short: "Évite le vert jusqu'au bout du chrono.",
    description:
      "Un kart est contaminé, il contamine ceux qu'il touche. Sains : boîtes à boosts ; contaminés : potion dont la flaque contamine. Tiens jusqu'au bout du chrono.",
    settings: ["duration", "rivals"],
    items: true,
    kind: "Chat perché",
    rules: [
      { icon: "users", value: "Un contact", label: "et tu es des leurs" },
      {
        icon: "flask-conical",
        value: "Sa potion",
        label: "flaque qui contamine",
      },
      { icon: "timer", value: "2 à 5 min", label: "à tenir sain" },
    ],
  },
  {
    id: "zone",
    name: "Zone",
    icon: "target",
    short: "Le premier dans la zone marque.",
    description:
      "Une zone apparaît au hasard : le premier dedans marque. 5 points pour gagner.",
    settings: ["duration", "rivals", "items"],
    items: true,
    kind: "Course au point",
    rules: [
      { icon: "target", value: "Une zone", label: "au hasard" },
      { icon: "flag", value: "Le premier", label: "dedans marque" },
      { icon: "trophy", value: "5 points", label: "pour gagner" },
    ],
  },
  {
    id: "flag",
    name: "Drapeau",
    icon: "flag",
    short: "Vole le drapeau, ramène-le à ta base.",
    description:
      "Deux équipes : vole le drapeau adverse et ramène-le à ta base, le tien à sa place. 3 prises pour gagner.",
    settings: ["duration", "rivals", "items"],
    items: true,
    kind: "Équipes",
    rules: [
      { icon: "users", value: "2 équipes", label: "bleus contre rouges" },
      { icon: "flag", value: "Le drapeau", label: "à ramener chez toi" },
      { icon: "trophy", value: "3 prises", label: "pour gagner" },
    ],
  },
  {
    id: "paint",
    name: "Peinture",
    icon: "paint-roller",
    short: "Peins l'arène aux couleurs de ton équipe.",
    description:
      "Deux équipes : ton kart et tes objets peignent le sol. Ta couleur te fait aller plus vite. La plus grande surface gagne.",
    settings: ["paintDuration", "rivals", "items"],
    items: true,
    kind: "Équipes",
    rules: [
      { icon: "users", value: "2 équipes", label: "bleus contre rouges" },
      {
        icon: "paint-roller",
        value: "Ta couleur",
        label: "te fait aller plus vite",
      },
      { icon: "trophy", value: "Le plus peint", label: "gagne au chrono" },
    ],
  },
  {
    id: "destruction",
    name: "Destruction",
    icon: "swords",
    short: "Fonce dans le tas, reste le dernier à rouler.",
    description:
      "Trois manches, sans objets. Chaque choc rapporte, un adversaire en tête-à-queue bien plus. L'avant crevé, le moteur chauffe jusqu'à l'abandon : fonce en marche arrière pour l'épargner.",
    settings: ["rivals"],
    items: false,
    solo: true,
    difficulty: Difficulty.cc200,
    kind: "Chocs",
    rules: [
      { icon: "zap", value: "Un choc", label: "rapporte des points" },
      { icon: "flame", value: "L'avant crevé", label: "et le moteur lâche" },
      { icon: "trophy", value: "3 manches", label: "gagnées aux points" },
    ],
  },
];

/** Arena settings: the values of each option below */
export const ARENA_SETTINGS: Setting[] = [
  { id: "hearts", label: "Cœurs", options: ["3", "5"] },
  { id: "duration", label: "Durée", options: ["2 min", "3 min", "5 min"] },
  { id: "rivals", label: "Adversaires", options: ["3", "5", "7"] },
  { id: "items", label: "Objets", options: ["Normaux", "Fous"] },
  // (the Peinture's own: 1 to 5 min, 2 by default)
  {
    id: "paintDuration",
    label: "Durée",
    options: ["1 min", "2 min", "3 min", "5 min"],
  },
];
export const ARENA_HEARTS = [3, 5];
export const ARENA_DURATIONS = [2, 3, 5].map((minutes) => minutes * 60_000);
export const PAINT_DURATIONS = [1, 2, 3, 5].map((minutes) => minutes * 60_000);
export const ARENA_RIVALS = [3, 5, 7];

// ---- Challenges ----

export interface ChallengeInfo {
  id: string;
  name: string;
  goal: string;
  /** The race: laps (null: in a zone, no laps), opponents, engine class */
  laps: number | null;
  opponents: number;
  difficulty: Difficulty;
  /** Stars, coins and gates (engine's rules) */
  rules: Omit<ChallengeRules, "id">;
  /** A duel: the opponents' drivers and their skill (1: the best usual AI) */
  opponentIds?: string[];
  aiSkill?: number;
  /** Replaces the circuit's weather (a storm), null: dry */
  weather?: CircuitWeather | null;
}

export interface WorldInfo {
  id: string;
  index: number;
  name: string;
  image: string;
  /** Its circuit (none yet: "Bientôt") */
  circuitId: string | null;
  challenges: ChallengeInfo[];
  boss: ChallengeInfo & { driverId: string };
}

/** Challenges to succeed in a world (1 star at least) to face its boss */
export const BOSS_REQUIRED = 6;

const STORM: CircuitWeather = { type: "rain", density: 1, grip: 0.2 };
const S = 1000;

type ChallengeDraft = Omit<ChallengeInfo, "id">;
type Stars = [Criterion, Criterion, Criterion];

const ALONE = { opponents: 0, difficulty: Difficulty.cc100 };
const round = (ms: number) => Math.round(ms / S) * S;

/** Full laps of the circuit, alone */
function laps(name: string, goal: string, count: number, stars: Stars) {
  return { ...ALONE, name, goal, laps: count, rules: { stars } };
}

/** In a part of the circuit closed off: its gates, its coins, a time limit */
function zone(
  name: string,
  goal: string,
  layout: ZoneLayout,
  limit: number,
  stars: Stars
): ChallengeDraft {
  return {
    ...ALONE,
    name,
    goal,
    laps: null,
    rules: {
      stars,
      gates: layout.gates,
      coins: layout.coins,
      zone: { start: layout.start, closures: layout.closures, limit },
    },
  };
}

/** Against 7 AIs: finish 3rd, 2nd, then win */
function pack(name: string, goal: string, weather?: CircuitWeather) {
  return {
    name,
    goal,
    laps: 3,
    opponents: 7,
    difficulty: Difficulty.cc100,
    weather,
    rules: {
      stars: [
        { kind: "position", max: 3 },
        { kind: "position", max: 2 },
        { kind: "position", max: 1 },
      ] as Stars,
    },
  };
}

function withIds(world: string, drafts: ChallengeDraft[]): ChallengeInfo[] {
  return drafts.map((draft, i) => ({ ...draft, id: `${world}-${i + 1}` }));
}

/**
 * Retro City: laps of the whole circuit and challenges in its parts (the park's
 * islands, the ring, the ponds, the streets). Times from the circuit's lap times.
 */
function cityChallenges(lap: number, fast: number): ChallengeInfo[] {
  const coins = STREETS.coins?.length ?? 0;
  return withIds("city", [
    laps("Premier tour", "Finis 1 tour du circuit", 1, [
      { kind: "finish" },
      { kind: "time", max: round(lap * 1.05) },
      { kind: "walls", max: 0 },
    ]),
    zone(
      "Slalom du parc",
      "Passe les 8 portes du parc dans l'ordre, autour des îlots",
      PARK,
      60 * S,
      [
        { kind: "finish" },
        { kind: "time", max: CITY_ZONES.park[0] },
        { kind: "time", max: CITY_ZONES.park[1] },
      ]
    ),
    zone(
      "L'anneau",
      "Enchaîne les mini-turbos autour de la pelouse en 40 secondes",
      RING,
      40 * S,
      [
        { kind: "miniTurbos", min: 3 },
        { kind: "miniTurbos", min: 6 },
        { kind: "miniTurbos", min: 9 },
      ]
    ),
    zone(
      "Les pontons",
      "Aller-retour sur les pontons, sans tomber à l'eau",
      PONDS,
      45 * S,
      [
        { kind: "finish" },
        { kind: "falls", max: 0 },
        { kind: "time", max: CITY_ZONES.ponds },
      ]
    ),
    zone(
      "Le quartier",
      `Ramasse les ${coins} pièces des rues en 1:15`,
      STREETS,
      75 * S,
      [
        { kind: "coins", min: Math.round(coins * 0.5) },
        { kind: "coins", min: Math.round(coins * 0.75) },
        { kind: "coins", min: coins },
      ]
    ),
    laps(
      "Contre-la-montre",
      `3 tours en moins de ${formatTime(round(lap * 3.3))}`,
      3,
      [
        { kind: "time", max: round(lap * 3.3) },
        { kind: "time", max: round(lap * 3.05) },
        { kind: "time", max: round(fast * 3) },
      ]
    ),
    pack("Rattrapage", "Pars dernier, remonte le peloton"),
    pack("Course sous l'orage", "Gagne sous une pluie battante", STORM),
  ]);
}

/**
 * Neon Harbour: laps of the whole circuit and challenges on the pier and between
 * the warehouses.
 */
function harbourChallenges(lap: number, fast: number): ChallengeInfo[] {
  const coins = YARD.coins?.length ?? 0;
  return withIds("harbour", [
    laps("Premier amarrage", "Finis 1 tour du circuit", 1, [
      { kind: "finish" },
      { kind: "time", max: round(lap * 1.05) },
      { kind: "walls", max: 0 },
    ]),
    zone(
      "Slalom du parking",
      "Zigzague entre les voitures garées sans en toucher une",
      PARKING,
      40 * S,
      [
        { kind: "finish" },
        { kind: "walls", max: 0 },
        { kind: "time", max: HARBOUR_ZONES.parking },
      ]
    ),
    laps("Glisse sur les quais", "Enchaîne les mini-turbos en 2 tours", 2, [
      { kind: "miniTurbos", min: 6 },
      { kind: "miniTurbos", min: 10 },
      { kind: "miniTurbos", min: 14 },
    ]),
    zone(
      "Dédale des conteneurs",
      "Trouve ton chemin entre les conteneurs : 8 portes dans l'ordre",
      YARD,
      60 * S,
      [
        { kind: "finish" },
        { kind: "time", max: HARBOUR_ZONES.yard },
        { kind: "walls", max: 0 },
      ]
    ),
    zone(
      "Chasse au trésor",
      `Ramasse les ${coins} pièces entre les conteneurs en 1:30`,
      { ...YARD, gates: undefined },
      90 * S,
      [
        { kind: "coins", min: Math.round(coins * 0.5) },
        { kind: "coins", min: Math.round(coins * 0.75) },
        { kind: "coins", min: coins },
      ]
    ),
    laps(
      "Course contre la marée",
      `3 tours en moins de ${formatTime(round(lap * 3.3))}`,
      3,
      [
        { kind: "time", max: round(lap * 3.3) },
        { kind: "time", max: round(lap * 3.05) },
        { kind: "time", max: round(fast * 3) },
      ]
    ),
    pack("Remontée du peloton", "Pars dernier, remonte le peloton"),
    pack("Tempête sur le port", "Gagne sous une pluie battante", STORM),
  ]);
}

function boss(
  world: string,
  driverId: string,
  name: string,
  lap: number
): WorldInfo["boss"] {
  return {
    id: `${world}-boss`,
    name: `Duel : ${name}`,
    goal: `Bats ${name} en tête-à-tête sur 3 tours`,
    driverId,
    laps: 3,
    opponents: 1,
    opponentIds: [driverId],
    aiSkill: 1.08,
    difficulty: Difficulty.cc150,
    rules: {
      stars: [
        { kind: "position", max: 1 },
        { kind: "falls", max: 0 },
        { kind: "time", max: Math.round((lap * 3 * 0.92) / S) * S },
      ],
    },
  };
}

function formatTime(ms: number): string {
  const seconds = Math.round(ms / 1000);
  return `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, "0")}`;
}

function placeholderChallenges(world: string): ChallengeInfo[] {
  return Array.from({ length: 8 }, (_, i) => ({
    id: `${world}-${i + 1}`,
    name: `Défi ${i + 1}`,
    goal: "À venir",
    laps: 1,
    opponents: 0,
    difficulty: Difficulty.cc100,
    rules: {
      stars: [{ kind: "finish" }, { kind: "finish" }, { kind: "finish" }],
    },
  }));
}

/** Lap times of the circuits (ms): an average lap, a very good one */
const CITY_LAP = { lap: 55 * S, fast: 47 * S };
const HARBOUR_LAP = { lap: 56 * S, fast: 48 * S };
/**
 * Times to beat in the zones (ms), from the shortest way through the gates at full
 * speed (slower on the grass and the quays) plus room for the corners: to be checked
 * by playing
 */
const CITY_ZONES = { park: [37 * S, 28 * S], ponds: 14 * S };
const HARBOUR_ZONES = { parking: 22 * S, yard: 40 * S };

export const WORLDS: WorldInfo[] = [
  {
    id: "city",
    index: 1,
    name: "Retro City",
    image: IMG + "track-city.jpg",
    circuitId: "city",
    challenges: cityChallenges(CITY_LAP.lap, CITY_LAP.fast),
    boss: boss("city", "dark-bald", "Dark Bald", CITY_LAP.lap),
  },
  {
    id: "harbour",
    index: 2,
    name: "Neon Harbour",
    image: IMG + "world-harbour.jpg",
    circuitId: "harbour",
    challenges: harbourChallenges(HARBOUR_LAP.lap, HARBOUR_LAP.fast),
    boss: boss("harbour", "loki", "Loki", HARBOUR_LAP.lap),
  },
  {
    id: "frost",
    index: 3,
    name: "Frost Peak",
    image: IMG + "world-frost.jpg",
    circuitId: null,
    challenges: placeholderChallenges("frost"),
    boss: { ...boss("frost", "luna-star", "Luna Star", 0), goal: "À venir" },
  },
  {
    id: "lava",
    index: 4,
    name: "Lava Works",
    image: IMG + "world-lava.jpg",
    circuitId: null,
    challenges: placeholderChallenges("lava"),
    boss: { ...boss("lava", "rex-rumble", "Rex Rumble", 0), goal: "À venir" },
  },
];

// ---- Garage ----

export interface GaragePart {
  id: string;
  name: string;
  icon: string;
  description: string;
  deltas: StatDeltas;
  /** How to unlock it (locked when set, except in the sandbox) */
  unlock?: string;
  /** What unlocks it (ProgressService.isUnlocked), default: never yet */
  unlockKey?: string;
  /** Its 3D model (assets/models), none: not seen on the vehicle */
  model?: string;
  /** Sold at the garage's shop, in coins (vehicle-shop.ts) */
  price?: number;
  /** Sold only by this zone's merchant (zone-goods.ts) */
  zone?: CarnetRegionId;
  /** The model's accent in this colour, not the pilot's */
  tint?: string;
  /** Won by beating this boss (its key « boss:<id> »: boss-catalog.ts) */
  boss?: { name: string; nameEn: string };
  /** Won by a feat on the island (vehicle-shop.ts feats, kept in its store) */
  feat?: VehicleFeat;
}

/** What wins a vehicle or an accessory: a place in a race of the island, or a challenge's medal */
export interface VehicleFeat {
  /** The race's id (island.json's sites), the last place that counts */
  race?: { id: string; place: number };
  /** The challenge's id (challenge-catalog.ts), the medal needed (1 bronze … 3 gold) */
  challenge?: { id: string; medal: number };
  /** Gold in every cup of the island (CUPS), whatever the engine class */
  cups?: true;
  /** The shop's line, short, then where to go (its foot) */
  goal: string;
  goalEn: string;
  way: string;
  wayEn: string;
}

/**
 * The vehicles: each one modelled in 3D (assets/models/<id>.glb). Small differences:
 * the kart neutral, the others one point up and one point down at most. The locked
 * ones: bought at the garage's shop (`price`), won from a boss (`boss`: its `unlockKey`)
 * or by a feat on the island (`feat`)
 */
export const VEHICLES: GaragePart[] = [
  {
    id: "kart",
    name: "Kart",
    icon: "car",
    description: "Châssis tubulaire, pontons aux couleurs du pilote",
    deltas: {},
    model: "kart",
  },
  {
    id: "drakkar",
    name: "Drakkar",
    icon: "sailboat",
    description: "Tête de dragon, boucliers sur les flancs",
    deltas: { weight: 1, acceleration: -1 },
    model: "drakkar",
  },
  {
    id: "carotte",
    name: "Carotte",
    icon: "carrot",
    description: "Une carotte sur roues, fanes au vent",
    deltas: { acceleration: 1, handling: -1 },
    model: "carotte",
  },
  {
    id: "kaminari",
    name: "Kaminari",
    icon: "car",
    description: "Coupé anguleux, grand aileron et quatre feux ronds",
    deltas: { handling: 1, acceleration: -1 },
    model: "kaminari",
    price: 2000,
    unlock: "À la boutique du garage",
  },
  {
    id: "tsubame",
    name: "Tsubame",
    icon: "wind",
    description:
      "Petite sportive sans toit, légère et vive comme une hirondelle",
    deltas: { handling: 1, weight: -1 },
    model: "tsubame",
    price: 2500,
    unlock: "À la boutique du garage",
  },
  {
    id: "monoplace",
    name: "Monoplace",
    icon: "gauge",
    description: "Nez fin, gros pneus : taillée pour la vitesse",
    deltas: { speed: 1, weight: -1 },
    model: "monoplace",
    price: 3000,
    unlock: "À la boutique du garage",
  },
  {
    id: "moto-neon",
    name: "Moto néon",
    icon: "motorbike",
    description: "Longue et basse, elle se penche dans les virages",
    deltas: { acceleration: 1, weight: -1 },
    model: "moto-neon",
    unlock: "Bats DJ Néon",
    unlockKey: "boss:dj-neon",
    boss: { name: "DJ Néon", nameEn: "DJ Neon" },
  },
  {
    id: "tracteur",
    name: "Tracteur",
    icon: "tractor",
    description: "Énormes roues arrière et botte de paille",
    deltas: { weight: 1, speed: -1 },
    model: "tracteur",
    unlock: "Bats la Moissonneuse",
    unlockKey: "boss:moissonneuse",
    boss: { name: "La Moissonneuse", nameEn: "The Harvester" },
  },
  {
    id: "carpe",
    name: "Carpe volante",
    icon: "fish",
    description: "Une carpe de tissu porte-bonheur, écailles au vent",
    deltas: { luck: 1, traction: -1 },
    model: "carpe",
    unlock: "Bats la Carpe céleste",
    unlockKey: "boss:carpe-celeste",
    boss: { name: "La Carpe céleste", nameEn: "The Celestial Carp" },
  },
  {
    id: "nuage",
    name: "Nuage de Wukong",
    icon: "cloud",
    description: "Un nuage doré qui flotte sans une seule roue",
    deltas: { handling: 1, traction: -1 },
    model: "nuage",
    unlock: "Bats Wukong",
    unlockKey: "boss:wukong",
    boss: { name: "Wukong", nameEn: "Wukong" },
  },
  {
    id: "rover",
    name: "Rover martien",
    icon: "satellite",
    description: "Six roues, une caméra sur son mât et deux panneaux solaires",
    deltas: { traction: 1, speed: -1 },
    model: "rover",
    unlock: "Podium à la Station orbitale",
    feat: {
      race: { id: "orbital-station", place: 3 },
      goal: "Podium à la Station orbitale",
      goalEn: "Podium at the Orbital station",
      way: "Finis dans les trois premiers de la course de la Station orbitale. On y va par le téléporteur du vaisseau mère, au-dessus du désert.",
      wayEn:
        "Finish in the top three of the Orbital station race. Get there through the mothership's teleporter, above the desert.",
    },
  },
  {
    id: "traineau",
    name: "Traîneau de Noël",
    icon: "gift",
    description:
      "Deux patins dorés, des grelots et une hotte pleine de cadeaux",
    deltas: { speed: 1, traction: -1 },
    model: "traineau",
    unlock: "Argent au défi «\u00a0L'avalanche\u00a0»",
    feat: {
      challenge: { id: "escape-toundra", medal: 2 },
      goal: "Argent au défi «\u00a0L'avalanche\u00a0»",
      goalEn: "Silver in “The avalanche”",
      way: "Gagne la médaille d'argent (ou l'or) au défi «\u00a0L'avalanche\u00a0». Sigrid la guetteuse t'attend dans la toundra, près du Cercle des Aurores.",
      wayEn:
        "Win the silver medal (or gold) in “The avalanche”. Sigrid the lookout is waiting in the tundra, near the Aurora circle.",
    },
  },
  {
    id: "fusee",
    name: "Fusée de champion",
    icon: "rocket",
    description: "Trois roues, trois ailerons et un très gros réacteur",
    deltas: { speed: 1, handling: -1 },
    model: "fusee",
    unlock: "L'or aux cinq coupes",
    feat: {
      cups: true,
      goal: "L'or aux cinq coupes",
      goalEn: "Gold in all five cups",
      way: "Gagne les cinq coupes de l'île, chacune dans la cylindrée que tu veux. Leurs trophées sont au Musée des Trésors, dans l'aile des coupes.",
      wayEn:
        "Win the island's five cups, each in any engine class. Their trophies stand in the Treasure Museum, in the cup wing.",
    },
  },
];

/** Colours of the effects (exhaust flame, neon under the vehicle, boost trails) */
export const EFFECT_COLORS = [
  "#ff4fa0",
  "#ffc83d",
  "#4be38b",
  "#3db8ff",
  "#9b6bff",
  "#ff6a2a",
  "#ffffff",
  "#e8333a",
];

export type EffectId = "flame" | "neon" | "trail";

export interface EffectInfo {
  id: EffectId;
  name: string;
  icon: string;
  description: string;
}

/** The vehicle's effects: purely visual, each on or off, in a colour */
export const EFFECTS: EffectInfo[] = [
  {
    id: "flame",
    name: "Flamme d'échappement",
    icon: "flame",
    description: "Au boost et en accélérant",
  },
  {
    id: "neon",
    name: "Néon sous le véhicule",
    icon: "lightbulb",
    description: "Une lueur sous le châssis",
  },
  {
    id: "trail",
    name: "Traînées de boost",
    icon: "sparkles",
    description: "Derrière les roues arrière",
  },
];

/** French names of the effect colours (the tab's summary) */
export const EFFECT_COLOR_NAMES: Record<string, string> = {
  "#ff4fa0": "rose",
  "#ffc83d": "jaune",
  "#4be38b": "verte",
  "#3db8ff": "bleue",
  "#9b6bff": "violette",
  "#ff6a2a": "orange",
  "#ffffff": "blanche",
  "#e8333a": "rouge",
};

export const NO_PART: GaragePart = {
  id: "none",
  name: "Aucun",
  icon: "circle-off",
  description: "Le kart tel qu'il sort de l'usine",
  deltas: {},
};

/** Accessories (race and sandbox): seen on the vehicle when modelled */
export const KART_GADGETS: GaragePart[] = [
  NO_PART,
  {
    id: "wing",
    name: "Aileron",
    icon: "wind",
    description: "Tient mieux en dérapage",
    deltas: { handling: 1, speed: -1 },
    model: "aileron",
  },
  {
    id: "echappement",
    name: "Échappement",
    icon: "flame-kindling",
    description: "Reprend plus vite",
    deltas: { acceleration: 1 },
    model: "echappement",
  },
  {
    id: "pare-choc",
    name: "Pare-choc",
    icon: "shield",
    description: "Pousse les autres, tourne un peu moins",
    deltas: { weight: 1, handling: -1 },
    model: "pare-choc",
  },
  {
    id: "antenne",
    name: "Antenne",
    icon: "radio-tower",
    description: "Plus de chance aux boîtes",
    deltas: { luck: 1 },
    model: "antenne",
  },
  {
    id: "jet",
    name: "Réacteur",
    icon: "rocket",
    description: "Mini-turbos plus longs",
    deltas: { acceleration: 1, traction: -1 },
    model: "reacteur",
  },
  {
    id: "anchor",
    name: "Ancre",
    icon: "anchor",
    description: "Ne se fait plus pousser",
    deltas: { weight: 2, acceleration: -1 },
    model: "ancre",
  },
  {
    id: "umbrella",
    name: "Parapluie",
    icon: "umbrella",
    description: "Ignore la glisse sous la pluie",
    deltas: { traction: 1, handling: -1 },
    unlock: "Argent au défi «\u00a0La marée montante\u00a0»",
    // (gagné dans l'ancien mode Défis, fermé : il reste à qui l'avait)
    unlockKey: "stars:city-4:3",
    model: "parapluie",
    feat: {
      challenge: { id: "escape-basalte", medal: 2 },
      goal: "Argent au défi «\u00a0La marée montante\u00a0»",
      goalEn: "Silver in “The rising tide”",
      way: "Gagne la médaille d'argent (ou l'or) au défi «\u00a0La marée montante\u00a0». Yvon le pêcheur t'attend au bord de la mer, sur la lande de basalte.",
      wayEn:
        "Win the silver medal (or gold) in “The rising tide”. Yvon the fisherman is waiting by the sea, on the basalt moor.",
    },
  },
  {
    id: "dune-crest",
    name: "Crête des dunes",
    icon: "gem",
    description: "Accroche le sable, un cœur de plus contre les boss",
    deltas: { traction: 1, speed: -1 },
    unlock: "Bats le Serpent des sables",
    unlockKey: "boss:sand-serpent",
    model: "crete",
  },
  // (à la boutique : différentes, jamais meilleures : un point pris, un point rendu)
  {
    id: "wind-up-key",
    name: "Clé à remonter",
    icon: "key-round",
    description: "Trois tours de clé et ça repart, moins vite au bout",
    deltas: { acceleration: 1, speed: -1 },
    unlock: "À la boutique du garage",
    price: 450,
    model: "cle",
  },
  // (le carnet de fête de la kermesse, à moitié plein : engine/hub/prelude/fair.service.ts)
  {
    id: "cle-kermesse",
    name: "Clé de manège",
    icon: "key-round",
    description: "Rustine la cherchait partout. Le manège aussi",
    deltas: { acceleration: 1, handling: -1 },
    unlock: "Cinq tampons au carnet de fête",
    model: "cle",
    tint: "#d8342f",
    feat: {
      goal: "Cinq tampons au carnet de fête",
      goalEn: "Five stamps on the fair card",
      way: "Essaie cinq attractions de la kermesse de Tante Rustine, sur l'île du prélude.",
      wayEn:
        "Try five rides at Aunt Patch's village fair, on the prelude island.",
    },
  },
  {
    id: "travel-trunk",
    name: "Malle de voyage",
    icon: "luggage",
    description: "Bien chargée : on ne te pousse plus, tu glisses davantage",
    deltas: { weight: 1, traction: -1 },
    unlock: "À la boutique du garage",
    price: 400,
    model: "malle",
  },
  {
    id: "horseshoe",
    name: "Fer à cheval",
    icon: "clover",
    description: "La chance devant, un peu de fer à traîner",
    deltas: { luck: 1, acceleration: -1 },
    unlock: "À la boutique du garage",
    price: 350,
    model: "fer",
  },
  // (chez les marchands de zone : un accessoire connu, une autre teinte, les mêmes écarts)
  {
    id: "taxi-antenna",
    name: "Antenne de taxi",
    icon: "radio-tower",
    description: "Jaune klaxon. Les boîtes te prennent pour un client",
    deltas: { luck: 1 },
    unlock: "Chez le marchand de sa zone",
    price: 250,
    model: "antenne",
    zone: "ville",
    tint: "#ffcc00",
  },
  {
    id: "frosted-wing",
    name: "Aileron givré",
    icon: "wind",
    description: "Il tient le dérapage et le froid",
    deltas: { handling: 1, speed: -1 },
    unlock: "Chez le marchand de sa zone",
    price: 350,
    model: "aileron",
    zone: "montagne",
    tint: "#bfe6f5",
  },
  {
    id: "molten-bumper",
    name: "Pare-choc en fusion",
    icon: "shield",
    description: "Pousse les autres. Ne pas toucher, ça vient de sortir",
    deltas: { weight: 1, handling: -1 },
    unlock: "Chez le marchand de sa zone",
    price: 350,
    model: "pare-choc",
    zone: "volcan",
    tint: "#ff4a12",
  },
  {
    id: "copper-wing",
    name: "Aileron de cuivre",
    icon: "wind",
    description: "Poli par le sable, gratuitement, tous les jours",
    deltas: { handling: 1, speed: -1 },
    unlock: "Chez le marchand de sa zone",
    price: 350,
    model: "aileron",
    zone: "desert",
    tint: "#c8733a",
  },
  {
    id: "rusty-exhaust",
    name: "Échappement rouillé",
    icon: "flame-kindling",
    description: "Il tousse, il crache, il repart plus vite",
    deltas: { acceleration: 1 },
    unlock: "Chez le marchand de sa zone",
    price: 200,
    model: "echappement",
    zone: "sud",
    tint: "#9c4f28",
  },
  {
    id: "buoy-bumper",
    name: "Pare-choc bouée",
    icon: "shield",
    description: "Pousse les autres, et flotte si on insiste",
    deltas: { weight: 1, handling: -1 },
    unlock: "Chez le marchand de sa zone",
    price: 300,
    model: "pare-choc",
    zone: "cote",
    tint: "#ffd23a",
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

/** The wheels (their tyres), each with its 3D model */
export const TYRES: GaragePart[] = [
  {
    id: "standard",
    name: "Classique",
    icon: "circle-dot",
    description: "Polyvalentes, sans surprise",
    deltas: {},
    model: "classique",
  },
  {
    id: "slicks",
    name: "Slick",
    icon: "gauge",
    description: "Rapides sur le sec",
    deltas: { speed: 1, traction: -1 },
    model: "slick",
  },
  {
    id: "rain",
    name: "Pluie",
    icon: "rain",
    description: "Accrochent sur le mouillé",
    deltas: { traction: 1, speed: -1 },
    model: "classique",
  },
  {
    id: "offroad",
    name: "Tout-terrain",
    icon: "mountain",
    description: "À l'aise hors piste",
    deltas: { handling: 1, acceleration: -1 },
    model: "tout-terrain",
  },
  // (à la boutique : différentes, jamais meilleures : un point pris, un point rendu)
  {
    id: "white-walls",
    name: "Flancs blancs",
    icon: "disc-3",
    description: "L'élégance des boulevards : souples, pas pressées",
    deltas: { handling: 1, speed: -1 },
    unlock: "À la boutique du garage",
    price: 300,
    model: "flancs-blancs",
  },
  {
    id: "solid-discs",
    name: "Pleines",
    icon: "circle-dot",
    description: "Un disque sans un trou : filent bien, démarrent moins bien",
    deltas: { speed: 1, acceleration: -1 },
    unlock: "À la boutique du garage",
    price: 600,
    model: "pleine",
  },
  {
    id: "wire-wheels",
    name: "À rayons",
    icon: "sun",
    description: "Fines et hautes : vives au volant, elles décrochent plus tôt",
    deltas: { handling: 1, traction: -1 },
    unlock: "À la boutique du garage",
    price: 500,
    model: "rayons",
  },
];

/**
 * Each driver's talent, as the garage tells it: a small helping hand, for everybody (the
 * player, the friends online, the computer's karts). Its rules: engine/race/talents.ts
 */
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
    description:
      "Repart plus vite après une chute, dans l'eau ou dans le vide.",
  },
  "hat-trick": {
    name: "Tour de passe-passe",
    description: "L'objet utilisé lui reste parfois dans la main.",
  },
  "turbo-tina": {
    name: "Départ canon",
    description: "Un petit turbo au départ, et des départs réussis plus longs.",
  },
  "captain-bolt": {
    name: "Paratonnerre",
    description: "Insensible aux éclairs de la Foudre de guerre.",
  },
  "nonna-nitro": {
    name: "Recette secrète",
    description: "Son bouclier la protège plus longtemps.",
  },
  "rex-rumble": {
    name: "Rugissement",
    description: "Écarte plus fort les karts plus légers.",
  },
  "ninja-drift": {
    name: "Ombre",
    description: "Ses mini-turbos chargent plus vite.",
  },
  "chef-pepper": {
    name: "Piment",
    description: "Les boosts de ses objets durent plus longtemps.",
  },
  "luna-star": {
    name: "Étoile filante",
    description: "Plus rapide la nuit et partout où le soleil n'entre pas.",
  },
  "punk-fox": {
    name: "Riff",
    description: "Récupère plus vite après un tête-à-queue.",
  },
  // (engine/hub/progression/spectral.ts, lanternReach)
  "capitaine-fantome": {
    name: "Œil de brume",
    description: "Sa lanterne spectrale éclaire presque deux fois plus loin.",
  },
  // (engine/race/start-gauge.ts, greenCalm)
  "dj-neon": {
    name: "Dans le tempo",
    description: "Sa jauge de départ s'attarde dans le vert.",
  },
};

export interface GarageTab {
  id: "vehicle" | "tyres" | "gadget" | "custom" | "talent";
  label: string;
  icon: string;
}

export const GARAGE_TABS: GarageTab[] = [
  { id: "vehicle", label: "Véhicule", icon: "car" },
  { id: "tyres", label: "Roues", icon: "circle-dot" },
  { id: "gadget", label: "Accessoire", icon: "wind" },
  { id: "custom", label: "Personnalisation", icon: "palette" },
  { id: "talent", label: "Talent", icon: "sparkles" },
];

/** A pilot's nickname and role, shown on its card in the garage (Roam Riders) */
export const PILOT_BIOS: Record<
  string,
  { nickname: string; role: string; roleEn: string }
> = {
  loki: {
    nickname: "Le Viking",
    role: "Navigateur des mers du nord",
    roleEn: "Sailor of the northern seas",
  },
  "punk-fox": {
    nickname: "Riff",
    role: "Guitariste des quais",
    roleEn: "Guitarist of the docks",
  },
  "turbo-tina": {
    nickname: "Feu vert",
    role: "Pilote d'usine",
    roleEn: "Factory driver",
  },
  "captain-bolt": {
    nickname: "Ampère",
    role: "Héros de l'usine de robots",
    roleEn: "Hero of the robot factory",
  },
  tooney: {
    nickname: "Toon",
    role: "Lapin du potager",
    roleEn: "Rabbit of the vegetable patch",
  },
  "ninja-drift": {
    nickname: "Ombre",
    role: "Gardien du château",
    roleEn: "Guardian of the castle",
  },
  "hat-trick": {
    nickname: "Le Magicien",
    role: "Illusionniste de la gorge",
    roleEn: "Illusionist of the gorge",
  },
  "luna-star": {
    nickname: "Comète",
    role: "Astronaute de la station",
    roleEn: "Astronaut of the station",
  },
  "nonna-nitro": {
    nickname: "Mamie Turbo",
    role: "Chimiste du labo",
    roleEn: "Chemist of the lab",
  },
  "rex-rumble": {
    nickname: "T-Rex",
    role: "Roi du volcan",
    roleEn: "King of the volcano",
  },
  "chef-pepper": {
    nickname: "Piment",
    role: "Chef du bistrot de la ville",
    roleEn: "Chef of the city bistro",
  },
  "dark-bald": {
    nickname: "L'Ombre chauve",
    role: "Commandant du vaisseau",
    roleEn: "Commander of the ship",
  },
  "capitaine-fantome": {
    nickname: "Le Fantôme",
    role: "Naufragé de la grève",
    roleEn: "Castaway of the haunted shore",
  },
  "dj-neon": {
    nickname: "Le Mixeur",
    role: "Platiniste du Toit Néon",
    roleEn: "Resident of the Neon Roof",
  },
};
