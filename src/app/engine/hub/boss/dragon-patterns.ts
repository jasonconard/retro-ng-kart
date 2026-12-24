/**
 * Les enchaînements du Dragon azur (azure-dragon.ts), écrits à la main : à quel moment
 * quel coup, sur quels rails. Les rails y sont « a », « b », « c », tirés au sort à chaque
 * fois (les six ordres) : dragon-patterns.spec.ts vérifie que chacun, dans chaque ordre et
 * d'où que l'on parte, laisse toujours un rail ou un saut.
 *
 * Temps en ms depuis le début de l'enchaînement.
 */
export type HazardKind =
  /** La foudre : son rail s'illumine avant */
  | "bolt"
  /** La queue rase les rails : sauter */
  | "low"
  /** La queue balaie de côté : changer de rail */
  | "side"
  /** Un trou court : sauter ; un rail brisé : changer */
  | "gap"
  | "hole"
  /** Une perle explosive roule sur son rail : changer, ou la renvoyer */
  | "pearl"
  /** Sur son dos : une rangée d'épines basses (sauter), une haute crête (changer) */
  | "spikes"
  | "crest";

/** Chaque coup : annoncé tant avant, il dure tant ; un saut le passe ; il fait tomber */
export const HAZARDS: Readonly<
  Record<
    HazardKind,
    { warn: number; time: number; hop: boolean; fall: boolean }
  >
> = {
  bolt: { warn: 1200, time: 260, hop: false, fall: false },
  low: { warn: 1100, time: 220, hop: true, fall: false },
  side: { warn: 1200, time: 300, hop: false, fall: false },
  gap: { warn: 1900, time: 230, hop: true, fall: true },
  hole: { warn: 1900, time: 900, hop: false, fall: true },
  pearl: { warn: 1700, time: 170, hop: false, fall: false },
  spikes: { warn: 1900, time: 170, hop: true, fall: false },
  crest: { warn: 1900, time: 700, hop: false, fall: false },
};

export type Blow = readonly [at: number, kind: HazardKind, rails: string];

export interface Pattern {
  blows: readonly Blow[];
  /** Sa gorge s'ouvre à ce moment */
  length: number;
}

/** Rien ne tombe avant : le temps de prendre une caisse et d'en revenir */
export const FIRST_BLOW = 1400;

/** Par phase : l'orage, la queue, les perles et les rails brisés, sur son dos */
export const PATTERNS: readonly (readonly Pattern[])[] = [
  [
    {
      blows: [
        [1500, "bolt", "a"],
        [2500, "bolt", "b"],
        [3500, "bolt", "c"],
      ],
      length: 3900,
    },
    {
      blows: [
        [1600, "bolt", "ab"],
        [3000, "bolt", "bc"],
      ],
      length: 3400,
    },
    {
      blows: [
        [1500, "hole", "b"],
        [2750, "bolt", "a"],
        [3800, "bolt", "bc"],
      ],
      length: 4200,
    },
    {
      blows: [
        [1600, "bolt", "ac"],
        [2900, "gap", "abc"],
      ],
      length: 3300,
    },
  ],
  [
    {
      blows: [
        [1500, "low", "abc"],
        [2700, "side", "ab"],
        [3800, "low", "abc"],
      ],
      length: 4200,
    },
    {
      blows: [
        [1500, "side", "ab"],
        [2800, "side", "bc"],
        [3900, "bolt", "a"],
      ],
      length: 4300,
    },
    {
      blows: [
        [1500, "low", "abc"],
        [2600, "bolt", "ab"],
        [3600, "low", "abc"],
        [4600, "bolt", "bc"],
      ],
      length: 5000,
    },
    {
      blows: [
        [1500, "hole", "c"],
        [1950, "low", "abc"],
        [3100, "bolt", "a"],
        [4200, "side", "bc"],
      ],
      length: 4600,
    },
  ],
  [
    {
      blows: [
        [1800, "pearl", "a"],
        [2500, "pearl", "b"],
        [3200, "pearl", "c"],
      ],
      length: 3600,
    },
    {
      blows: [
        [1700, "hole", "ab"],
        [3500, "pearl", "c"],
        [4400, "bolt", "ab"],
      ],
      length: 4800,
    },
    {
      blows: [
        [1800, "pearl", "ac"],
        [2700, "gap", "abc"],
        [3700, "pearl", "b"],
      ],
      length: 4100,
    },
    {
      blows: [
        [1500, "low", "abc"],
        [2700, "pearl", "ab"],
        [3700, "hole", "c"],
        [4000, "side", "a"],
      ],
      length: 4900,
    },
  ],
  [
    {
      blows: [
        [1500, "spikes", "abc"],
        [2500, "crest", "ab"],
        [4100, "crest", "bc"],
      ],
      length: 5100,
    },
    {
      blows: [
        [1500, "bolt", "ab"],
        [2500, "spikes", "abc"],
        [3500, "bolt", "bc"],
        [4400, "spikes", "abc"],
      ],
      length: 4800,
    },
    {
      blows: [
        [1500, "crest", "a"],
        [1900, "pearl", "b"],
        [3100, "bolt", "c"],
        [4000, "pearl", "a"],
        [4300, "spikes", "abc"],
      ],
      length: 4800,
    },
    {
      blows: [
        [1400, "spikes", "abc"],
        [2400, "spikes", "abc"],
        [3500, "bolt", "ac"],
        [4500, "crest", "b"],
      ],
      length: 5400,
    },
  ],
];

