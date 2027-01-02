/**
 * The objects of the item boxes, one in each driver's theme (any driver can use any
 * of them).
 */
export type PowerId =
  | "shockwave"
  | "lightning"
  | "carrot"
  | "magicHat"
  | "oil"
  | "shield"
  | "potion"
  | "rock"
  | "shuriken"
  | "burger"
  | "shootingStar"
  | "tripleStar"
  | "snatch"
  | "rainbow"
  | "ufo"
  | "missile"
  | "tripleMissile"
  | "elekBall"
  | "comet";

/** What the AI does with it: go faster, hit someone ahead, drop it behind, defend */
export type PowerKind = "boost" | "attack" | "trap" | "defense" | "area";

/**
 * How the player aims it while holding its key: no aim (used at once), a straight
 * line on the ground (a shot), an arc and where it lands (a lob, its reach set by
 * the stick, the slide or the time held), a target locked on a kart
 */
export type PowerAimKind = "none" | "line" | "lob" | "lock";

/**
 * Where an object is aimed, relative to its kart: (x, y) a unit vector (x to its
 * right, y ahead), `reach` the share of its longest throw (0..1, a lob's)
 */
export interface PowerAim {
  x: number;
  y: number;
  reach: number;
}

/** Straight ahead, as far as it goes (a tap, the AIs) */
export const AIM_FORWARD: PowerAim = Object.freeze({ x: 0, y: 1, reach: 1 });
/** Straight behind (a trap dropped at the karts following) */
export const AIM_BACK: PowerAim = Object.freeze({ x: 0, y: -1, reach: 1 });

export interface PowerInfo {
  id: PowerId;
  name: string;
  /** The driver whose theme it is */
  driverId: string;
  icon: string;
  kind: PowerKind;
  /** Uses (the shuriken: 3) */
  uses: number;
  description: string;
  /** How it is aimed (none: used as soon as its key is pressed) */
  aim: PowerAimKind;
  /** It can be aimed behind the kart (else an aim behind turns to its side) */
  back: boolean;
  /**
   * Held behind the kart while its key is held (seen there, it guards the kart's
   * back), used as the key is let go (world/powers.ts Powers.hold)
   */
  hold: boolean;
  /** Thrown or held, another object destroys it (a shuriken, a star, a blast) */
  breakable: boolean;
  /** Its chances in a box by the place of the kart (powerWeights) */
  chance: PowerChance;
}

/**
 * Chances of an object by the place of the kart drawing it, the place a share of
 * the ranking (0: first .. 1: last, so for any number of karts): `weight` inside
 * its places [from, to], falling off softly outside them (a bell of width `fall`)
 * down to `floor` (its share of `weight` still drawn anywhere: "mostly", not only;
 * 0 for a rare object out of its places)
 */
export interface PowerChance {
  from: number;
  to: number;
  weight: number;
  /** Width of the fall outside the places (default CHANCE_FALL) */
  fall?: number;
  /** Share of `weight` left far from the places (default CHANCE_FLOOR) */
  floor?: number;
  /** False: never drawn by the first (nobody in front of it to go for) */
  first?: boolean;
}

/** Places of a race of 8 karts as a share of the ranking (1: first .. 8: last) */
export const CHANCE_KARTS = 8;
function place(n: number): number {
  return (n - 1) / (CHANCE_KARTS - 1);
}
/** Default width of the fall of the chances outside an object's places */
const CHANCE_FALL = 0.14;
/** Default share of an object's chance left far from its places */
const CHANCE_FLOOR = 0.08;

const ICONS = "assets/img/powers/";

