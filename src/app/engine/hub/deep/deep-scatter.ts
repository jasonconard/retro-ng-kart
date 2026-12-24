import { cityRooms } from "./city/city-places";
import {
  DEEP_CHESTS,
  DEEP_LIFTS,
  DEEP_PATHS,
  DEEP_ZONES,
  DeepZoneId,
  GATE_RADIUS,
  PASSAGE,
  PATH_MARKS,
  deepRandom,
  deepZoneAt,
  toLine,
  toPath,
  trenchAt,
} from "./deep-layout";
import { DEEP_FLATS, DeepGround } from "./deep-ground";
import { DEEP_FOLK } from "./deep-lore";

/** Un décor posé : son modèle, sa place, son hasard à lui */
export interface DeepDecor {
  kind: string;
  u: number;
  v: number;
  /** La hauteur de son pied (px) */
  z: number;
  turn: number;
  scale: number;
  seed: number;
  lean?: number;
  roll?: number;
  /** Semé là pour cette zone */
  zone?: DeepZoneId;
}

/** Une espèce semée dans une zone : combien, à quel écart, de quelle taille */
interface Sown {
  kind: string;
  count: number;
  gap: number;
  size: readonly [number, number];
  /** Sur une pente plus raide que ça : pas là (hauteur / distance) */
  slope?: number;
  /** Jusqu'où, en part du rayon de la zone (1,12 : un peu sur ses bords) */
  reach?: number;
  /** À cette distance au moins d'un chemin (px) */
  clear?: number;
}

export const SOWN: Partial<Record<DeepZoneId, readonly Sown[]>> = {
  coraux: [
    {
      kind: "arche",
      count: 4,
      gap: 150,
      size: [0.9, 1.2],
      slope: 0.3,
      clear: 70,
    },
    {
      kind: "piton",
      count: 13,
      gap: 90,
      size: [0.6, 1],
      reach: 1.2,
      clear: 60,
    },
    { kind: "table", count: 44, gap: 40, size: [0.8, 1.7] },
    { kind: "corail", count: 76, gap: 26, size: [0.8, 1.8] },
    { kind: "rosace", count: 46, gap: 24, size: [0.8, 1.7] },
    { kind: "cierge", count: 30, gap: 30, size: [0.8, 1.7] },
    { kind: "corne", count: 38, gap: 26, size: [0.9, 1.8] },
    { kind: "cerveau", count: 40, gap: 26, size: [0.7, 1.7] },
    { kind: "eponge", count: 46, gap: 26, size: [0.8, 1.6] },
    { kind: "eventail", count: 70, gap: 22, size: [0.8, 1.5] },
    { kind: "anemone", count: 60, gap: 20, size: [0.8, 1.4] },
    { kind: "benitier", count: 12, gap: 60, size: [0.8, 1.6], slope: 0.4 },
    { kind: "herbier", count: 90, gap: 14, size: [0.8, 1.4] },
    {
      kind: "etoile",
      count: 26,
      gap: 24,
      size: [0.8, 1.4],
      slope: 0.4,
      clear: 10,
    },
    {
      kind: "coquille",
      count: 30,
      gap: 18,
      size: [0.9, 1.5],
      clear: 8,
      slope: 0.25,
    },
  ],
  algues: [
    {
      kind: "piton",
      count: 9,
      gap: 100,
      size: [0.7, 1.1],
      reach: 1.2,
      clear: 60,
    },
    {
      kind: "laminaire",
      count: 210,
      gap: 24,
      size: [0.8, 1.25],
      reach: 1.1,
      clear: 36,
    },
    { kind: "ruban", count: 70, gap: 20, size: [0.9, 1.6] },
    { kind: "herbier", count: 170, gap: 14, size: [1, 1.8] },
    { kind: "roche", count: 34, gap: 40, size: [0.6, 1.5], reach: 1.15 },
    { kind: "eponge", count: 14, gap: 34, size: [0.8, 1.2] },
    { kind: "rosace", count: 14, gap: 34, size: [0.8, 1.4] },
    {
      kind: "coquille",
      count: 18,
      gap: 18,
      size: [0.9, 1.4],
      clear: 8,
      slope: 0.25,
    },
  ],
  ruines: [
    { kind: "roche", count: 24, gap: 50, size: [0.6, 1.4], reach: 1.15 },
    { kind: "corail", count: 18, gap: 34, size: [0.7, 1.2] },
    { kind: "corne", count: 16, gap: 34, size: [0.8, 1.4] },
    { kind: "rosace", count: 14, gap: 34, size: [0.8, 1.4] },
    {
      kind: "coquille",
      count: 16,
      gap: 18,
      size: [0.9, 1.4],
      clear: 8,
      slope: 0.25,
    },
    { kind: "herbier", count: 90, gap: 18, size: [0.9, 1.5] },
    {
      kind: "laminaire",
      count: 26,
      gap: 40,
      size: [0.6, 1],
      reach: 1.1,
      clear: 50,
    },
    { kind: "eventail", count: 22, gap: 40, size: [0.8, 1.3] },
    { kind: "etoile", count: 14, gap: 40, size: [0.8, 1.3], slope: 0.4 },
  ],
  epaves: [
    { kind: "roche", count: 24, gap: 50, size: [0.6, 1.6], reach: 1.15 },
    {
      kind: "piton",
      count: 6,
      gap: 120,
      size: [0.7, 1],
      reach: 1.2,
      clear: 70,
    },
    { kind: "herbier", count: 44, gap: 22, size: [0.8, 1.3] },
    { kind: "ruban", count: 20, gap: 34, size: [0.8, 1.3] },
    { kind: "rosace", count: 9, gap: 50, size: [0.8, 1.5] },
    {
      kind: "coquille",
      count: 26,
      gap: 18,
      size: [0.9, 1.5],
      clear: 8,
      slope: 0.25,
    },
    { kind: "eponge", count: 9, gap: 50, size: [0.8, 1.3] },
    {
      kind: "etoile",
      count: 18,
      gap: 40,
      size: [0.8, 1.4],
      slope: 0.4,
      clear: 10,
    },
  ],
  fosse: [
    { kind: "parasol", count: 30, gap: 60, size: [0.8, 1.6], slope: 0.5 },
    { kind: "lueur", count: 92, gap: 24, size: [0.8, 1.5], slope: 1.4 },
    { kind: "cheminee", count: 9, gap: 90, size: [0.8, 1.3], slope: 0.5 },
    { kind: "roche", count: 14, gap: 46, size: [0.7, 1.4], slope: 0.6 },
  ],
  village: [
    { kind: "corail", count: 14, gap: 26, size: [0.8, 1.4], reach: 0.96 },
    { kind: "rosace", count: 12, gap: 24, size: [0.8, 1.4], reach: 0.96 },
    { kind: "cierge", count: 6, gap: 40, size: [0.8, 1.3], reach: 0.96 },
    { kind: "eventail", count: 22, gap: 24, size: [0.9, 1.5], reach: 0.98 },
    { kind: "anemone", count: 18, gap: 22, size: [0.8, 1.2], reach: 0.95 },
    { kind: "herbier", count: 34, gap: 16, size: [0.8, 1.3], reach: 0.96 },
    { kind: "lueur", count: 10, gap: 30, size: [0.6, 0.9], reach: 0.95 },
  ],
  carrefour: [
    {
      kind: "piton",
      count: 4,
      gap: 110,
      size: [0.7, 1],
      reach: 1.5,
      clear: 70,
    },
    { kind: "corail", count: 14, gap: 32, size: [0.8, 1.4], reach: 1.2 },
    { kind: "corne", count: 10, gap: 32, size: [0.8, 1.5], reach: 1.2 },
    { kind: "rosace", count: 8, gap: 32, size: [0.8, 1.4], reach: 1.2 },
    { kind: "eventail", count: 16, gap: 30, size: [0.8, 1.3], reach: 1.2 },
    { kind: "herbier", count: 40, gap: 18, size: [0.8, 1.4], reach: 1.3 },
    { kind: "roche", count: 10, gap: 60, size: [0.7, 1.3], reach: 1.3 },
  ],
};

