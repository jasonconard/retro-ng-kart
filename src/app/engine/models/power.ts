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
  | "snatch";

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
}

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
  },
  lightning: {
    id: "lightning",
    name: "Foudre de guerre",
    driverId: "loki",
    icon: ICONS + "lightning.png",
    kind: "attack",
    uses: 1,
    description: "Un éclair frappe le kart proche devant",
    aim: "lock",
    back: false,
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
  },
  magicHat: {
    id: "magicHat",
    name: "Chapeau magique",
    driverId: "hat-trick",
    icon: ICONS + "magic-hat.png",
    kind: "attack",
    uses: 1,
    description: "Échange ta place avec le kart proche devant",
    aim: "line",
    back: false,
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
  },
  potion: {
    id: "potion",
    name: "Potion douteuse",
    driverId: "nonna-nitro",
    icon: ICONS + "potion.png",
    kind: "trap",
    uses: 1,
    description: "Posée derrière toi : une fumée qui trouble la vue",
    aim: "lob",
    back: true,
  },
  rock: {
    id: "rock",
    name: "Rocher explosif",
    driverId: "rex-rumble",
    icon: ICONS + "rock.png",
    kind: "attack",
    uses: 1,
    description: "Lancé devant toi, il explose",
    aim: "lob",
    back: false,
  },
  shuriken: {
    id: "shuriken",
    name: "Shuriken",
    driverId: "ninja-drift",
    icon: ICONS + "shuriken.png",
    kind: "attack",
    uses: 3,
    description: "3 lancers droit devant",
    aim: "line",
    back: true,
  },
  burger: {
    id: "burger",
    name: "Hamburger",
    driverId: "chef-pepper",
    icon: ICONS + "burger.png",
    kind: "boost",
    uses: 1,
    description: "Une longue poussée de vitesse",
    aim: "none",
    back: false,
  },
  shootingStar: {
    id: "shootingStar",
    name: "Étoile filante",
    driverId: "luna-star",
    icon: ICONS + "shooting-star.png",
    kind: "area",
    uses: 1,
    description: "Une pluie d'étoiles tout autour de toi (2 s)",
    aim: "line",
    back: true,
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
  },
};

export const POWER_IDS = Object.keys(POWERS) as PowerId[];

/**
 * Chances of each object by the place in the race (0: first, 1: last): the leaders
 * get traps and defenses, the last ones boosts and attacks
 */
export function powerWeights(rank: number): Record<PowerId, number> {
  const back = Math.min(1, Math.max(0, rank));
  const front = 1 - back;
  const byKind: Record<PowerKind, number> = {
    boost: 0.4 + 1.6 * back,
    attack: 0.6 + 1 * back,
    trap: 0.6 + 1.2 * front,
    defense: 0.5 + 1 * front,
    area: 0.8,
  };
  return Object.fromEntries(
    POWER_IDS.map((id) => [id, byKind[POWERS[id].kind]])
  ) as Record<PowerId, number>;
}

/** Average luck: no shift of the draw */
export const LUCK_NEUTRAL = 3;
/** How far one point of luck moves the draw towards the back's objects */
const LUCK_SHIFT = 0.06;

/**
 * An object drawn at random with these chances (`random` in [0, 1)). Luck above
 * average draws as if a little further back (more boosts and attacks), below as
 * if a little further ahead.
 */
export function drawPower(
  rank: number,
  random = Math.random(),
  luck = LUCK_NEUTRAL
): PowerId {
  const weights = powerWeights(rank + (luck - LUCK_NEUTRAL) * LUCK_SHIFT);
  const total = POWER_IDS.reduce((sum, id) => sum + weights[id], 0);
  let left = random * total;
  for (const id of POWER_IDS) {
    left -= weights[id];
    if (left < 0) {
      return id;
    }
  }
  return POWER_IDS.at(-1);
}