export const POWERS: Record<PowerId, PowerInfo> = {
  shockwave: {
    id: "shockwave",
    name: "Onde de choc",
    driverId: "dark-bald",
    icon: ICONS + "shockwave.png",
    kind: "area",
    uses: 1,
    description: "Repousse tous les karts proches",
    aim: "none",
    back: false,
    hold: false,
    breakable: false,
    chance: { from: place(3), to: place(6), weight: 0.8 },
  },
  lightning: {
    id: "lightning",
    name: "Foudre de guerre",
    driverId: "loki",
    icon: ICONS + "lightning.png",
    kind: "attack",
    uses: 1,
    description: "Un éclair tombe sous le kart visé, même loin devant",
    aim: "lock",
    back: false,
    hold: false,
    breakable: false,
    chance: { from: place(2), to: place(4), weight: 0.8 },
  },
  carrot: {
    id: "carrot",
    name: "Carotte turbo",
    driverId: "tooney",
    icon: ICONS + "carrot.png",
    kind: "boost",
    uses: 1,
    description: "Un coup de vitesse",
    aim: "none",
    back: false,
    hold: false,
    breakable: false,
    chance: { from: place(4), to: place(6), weight: 1 },
  },
  magicHat: {
    id: "magicHat",
    name: "Chapeau magique",
    driverId: "hat-trick",
    icon: ICONS + "magic-hat.png",
    kind: "attack",
    uses: 1,
    description: "Lancé devant, il échange ta place avec le kart touché",
    aim: "line",
    back: false,
    hold: true,
    breakable: true,
    chance: { from: place(2), to: place(4), weight: 0.8 },
  },
  oil: {
    id: "oil",
    name: "Trace d'huile",
    driverId: "turbo-tina",
    icon: ICONS + "oil.png",
    kind: "trap",
    uses: 1,
    description: "Une flaque derrière toi fait glisser les autres (20 s)",
    aim: "none",
    back: true,
    hold: false,
    breakable: false,
    chance: { from: place(1), to: place(4), weight: 1 },
  },
  shield: {
    id: "shield",
    name: "Bouclier électrique",
    driverId: "captain-bolt",
    icon: ICONS + "shield.png",
    kind: "defense",
    uses: 1,
    description: "Bloque une attaque ou un contact (10 s)",
    aim: "none",
    back: false,
    hold: false,
    breakable: true,
    // (rare in the lead: a tight fall before 2nd)
    chance: { from: place(2), to: place(4), weight: 1, fall: 0.1 },
  },
  potion: {
    id: "potion",
    name: "Potion douteuse",
    driverId: "nonna-nitro",
    icon: ICONS + "potion.png",
    kind: "trap",
    uses: 1,
    description:
      "Lancée en cloche, elle se casse en flaque verte : vue troublée, vitesse réduite",
    aim: "lob",
    back: true,
    hold: true,
    breakable: true,
    chance: { from: place(3), to: place(6), weight: 0.8 },
  },
  rock: {
    id: "rock",
    name: "Rocher explosif",
    driverId: "rex-rumble",
    icon: ICONS + "rock.png",
    kind: "attack",
    uses: 1,
    description: "Lancé en cloche, il explose : le kart touché fait un salto",
    aim: "lob",
    back: false,
    hold: true,
    breakable: true,
    chance: { from: place(3), to: place(6), weight: 0.8 },
  },
  shuriken: {
    id: "shuriken",
    name: "Shuriken",
    driverId: "ninja-drift",
    icon: ICONS + "shuriken-3.png",
    kind: "attack",
    uses: 3,
    description: "3 lancers droit devant",
    aim: "line",
    back: true,
    hold: false,
    breakable: false,
    chance: { from: place(3), to: place(6), weight: 0.9 },
  },
  burger: {
    id: "burger",
    name: "Hamburger",
    driverId: "chef-pepper",
    icon: ICONS + "burger.png",
    kind: "boost",
    uses: 1,
    description: "Un coup de vitesse",
    aim: "none",
    back: false,
    hold: false,
    breakable: false,
    chance: { from: place(4), to: place(6), weight: 1 },
  },
  shootingStar: {
    id: "shootingStar",
    name: "Étoile filante",
    driverId: "luna-star",
    icon: ICONS + "shooting-star.png",
    kind: "area",
    uses: 1,
    description: "Une étoile file droit et rebondit sur les murs",
    aim: "line",
    back: true,
    hold: true,
    breakable: true,
    chance: { from: place(1), to: place(8), weight: 0.6 },
  },
  snatch: {
    id: "snatch",
    name: "Vol à l'arraché",
    driverId: "punk-fox",
    icon: ICONS + "snatch.png",
    kind: "attack",
    uses: 1,
    description: "Vole l'objet du kart proche devant",
    aim: "none",
    back: false,
    hold: false,
    breakable: false,
    chance: { from: place(3), to: place(6), weight: 0.7 },
  },
  tripleStar: {
    id: "tripleStar",
    name: "Étoile filante ×3",
    driverId: "luna-star",
    icon: ICONS + "shooting-star-3.png",
    kind: "area",
    uses: 3,
    description: "3 étoiles tournent autour de toi ; chaque appui en lance une",
    aim: "line",
    back: true,
    hold: false,
    breakable: true,
    chance: { from: place(3), to: place(6), weight: 0.6 },
  },
  rainbow: {
    id: "rainbow",
    name: "Fleur arc-en-ciel",
    driverId: "luna-star",
    icon: ICONS + "rainbow.png",
    kind: "boost",
    uses: 1,
    description: "Un long coup de vitesse, le kart brille arc-en-ciel",
    aim: "none",
    back: false,
    hold: false,
    breakable: false,
    chance: { from: place(5), to: place(8), weight: 1.2 },
  },
  ufo: {
    id: "ufo",
    name: "O.V.N.I",
    driverId: "loki",
    icon: ICONS + "ufo.png",
    kind: "attack",
    uses: 1,
    description:
      "Une soucoupe file vers le premier et le foudroie d'un rayon : salto",
    aim: "none",
    back: false,
    hold: false,
    breakable: false,
    // (very rare, never ahead; twice a race at most: world/powers.ts UFO_MAX)
    chance: { from: place(5), to: place(8), weight: 0.12, fall: 0.1, floor: 0 },
  },
  missile: {
    id: "missile",
    name: "Missile",
    driverId: "captain-bolt",
    icon: ICONS + "missile.png",
    kind: "attack",
    uses: 1,
    description:
      "Un missile suit la piste jusqu'au kart le plus proche devant toi",
    aim: "lock",
    back: false,
    hold: false,
    breakable: false,
    chance: { from: place(1), to: place(4), weight: 0.75, first: false },
  },
  tripleMissile: {
    id: "tripleMissile",
    name: "Missiles ×3",
    driverId: "captain-bolt",
    icon: ICONS + "missile-3.png",
    kind: "attack",
    uses: 3,
    description: "3 missiles à tête chercheuse",
    aim: "lock",
    back: false,
    hold: false,
    breakable: false,
    chance: { from: place(4), to: place(8), weight: 0.6, first: false },
  },
  elekBall: {
    id: "elekBall",
    name: "Boule elek",
    driverId: "captain-bolt",
    icon: ICONS + "elek-ball.png",
    kind: "boost",
    uses: 1,
    description:
      "Bouclier doré incassable, le kart file seul sur la piste (5 s) et écarte les autres",
    aim: "none",
    back: false,
    hold: false,
    breakable: false,
    chance: { from: place(6), to: place(8), weight: 1.1, floor: 0 },
  },
  comet: {
    id: "comet",
    name: "Comète",
    driverId: "rex-rumble",
    icon: ICONS + "comet.png",
    kind: "boost",
    uses: 1,
    description:
      "Boule de feu géante (2 s) : très vite, les karts touchés font un salto",
    aim: "none",
    back: false,
    hold: false,
    breakable: false,
    chance: { from: place(6), to: place(8), weight: 1.1, floor: 0 },
  },
};