/**
 * L'assise d'une espèce large (px) : posée au plus bas de ce cercle, jamais un bord en
 * l'air sur une pente
 */
const FOOT: Record<string, number> = {
  roche: 14,
  piton: 18,
  cheminee: 14,
  cerveau: 8,
  table: 3,
  eponge: 6,
  parasol: 4,
  herbier: 5,
  ruban: 4,
  eventail: 3,
  benitier: 10,
};
/** La place gardée autour d'une espèce (px, au plus) ; l'arche : ses deux pieds */
const ROOM = 30;
const ROOMS: Record<string, number> = { arche: 62 };

/** La hauteur où poser un pied large de `r` en (u, v) */
export function footing(
  ground: DeepGround,
  u: number,
  v: number,
  r: number
): number {
  let low = ground.floorAt(u, v);
  for (let k = 0; r > 0 && k < 6; k++) {
    const a = k * 1.0472;
    low = Math.min(
      low,
      ground.floorAt(u + Math.cos(a) * r, v + Math.sin(a) * r)
    );
  }
  return low;
}

/** Une balise lumineuse tous les tant de px le long des chemins, d'un côté puis l'autre */
const BEACON_EVERY = 88;
const BEACON_ASIDE = 33;

/** La pente du fond en (u, v) */
function slopeAt(ground: DeepGround, u: number, v: number): number {
  const s = 10;
  return Math.hypot(
    (ground.floorAt(u + s, v) - ground.floorAt(u - s, v)) / (2 * s),
    (ground.floorAt(u, v + s) - ground.floorAt(u, v - s)) / (2 * s)
  );
}

/** Un registre des places prises */
class Taken {
  private readonly spots = new Map<number, [number, number, number][]>();

