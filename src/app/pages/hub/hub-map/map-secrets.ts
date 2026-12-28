import { ALOFT_PLACES } from "../../../engine/hub/aloft/aloft-places";
import type { PlaceRecord } from "../../../engine/hub/carnet/carnet.service";
import {
  DEEP_GATES,
  deepZone,
  deepZoneName,
} from "../../../engine/hub/deep/deep-layout";
import { GROTTO_GATES } from "../../../engine/hub/grotto/grotto-deep";
import {
  SKY_ISLETS,
  UPDRAFTS,
} from "../../../engine/hub/progression/glide-places";
import {
  LIFT_FOOT_AT,
  SKY_ISLES,
  type SkyIsleId,
} from "../../../engine/hub/sky-garden/sky-isles";
import type { MapPoi } from "./map-poi";

/**
 * Ce que la carte laisse deviner, dès le début et sans un mot : une TACHE SOMBRE en mer à
 * chaque passage vers le grand fond ; les ÎLES DU CIEL, leurs nuages, leur
 * ombre au sol (elles sont en hauteur), et de près les ventilateurs d'où l'on y monte.
 * Dessiné par-dessus l'image de l'île, sous les icônes. Une fois le lieu trouvé, il a en
 * plus son icône et son nom (secretPois). Coquilleville n'a pas de tache : elle se cherche.
 */

/** Le rayon d'une tache (px de carte) : la mer est libre à 415 px au moins autour */
export const STAIN_RADIUS = 540;
/** Une île du ciel : tant de px d'écran au moins, quel que soit le zoom */
const ISLET_LEAST = 6.5;
/** … et une tache au moins ce rayon : on la remarque carte entière */
const STAIN_LEAST = 23;
/** Les ventilateurs se voient à partir de ce zoom */
export const FAN_ZOOM = 5;

/** Les lobes d'une tache : leur écart (part du rayon), leur angle, leur rayon */
const LOBES = [
  [0, 0, 0.78],
  [0.34, 0.4, 0.6],
  [0.38, 1.9, 0.52],
  [0.3, 3.1, 0.62],
  [0.42, 4.3, 0.46],
  [0.36, 5.4, 0.54],
] as const;
/** Les nuages au pied d'une île : où (en rayons d'île), leur largeur, leur hauteur */
const PUFFS = [
  [-0.95, 0.85, 0.52, 0.26],
  [0.9, 0.95, 0.58, 0.28],
  [-0.32, 1.18, 0.62, 0.3],
  [0.36, 1.28, 0.52, 0.26],
] as const;

/** Où l'on monte dans le ciel : les courants qui partent du sol */
const GROUND_FANS = UPDRAFTS.filter(
  (draft) => !SKY_ISLETS.some((one) => one.top === draft.base)
);

/** Le ventilateur au sol par où l'on rejoint une île */
function wayUp(id: string): { x: number; y: number } {
  const own = GROUND_FANS.find((draft) => draft.id === `vers-${id}`);
  const { x, y } = own ?? GROUND_FANS.find((one) => one.id === "gres-gorge")!;
  return { x, y };
}

/** Les îles du ciel et les passages déjà trouvés : leur icône, leur nom */
export function secretPois(
  places: Readonly<Record<string, Pick<PlaceRecord, "points">>>,
  zones: ReadonlySet<string>,
  english: boolean,
  catalog: readonly {
    id: string;
    points: readonly { x: number; y: number }[];
  }[]
): MapPoi[] {
  const pois: MapPoi[] = [];
  for (const { id, name, nameEn } of ALOFT_PLACES) {
    const islet = SKY_ISLETS.find((one) => one.id === id)!;
    const found = catalog.some((place) =>
      place.points.some(
        (point, k) =>
          point.x === islet.x &&
          point.y === islet.y &&
          (place.points.length > 1
            ? places[place.id]?.points.includes(k)
            : place.id in places)
      )
    );
    if (found) {
      pois.push({
        id: `sky-${id}`,
        kind: "sky",
        name: english ? nameEn : name,
        x: islet.x,
        y: islet.y,
        rank: 1,
        land: wayUp(id),
      });
    }
  }
  for (const gate of DEEP_GATES) {
    if (zones.has(gate.zone)) {
      pois.push({
        id: `deep-${gate.id}`,
        kind: "deep",
        name: deepZoneName(deepZone(gate.zone), english),
        ...gate.sea,
        rank: 1,
      });
    }
  }
  return pois;
}

/** Les Jardins suspendus : leurs îles déjà foulées ; on y monte par leur grand courant */
export function gardenPois(
  found: readonly SkyIsleId[],
  english: boolean
): MapPoi[] {
  return SKY_ISLES.filter(({ id }) => found.includes(id)).map(
    ({ id, name, nameEn, x, y }) => ({
      id: `garden-${id}`,
      kind: "sky",
      name: english ? nameEn : name,
      x,
      y,
      rank: id === "jardins" ? 1 : 2,
      land: { x: LIFT_FOOT_AT.x, y: LIFT_FOOT_AT.y - 170 },
    })
  );
}