export const POWER_IDS = Object.keys(POWERS) as PowerId[];

/**
 * A box taken: the roulette turns this long (ms) before the object drawn shows and can
 * be used, the player's as the AIs' (the draw itself is made at once, the roulette
 * only shows it: shared/power-slot)
 */
export const ROLL_TIME = 1100;

/** Chance of an object at a place (0: first .. 1: last) */
export function powerChance(chance: PowerChance, rank: number): number {
  if (chance.first === false && rank <= 0) {
    return 0;
  }
  const out = Math.max(0, chance.from - rank, rank - chance.to);
  const bell = Math.exp(-((out / (chance.fall ?? CHANCE_FALL)) ** 2));
  return chance.weight * Math.max(chance.floor ?? CHANCE_FLOOR, bell);
}

/**
 * Chances of each object by the place in the race (0: first, 1: last), from each
 * object's `chance`: catching-up objects to the last ones, single-target attacks
 * mostly to the middle, the objects held (traps, defenses) mostly to the leaders
 */
export function powerWeights(rank: number): Record<PowerId, number> {
  const at = Math.min(1, Math.max(0, rank));
  return Object.fromEntries(
    POWER_IDS.map((id) => [id, powerChance(POWERS[id].chance, at)])
  ) as Record<PowerId, number>;
}

