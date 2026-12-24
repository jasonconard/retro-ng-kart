import type { IslandPlatform } from "../hub-platforms";
import { SKY_ISLETS } from "../progression/glide-places";
import { type SkyIslet, moundRise } from "../progression/glider";

/**
 * Ce qu'on trouve sur les îles du ciel (progression/glide-places.ts) : ce qui arrête le
 * kart, les trésors, leur nom. De simples données, dans le repère de chaque île (u vers
 * l'est, v vers le sud, px depuis son milieu) ; le dessin les reprend (aloft-models.ts).
 */

/** Un obstacle rond : un tronc, une tour. On peut se poser sur son dessus */
export interface AloftSolid {
  u: number;
  v: number;
  r: number;
  /** Sa hauteur au-dessus de l'herbe de l'île (px) */
  tall: number;
}

export interface AloftPlace {
  /** L'île (SKY_ISLETS) */
  id: string;
  /** Le nom affiché quand on y est */
  name: string;
  nameEn: string;
  solids: readonly AloftSolid[];
  chest?: { u: number; v: number; turn: number; coins: number; name: string };
  /** Où poser le kart d'essai (hubDebug.ciel), dans quel sens (degrés : 0 sud, 90 est) */
  spot: { u: number; v: number; way: number };
}

/** Les colonnes du temple du dragon (certaines brisées) : leur hauteur, en rond */
export const TEMPLE_COLUMNS = [44, 44, 16, 44, 30, 44, 9, 44] as const;
export const TEMPLE_RING = 52;

export const ALOFT_PLACES: readonly AloftPlace[] = [
  {
    id: "gres-nuage",
    name: "Le Perron des Nuages",
    nameEn: "Cloud Doorstep",
    solids: [{ u: 30, v: -46, r: 3, tall: 26 }],
    spot: { u: 10, v: 0, way: 285 },
  },
  {
    id: "gres-jardin",
    name: "Le Jardin des Brumes",
    nameEn: "Misty Garden",
    solids: [
      { u: 0, v: 0, r: 13, tall: 12 },
      { u: 50, v: 38, r: 5, tall: 46 },
    ],
    chest: { u: 44, v: -40, turn: 0.8, coins: 60, name: "Le pot à semis" },
    spot: { u: 40, v: 0, way: 270 },
  },
  {
    id: "gres-moulin",
    name: "Le Moulin des Courants d'air",
    nameEn: "Draughty Mill",
    solids: [{ u: -22, v: 24, r: 19, tall: 62 }],
    chest: { u: -46, v: -26, turn: 5.6, coins: 60, name: "Le sac de vent" },
    spot: { u: 30, v: 20, way: 60 },
  },
  {
    id: "gres-cascade",
    name: "La Source tombée du ciel",
    nameEn: "Spring from the Sky",
    solids: [
      { u: -34, v: -40, r: 22, tall: 42 },
      { u: 8, v: -56, r: 14, tall: 26 },
    ],
    chest: { u: -66, v: -18, turn: 0.4, coins: 80, name: "Le trésor mouillé" },
    spot: { u: -10, v: 40, way: 90 },
  },
  {
    id: "gres-cerisier",
    name: "Le Cerisier des Hauteurs",
    nameEn: "High Cherry Tree",
    solids: [{ u: -12, v: -14, r: 8, tall: 96 }],
    chest: {
      u: -44,
      v: 22,
      turn: 2.4,
      coins: 80,
      name: "La boîte à pique-nique",
    },
    spot: { u: 30, v: 30, way: 30 },
  },
  {
    id: "gres-temple",
    name: "Le Temple du Dragon",
    nameEn: "Dragon Temple",
    solids: [
      ...TEMPLE_COLUMNS.map((tall, k) => {
        const a = ((k + 0.5) / TEMPLE_COLUMNS.length) * Math.PI * 2;
        return {
          u: Math.round(Math.cos(a) * TEMPLE_RING),
          v: Math.round(Math.sin(a) * TEMPLE_RING),
          r: 5,
          tall: tall + 12,
        };
      }),
      { u: 0, v: 0, r: 13, tall: 34 },
      // (le torii, face à l'ouest d'où l'on arrive)
      { u: -98, v: -22, r: 4, tall: 52 },
      { u: -98, v: 22, r: 4, tall: 52 },
    ],
    chest: {
      u: 28,
      v: 0,
      turn: Math.PI,
      coins: 250,
      name: "L'offrande au dragon",
    },
    spot: { u: -76, v: 0, way: 90 },
  },
  {
    id: "nid",
    name: "Le Nid de montgolfières",
    nameEn: "Balloon Nest",
    solids: [{ u: 0, v: 0, r: 14, tall: 34 }],
    chest: { u: 38, v: 26, turn: 2, coins: 120, name: "Le nid douillet" },
    spot: { u: -40, v: -10, way: 90 },
  },
  {
    id: "phare-perche",
    name: "Le Phare perché",
    nameEn: "Perched Lighthouse",
    solids: [
      { u: -18, v: -20, r: 15, tall: 100 },
      { u: 22, v: -30, r: 12, tall: 24 },
    ],
    chest: {
      u: -48,
      v: 14,
      turn: 0.6,
      coins: 120,
      name: "La caisse du gardien",
    },
    spot: { u: 30, v: 24, way: 300 },
  },
  {
    id: "observatoire",
    name: "L'Observatoire des Nuages",
    nameEn: "Cloud Observatory",
    solids: [
      { u: -20, v: -20, r: 30, tall: 36 },
      { u: 46, v: -34, r: 4, tall: 58 },
    ],
    chest: { u: -56, v: 32, turn: 1, coins: 150, name: "La boîte à étoiles" },
    spot: { u: 44, v: 26, way: 300 },
  },
];

