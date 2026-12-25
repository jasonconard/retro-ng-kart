/**
 * Ce que les pièces spéciales ajoutent à la piste construite : les rubans qui la
 * courbent (loopings, parois), ses plaques de vitesse, ses pièges. Des données aux
 * mêmes formats que celles des circuits de l'île, donc le même code les fait vivre
 * (hub-boost.ts, hub-features.ts, world/antigravity.ts).
 */
import type { CircuitTrap } from "../../traps/trap";
import type { AntiGravityRibbon } from "../../world/antigravity";
import type { BoostPad } from "../hub-boost";
import type { HubCircuitFeatures } from "../hub-features";
import {
  ASIDE,
  LOOP,
  Piece,
  TRACK_HALF,
  TRACK_RIM,
  WALL,
  isBent,
  isTrap,
  lengthOf,
  pathOf,
} from "./pieces";
import { trackPath } from "./track";
import { PlotBase, levelHeight } from "./track-line";

export interface TrackExtras {
  ribbons: AntiGravityRibbon[];
  pads: BoostPad[];
  traps: CircuitTrap[];
}

/**
 * Les pièges : sur moins de la moitié de la piste (en travers, en long), tous à un
 * rythme qu'on peut attendre (px, ms) ; d'une pièce à l'autre, un autre moment
 */
const PATCH = { width: 42, depth: 40 };
const SPIKES = { period: 2600, on: 1000 };
const PRESS = { period: 3400, top: 30 };
const SHOCK = { period: 2800, on: 1100, radius: 21 };
const PHASE = 700;
/** Un ruban ne prend que ce qui est à sa hauteur : une piste passe dessous (px) */
const RIBBON_WITHIN = 24;
/** Ce que le groupe de la piste couvre autour du milieu de l'île (px) */
const BOX = 640;

/** Le ruban d'un looping ou d'une paroi ; null : une pièce à plat */
export function ribbonOf(
  piece: Piece,
  base: PlotBase
): AntiGravityRibbon | null {
  if (!isBent(piece.kind)) {
    return null;
  }
  const lean = -piece.side * WALL.angle;
  return {
    kind: "ribbon",
    points: trackPath(piece).map(({ x, y, level }) => [
      base.x + x,
      base.y + y,
      levelHeight(base, level),
    ]),
    half: TRACK_HALF,
    curb: TRACK_RIM,
    within: RIBBON_WITHIN,
    shape:
      piece.kind === "loop"
        ? { type: "loop", radius: LOOP.radius }
        : {
            // (le bord du dehors levé, celui du dedans au sol)
            type: "bank",
            half: TRACK_HALF + TRACK_RIM,
            angles: [
              [0, 0],
              [WALL.ease, lean],
              [1 - WALL.ease, lean],
              [1, 0],
            ],
          },
  };
}

/** Un point de la piste au milieu d'une pièce, à cette distance de son axe (px) */
export function middleOf(
  piece: Piece,
  base: PlotBase,
  aside = 0
): { x: number; y: number; h: number; dir: number } {
  const [, middle] = pathOf(piece, lengthOf(piece) / 2);
  const angle = (middle.dir * Math.PI) / 180;
  return {
    x: base.x + middle.x + Math.cos(angle) * aside,
    y: base.y + middle.y - Math.sin(angle) * aside,
    h: levelHeight(base, middle.level),
    dir: middle.dir,
  };
}

function padOf(piece: Piece, base: PlotBase): BoostPad {
  const { x, y, h, dir } = middleOf(piece, base, piece.side * ASIDE);
  // (le cap d'une plaque : atan2(dy, dx) sur la carte)
  return [x, y, 90 - dir, h, h];
}

/** Le piège d'une pièce ; null : elle n'en a pas */
function trapOf(piece: Piece, base: PlotBase): CircuitTrap | null {
  if (!isTrap(piece.kind)) {
    return null;
  }
  const { x, y, h: level, dir } = middleOf(piece, base, piece.side * ASIDE);
  const at = { x, y, level };
  // (sa largeur en travers de la piste, sa propre abscisse vers la gauche)
  const patch = { ...at, ...PATCH, angle: -dir };
  const phaseIn = (period: number) => (piece.id * PHASE) % period;
  switch (piece.kind) {
    case "spikes": {
      return {
        type: "spikes",
        ...patch,
        ...SPIKES,
        phase: phaseIn(SPIKES.period),
      };
    }
    case "press": {
      return {
        type: "crusher",
        ...patch,
        ...PRESS,
        rail: piece.side < 0 ? -1 : 1,
        phase: phaseIn(PRESS.period),
      };
    }
    default: {
      return { type: "arc", ...at, ...SHOCK, phase: phaseIn(SHOCK.period) };
    }
  }
}

export function trackExtras(
  pieces: readonly Piece[],
  base: PlotBase
): TrackExtras {
  return {
    ribbons: pieces.flatMap((piece) => ribbonOf(piece, base) ?? []),
    pads: pieces
      .filter(({ kind }) => kind === "boost")
      .map((piece) => padOf(piece, base)),
    traps: pieces.flatMap((piece) => trapOf(piece, base) ?? []),
  };
}

/** Les mécaniques de la piste, comme celles d'un circuit de l'île ; null : aucune */
export function trackFeatures(
  { ribbons, traps }: TrackExtras,
  base: PlotBase,
  id = "archipel"
): HubCircuitFeatures | null {
  if (ribbons.length === 0 && traps.length === 0) {
    return null;
  }
  return {
    id,
    name: "Mon archipel",
    box: [base.x - BOX, base.y - BOX, base.x + BOX, base.y + BOX],
    traps,
    conveyors: [],
    ...(ribbons.length > 0 ? { antiGravity: ribbons } : {}),
  };
}
