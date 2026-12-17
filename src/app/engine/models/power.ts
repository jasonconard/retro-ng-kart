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
    hold: false,
    breakable: false,
  },
  lightning: {
    id: "lightning",
    name: "Foudre de guerre",
    driverId: "loki",
    icon: ICONS + "lightning.png",
    kind: "attack",
    uses: 1,
    description: "Un éclair frappe le kart visé, même loin devant",
    aim: "lock",
    back: false,
    hold: false,
    breakable: false,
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
    hold: false,
    breakable: false,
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
  },
  tripleStar: {
    id: "tripleStar",
    name: "Étoile filante ×3",
    driverId: "luna-star",
    icon: ICONS + "shooting-star.png",
    kind: "area",
    uses: 3,
    description: "3 étoiles tournent autour de toi ; chaque appui en lance une",
    aim: "line",
    back: true,
    hold: false,
    breakable: true,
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
  },
  missile: {
    id: "missile",
    name: "Missile",
    driverId: "captain-bolt",
    icon: ICONS + "missile.png",
    kind: "attack",
    uses: 1,
    description:
      "Un missile suit la piste jusqu'au kart devant toi (le dernier, si tu es premier)",
    aim: "lock",
    back: false,
    hold: false,
    breakable: false,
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
  },
};

export const POWER_IDS = Object.keys(POWERS) as PowerId[];

/**
 * An object drawn less often than the others of its kind (its share of their
 * chance): the UFO very rare (and twice a race at most: world/powers.ts UFO_MAX)
 */
const DRAW_SHARE: Partial<Record<PowerId, number>> = {
  tripleStar: 0.5,
  tripleMissile: 0.5,
  comet: 0.6,
  elekBall: 0.6,
  ufo: 0.12,
};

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
    POWER_IDS.map((id) => [id, byKind[POWERS[id].kind] * (DRAW_SHARE[id] ?? 1)])
  ) as Record<PowerId, number>;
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