/** Les îles du ciel : l'archipel et les Jardins suspendus, la plus haute dessus */
const ISLETS: readonly { x: number; y: number; radius: number }[] = [
  ...SKY_ISLETS,
  ...[...SKY_ISLES].sort((a, b) => a.top - b.top),
];

/** De la carte (px) au canevas ; `scale` : px du canevas par px de carte */
export interface MapPen {
  ctx: CanvasRenderingContext2D;
  at: (x: number, y: number) => [number, number];
  scale: number;
  /** Px du canevas par px CSS */
  ratio: number;
  zoom: number;
}

const TAU = Math.PI * 2;

function disc(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  r: number,
  color: string | CanvasGradient
) {
  ctx.beginPath();
  ctx.arc(x, y, r, 0, TAU);
  ctx.fillStyle = color;
  ctx.fill();
}

/** Les taches sombres des passages, un tourbillon pâle en leur milieu */
export function drawPassages({ ctx, at, scale, ratio }: MapPen) {
  const r = Math.max(STAIN_LEAST * ratio, STAIN_RADIUS * scale);
  for (const [n, { sea }] of [...DEEP_GATES, GROTTO_GATES[0]].entries()) {
    const [x, y] = at(sea.x, sea.y);
    for (const [away, angle, size] of LOBES) {
      const a = angle + n * 1.7;
      const lx = x + Math.cos(a) * away * r;
      const ly = y + Math.sin(a) * away * r;
      const shade = ctx.createRadialGradient(lx, ly, 0, lx, ly, size * r);
      shade.addColorStop(0, "rgba(6, 18, 52, 0.6)");
      shade.addColorStop(0.55, "rgba(6, 18, 52, 0.36)");
      shade.addColorStop(1, "rgba(6, 18, 52, 0)");
      disc(ctx, lx, ly, size * r, shade);
    }
    ctx.strokeStyle = "rgba(176, 222, 255, 0.5)";
    ctx.lineWidth = Math.max(ratio, r * 0.035);
    ctx.lineCap = "round";
    for (let arm = 0; arm < 3; arm++) {
      ctx.beginPath();
      for (let k = 0; k <= 12; k++) {
        const a = n + (arm / 3) * TAU + k * 0.2;
        const away = r * (0.07 + 0.027 * k);
        ctx.lineTo(x + Math.cos(a) * away, y + Math.sin(a) * away);
      }
      ctx.stroke();
    }
  }
}

/** Les îles du ciel (leur liste monte : la plus haute dessus), de près leurs ventilateurs */
export function drawSky(pen: MapPen, awake: (treasure: string) => boolean) {
  const { ctx, at, scale, ratio } = pen;
  const spots = ISLETS.map((islet) => {
    const [x, y] = at(islet.x, islet.y);
    return { x, y, r: ISLET_LEAST * ratio + islet.radius * scale, islet };
  });
  // (toutes les ombres d'abord : aucune ne tombe sur une île voisine)
  for (const { x, y, r } of spots) {
    oval(
      ctx,
      x + r * 0.5,
      y + r * 2.4,
      r * 1.05,
      r * 0.45,
      "rgba(8, 14, 30, 0.42)"
    );
  }
  if (pen.zoom >= FAN_ZOOM) {
    for (const draft of GROUND_FANS) {
      if (!draft.needs || awake(draft.needs)) {
        drawFan(ctx, ...at(draft.x, draft.y), 7 * ratio);
      }
    }
  }
  for (const { x, y, r } of spots) {
    // (vue un peu de côté : son herbe, son rocher en pointe, les nuages à son pied)
    ctx.beginPath();
    ctx.moveTo(x - r, y);
    ctx.lineTo(x - r * 0.55, y + r * 0.75);
    ctx.lineTo(x + r * 0.05, y + r * 1.35);
    ctx.lineTo(x + r * 0.5, y + r * 0.7);
    ctx.lineTo(x + r, y);
    ctx.closePath();
    ctx.fillStyle = "#7a5b46";
    ctx.fill();
    oval(ctx, x, y, r, r * 0.5, "#f4ffe0");
    oval(ctx, x, y, r * 0.9, r * 0.42, "#7cc94a");
    for (const [u, v, wide, tall] of PUFFS) {
      oval(ctx, x + u * r, y + v * r, wide * r, tall * r, "#ffffff");
    }
  }
}

function oval(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  wide: number,
  tall: number,
  color: string
) {
  ctx.beginPath();
  ctx.ellipse(x, y, wide, tall, 0, 0, TAU);
  ctx.fillStyle = color;
  ctx.fill();
}

function drawFan(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  r: number
) {
  disc(ctx, x, y, r, "#ffc83d");
  disc(ctx, x, y, r * 0.82, "#2c343a");
  ctx.fillStyle = "#ffffff";
  for (let k = 0; k < 3; k++) {
    const a = (k / 3) * TAU;
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.arc(x, y, r * 0.7, a, a + 0.9);
    ctx.closePath();
    ctx.fill();
  }
}