/** Sa gorge ouverte : pendant ce temps, par phase */
export const WINDOW = [3000, 2800, 2800, 3000] as const;
/** Des éclairs à côté pendant ce temps (sur les autres rails, combien, par phase) */
export const WINDOW_BOLTS = [0, 1, 1, 2] as const;
export const WINDOW_BOLT_AT = 1500;
/** Entre deux enchaînements */
export const REST = 350;

/** Les six ordres des trois rails */
export const ORDERS: readonly (readonly number[])[] = [
  [0, 1, 2],
  [0, 2, 1],
  [1, 0, 2],
  [1, 2, 0],
  [2, 0, 1],
  [2, 1, 0],
];

/** Un coup placé : sur ces rails, de `from` à `to` (son horloge), montré dès `warnAt` */
export interface Hazard {
  id: number;
  kind: HazardKind;
  rails: readonly number[];
  warnAt: number;
  from: number;
  to: number;
  /** Il a déjà touché le kart (ou une perle : renvoyée) */
  spent: boolean;
  /** Déjà signalé (sons) : 1, son annonce ; 2, sa chute */
  told: number;
}

let nextId = 1;

export function hazard(
  kind: HazardKind,
  rails: readonly number[],
  from: number
): Hazard {
  const { warn, time } = HAZARDS[kind];
  return {
    id: nextId++,
    kind,
    rails,
    warnAt: from - warn,
    from,
    to: from + time,
    spent: false,
    told: 0,
  };
}

/** Un enchaînement posé à `start`, ses rails dans cet ordre */
export function layPattern(
  pattern: Pattern,
  order: readonly number[],
  start: number
): Hazard[] {
  return pattern.blows.map(([at, kind, rails]) =>
    hazard(
      kind,
      [...rails].map((letter) => order["abc".indexOf(letter)]),
      start + at
    )
  );
}

/** Les éclairs d'à côté pendant que sa gorge est ouverte devant `rail` */
export function windowBolts(
  phase: number,
  rail: number,
  from: number,
  random: () => number
): Hazard[] {
  const others = [0, 1, 2].filter((one) => one !== rail);
  const count = WINDOW_BOLTS[phase];
  if (count === 0) {
    return [];
  }
  const rails = count === 2 ? others : [others[random() < 0.5 ? 0 : 1]];
  return [hazard("bolt", rails, from + WINDOW_BOLT_AT)];
}