const ISLETS = new Map(SKY_ISLETS.map((one) => [one.id, one]));

export function skyIslet(id: string): SkyIslet {
  return ISLETS.get(id)!;
}

export function aloftPlace(id: string): AloftPlace {
  return ALOFT_PLACES.find((one) => one.id === id)!;
}

/** Un point d'une île sur la carte, à la hauteur de son herbe */
export function aloftSpot(
  id: string,
  u: number,
  v: number
): { x: number; y: number; h: number } {
  const islet = skyIslet(id);
  return {
    x: islet.x + u,
    y: islet.y + v,
    h: islet.top + moundRise(islet, Math.hypot(u, v)),
  };
}

/** À cette hauteur sous l'herbe, on est encore « sur » l'île (px) ; au-dessus aussi */
const UNDER = 6;
const OVER = 160;

/** L'île du ciel sous un kart (null : aucune) */
export function aloftAt(x: number, y: number, h: number): SkyIslet | null {
  for (const islet of SKY_ISLETS) {
    if (
      Math.hypot(x - islet.x, y - islet.y) <= islet.radius &&
      h >= islet.top - UNDER &&
      h < islet.top + OVER
    ) {
      return islet;
    }
  }
  return null;
}

/** Une marche se monte (hub-platforms.ts PLATFORM_STEP) */
const STEP = 6;

/** Un obstacle d'une île arrête un kart à cette hauteur (hub-tunnels.ts) */
export function aloftWall(x: number, y: number, h: number): boolean {
  const islet = aloftAt(x, y, h);
  if (!islet) {
    return false;
  }
  const { solids } = aloftPlace(islet.id);
  const u = x - islet.x;
  const v = y - islet.y;
  return solids.some(
    (one) =>
      h < islet.top + one.tall - STEP &&
      Math.hypot(u - one.u, v - one.v) <= one.r
  );
}

/** Le dessus des obstacles : un kart tombé là s'y pose, et en redescend */
export function aloftLids(): IslandPlatform[] {
  return ALOFT_PLACES.flatMap((place) => {
    const { x, y, top } = skyIslet(place.id);
    return place.solids.map(({ u, v, r, tall }) => ({
      a: [x + u - r, y + v, top + tall] as [number, number, number],
      b: [x + u + r, y + v, top + tall] as [number, number, number],
      half: r,
    }));
  });
}

/** Un coffre s'ouvre à cette distance (px) */
export const CHEST_REACH = 14;

/** Le trésor à portée d'un kart posé (null : aucun) */
export function aloftChestAt(
  x: number,
  y: number,
  h: number
): AloftPlace | null {
  const islet = aloftAt(x, y, h);
  const place = islet && aloftPlace(islet.id);
  if (!place?.chest) {
    return null;
  }
  const at = aloftSpot(place.id, place.chest.u, place.chest.v);
  return Math.hypot(x - at.x, y - at.y) < CHEST_REACH &&
    Math.abs(h - at.h) < STEP
    ? place
    : null;
}
