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
  },
  lightning: {
    id: "lightning",
    name: "Foudre de guerre",
    driverId: "loki",
    icon: ICONS + "lightning.png",
    kind: "attack",
    uses: 1,
    description: "Un éclair frappe le kart proche devant",
  },
  carrot: {
    id: "carrot",
    name: "Carotte turbo",
    driverId: "tooney",
    icon: ICONS + "carrot.png",
    kind: "boost",
    uses: 1,
    description: "Un coup de vitesse",
  },
  magicHat: {
    id: "magicHat",
    name: "Chapeau magique",
    driverId: "hat-trick",
    icon: ICONS + "magic-hat.png",
    kind: "attack",
    uses: 1,
    description: "Échange ta place avec le kart proche devant",
  },
  oil: {
    id: "oil",
    name: "Trace d'huile",
    driverId: "turbo-tina",
    icon: ICONS + "oil.png",
    kind: "trap",
    uses: 1,
    description: "Une flaque derrière toi fait glisser les autres (20 s)",
  },
  shield: {
    id: "shield",
    name: "Bouclier électrique",
    driverId: "captain-bolt",
    icon: ICONS + "shield.png",
    kind: "defense",
    uses: 1,
    description: "Bloque une attaque ou un contact (10 s)",
  },
  potion: {
    id: "potion",
    name: "Potion douteuse",
    driverId: "nonna-nitro",
    icon: ICONS + "potion.png",
    kind: "trap",
    uses: 1,
    description: "Posée derrière toi : une fumée qui trouble la vue",
  },
  rock: {
    id: "rock",
    name: "Rocher explosif",
    driverId: "rex-rumble",
    icon: ICONS + "rock.png",
    kind: "attack",
    uses: 1,
    description: "Lancé devant toi, il explose",
  },
  shuriken: {
    id: "shuriken",
    name: "Shuriken",
    driverId: "ninja-drift",
    icon: ICONS + "shuriken.png",
    kind: "attack",
    uses: 3,
    description: "3 lancers droit devant",
  },
  burger: {
    id: "burger",
    name: "Hamburger",
    driverId: "chef-pepper",
    icon: ICONS + "burger.png",
    kind: "boost",
    uses: 1,
    description: "Une longue poussée de vitesse",
  },
  shootingStar: {
    id: "shootingStar",
    name: "Étoile filante",
    driverId: "luna-star",
    icon: ICONS + "shooting-star.png",
    kind: "area",
    uses: 1,
    description: "Une pluie d'étoiles tout autour de toi (2 s)",
  },
  snatch: {
    id: "snatch",
    name: "Vol à l'arraché",
    driverId: "punk-fox",
    icon: ICONS + "snatch.png",
    kind: "attack",
    uses: 1,
    description: "Vole l'objet du kart proche devant",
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