/**
 * The share of each object (0..1) at each place of a race of `karts` (index 0:
 * first), at average luck (the table of ITEM.md: tools/item-chances.mjs)
 */
export function chanceTable(karts = CHANCE_KARTS): Record<PowerId, number>[] {
  return Array.from({ length: karts }, (_, i) => {
    const weights = powerWeights(karts < 2 ? 0.5 : i / (karts - 1));
    const total = POWER_IDS.reduce((sum, id) => sum + weights[id], 0);
    return Object.fromEntries(
      POWER_IDS.map((id) => [id, weights[id] / total])
    ) as Record<PowerId, number>;
  });
}

/** Average luck: no shift of the draw */
export const LUCK_NEUTRAL = 3;
/** How far one point of luck moves the draw towards the back's objects */
const LUCK_SHIFT = 0.06;

/**
 * An object drawn at random with these chances (`random` in [0, 1)). Luck above
 * average draws as if a little further back (more boosts and attacks), below as
 * if a little further ahead. `without`: objects not drawn (the UFO twice drawn).
 */
export function drawPower(
  rank: number,
  random = Math.random(),
  luck = LUCK_NEUTRAL,
  without: readonly PowerId[] = []
): PowerId {
  const weights = powerWeights(rank + (luck - LUCK_NEUTRAL) * LUCK_SHIFT);
  for (const id of without) {
    weights[id] = 0;
  }
  // (the first, its luck moving its draw back or not)
  for (const id of rank <= 0 ? POWER_IDS : []) {
    if (POWERS[id].chance.first === false) {
      weights[id] = 0;
    }
  }
  const total = POWER_IDS.reduce((sum, id) => sum + weights[id], 0);
  let left = random * total;
  for (const id of POWER_IDS) {
    left -= weights[id];
    if (left < 0) {
      return id;
    }
  }
  return [...POWER_IDS].reverse().find((id) => weights[id] > 0) ?? POWER_IDS[0];
}

/**
 * Share of the UFO in the "crazy" objects' draw (the others: 1 each): rare there
 * too, and twice a race at most like anywhere
 */
const CRAZY_UFO = 0.25;

/**
 * A "crazy" object (a battle's option): the attacks and the area ones only (the new
 * ones too), with even chances whatever the place, the UFO rarer
 */
export function drawCrazy(random = Math.random()): PowerId {
  const pool = POWER_IDS.filter((id) =>
    ["attack", "area"].includes(POWERS[id].kind)
  );
  const weight = (id: PowerId) => (id === "ufo" ? CRAZY_UFO : 1);
  let left = random * pool.reduce((sum, id) => sum + weight(id), 0);
  for (const id of pool) {
    left -= weight(id);
    if (left < 0) {
      return id;
    }
  }
  return pool.at(-1);
}

/**
 * A battle's place for the draw (no standings there): the share of its hearts
 * lost, from BATTLE_PLACE (all its hearts: about 3rd of 8, the attacks and the
 * areas of the middle) to 1 (none left: the catching-up objects)
 */
export const BATTLE_PLACE = 0.3;
export function battlePlace(hearts: number, most: number): number {
  const lost = most > 0 ? 1 - Math.min(most, Math.max(0, hearts)) / most : 0;
  return BATTLE_PLACE + (1 - BATTLE_PLACE) * lost;
}

/** An object's icon with `uses` left: three of them, two, then one */
export function powerIcon(id: PowerId, uses = POWERS[id].uses): string {
  const { icon, uses: full } = POWERS[id];
  if (full < 3 || uses >= 3) {
    return icon;
  }
  return icon.replace("-3.png", uses === 2 ? "-2.png" : ".png");
}