  free(u: number, v: number, gap: number): boolean {
    const i = Math.floor(u / 80);
    const j = Math.floor(v / 80);
    for (let y = j - 2; y <= j + 2; y++) {
      for (let x = i - 2; x <= i + 2; x++) {
        for (const [a, b, r] of this.spots.get(y * 100 + x) ?? []) {
          if (Math.hypot(a - u, b - v) < Math.max(gap, r)) {
            return false;
          }
        }
      }
    }
    return true;
  }

  take(u: number, v: number, r: number) {
    const key = Math.floor(v / 80) * 100 + Math.floor(u / 80);
    const cell = this.spots.get(key);
    if (cell) {
      cell.push([u, v, r]);
    } else {
      this.spots.set(key, [[u, v, r]]);
    }
  }
}

/** Les places gardées libres : les passages, les coffres, les places plates bâties */
function reserved(u: number, v: number, zone: DeepZoneId): boolean {
  for (const gate of DEEP_LIFTS) {
    if (Math.hypot(u - gate.u, v - gate.v) < GATE_RADIUS + 34) {
      return true;
    }
  }
  for (const chest of DEEP_CHESTS) {
    if (Math.hypot(u - chest.u, v - chest.v) < 24) {
      return true;
    }
  }
  if (DEEP_FOLK.some((one) => Math.hypot(u - one.u, v - one.v) < 42)) {
    return true;
  }
  if (toLine(PASSAGE, u, v).d < 62) {
    return true;
  }
  return DEEP_FLATS.some(
    (flat) =>
      Math.hypot(u - flat.u, v - flat.v) <
      flat.r * (zone === "village" ? 0.98 : 1.02)
  );
}

/** Tout ce qui est semé, toujours pareil ; ce qui est bâti : deep-places.ts */
export function deepScatter(
  ground: DeepGround,
  built: readonly { u: number; v: number; r: number }[] = []
): DeepDecor[] {
  const out: DeepDecor[] = [];
  const taken = new Taken();
  // (rien ne pousse en travers de la course sous-marine)
  const rooms = [...built, ...cityRooms(ground)];
  for (const [lot, zone] of DEEP_ZONES.entries()) {
    const dice = deepRandom(lot);
    // (les plus larges d'abord : après les petits, elles ne trouvaient plus de place)
    const sown = [...(SOWN[zone.id] ?? [])].sort((a, b) => b.gap - a.gap);
    for (const one of sown) {
      const reach = zone.r * (one.reach ?? 1.05);
      let left = one.count;
      for (let tries = one.count * 14; tries > 0 && left > 0; tries--) {
        const a = dice() * Math.PI * 2;
        const d = Math.sqrt(dice()) * reach;
        const u = zone.u + Math.cos(a) * d;
        const v = zone.v + Math.sin(a) * d;
        const [least, most] = one.size;
        const scale = least + (most - least) * dice();
        const turn = dice() * Math.PI * 2;
        if (
          reserved(u, v, zone.id) ||
          (zone.id === "fosse"
            ? trenchAt(u, v) > 0.98
            : trenchAt(u, v) < 1.12) ||
          toPath(u, v) < (one.clear ?? 34) ||
          slopeAt(ground, u, v) > (one.slope ?? 0.9) ||
          rooms.some((b) => Math.hypot(b.u - u, b.v - v) < b.r) ||
          !taken.free(u, v, one.gap)
        ) {
          continue;
        }
        taken.take(u, v, ROOMS[one.kind] ?? Math.min(ROOM, one.gap * 0.8));
        out.push({
          kind: one.kind,
          zone: zone.id,
          u,
          v,
          z: footing(ground, u, v, (FOOT[one.kind] ?? 0) * scale),
          turn,
          scale,
          seed: Math.floor(dice() * 1e6),
        });
        left--;
      }
    }
  }
  out.push(...beacons(ground));
  return out;
}

function beacons(ground: DeepGround): DeepDecor[] {
  const out: DeepDecor[] = [];
  for (const [n, path] of DEEP_PATHS.entries()) {
    let side = 1;
    let left = BEACON_EVERY / 2;
    for (let k = 0; k + 1 < path.length; k++) {
      const [au, av] = path[k];
      const [bu, bv] = path[k + 1];
      const long = Math.hypot(bu - au, bv - av);
      while (left < long) {
        const t = left / long;
        const u = au + (bu - au) * t - ((bv - av) / long) * BEACON_ASIDE * side;
        const v = av + (bv - av) * t + ((bu - au) / long) * BEACON_ASIDE * side;
        left += BEACON_EVERY;
        side = -side;
        if (
          deepZoneAt(u, v).id !== "fosse" &&
          !DEEP_FLATS.some((f) => Math.hypot(u - f.u, v - f.v) < f.r * 0.9)
        ) {
          out.push({
            kind: `balise-${PATH_MARKS[n]}`,
            u,
            v,
            z: ground.floorAt(u, v),
            turn: 0,
            scale: 1.2,
            seed: Math.round(u * 7 + v),
          });
        }
      }
      left -= long;
    }
  }
  return out;
}
