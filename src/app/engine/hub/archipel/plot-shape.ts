/**
 * La forme des îles construites, chacune la sienne, dans un terrain de 2 048 px : une
 * côte en étoile autour de son milieu (un seul rayon par direction), la mer tout autour.
 * Toutes ont à peu près la même surface, et la même côte au nord : le ponton de la
 * navette. Repères : px depuis le milieu, y vers le sud ; angles en radians, 0 = est,
 * dans le sens des aiguilles d'une montre.
 */

export const PLOT_SIZE = 2048;

/** La côte d'une île : son rang parmi les emplacements (plot.ts) */
export type Coast = number;

/** La côte au nord, la même partout (px) ; le pied du ponton, un peu dans le sable */
const NORTH = 920;
export const DOCK_Y = -(NORTH - 24);

/**
 * Seize rayons (px) par côte : est, puis tous les 22,5° par le sud, l'ouest et le nord.
 * Les constructions déjà enregistrées tiennent dessus : ne plus y toucher
 */
const RADII: readonly (readonly number[])[] = [
  // Le galet
  [
    930, 960, 1010, 960, 920, 925, 940, 930, 925, 930, 925, 920, 920, 960, 990,
    950,
  ],
  // Le haricot : une baie à l'est
  [
    470, 640, 1130, 1010, 900, 960, 1090, 960, 870, 890, 960, 950, 920, 1000,
    1150, 700,
  ],
  // Le fer à cheval : une baie au sud
  [
    930, 980, 880, 640, 360, 640, 890, 985, 930, 985, 1040, 960, 920, 960, 1040,
    985,
  ],
  // L'étoile : trois caps, deux baies
  [
    850, 960, 1250, 900, 620, 760, 1160, 960, 700, 820, 1240, 985, 920, 900,
    900, 850,
  ],
  // La feuille : en longueur, du nord-ouest au sud-est
  [
    890, 985, 1240, 960, 800, 770, 790, 760, 740, 880, 1210, 985, 920, 850, 750,
    770,
  ],
];

const TURN = 2 * Math.PI;
/** De petites avancées tout du long, sauf devant le ponton (px, rad) */
const RIPPLE = 9;
const CALM = 0.35;

const RING = 192;
/** Au large de la côte, là où elle est de biais : au plus autant de fois plus loin */
const SLANT = 1.6;

const about = (angle: number) => ((angle % TURN) + TURN) % TURN;

/** Le rayon de la côte dans cette direction */
function radiusAt(coast: Coast, angle: number): number {
  const radii = RADII[coast];
  const turn = about(angle);
  const u = (turn / TURN) * radii.length;
  const i = Math.floor(u);
  const t = u - i;
  const [a, b, c, d] = [-1, 0, 1, 2].map(
    (k) => radii[(i + k + radii.length) % radii.length]
  );
  const curve =
    2 * b +
    (c - a) * t +
    (2 * a - 5 * b + 4 * c - d) * t * t +
    (3 * b - a - 3 * c + d) * t * t * t;
  const away = (turn - 0.75 * TURN) / CALM;
  return (
    curve / 2 + RIPPLE * Math.sin(7 * turn + 1) * (1 - Math.exp(-away * away))
  );
}

/** Les coins de chaque côte, faits une fois */
const rings: (Float64Array | undefined)[] = [];
function ringOf(coast: Coast): Float64Array {
  let ring = rings[coast];
  if (!ring) {
    ring = new Float64Array((RING + 1) * 2);
    for (let k = 0; k <= RING; k++) {
      const angle = ((k % RING) / RING) * TURN;
      const radius = radiusAt(coast, angle);
      ring[k * 2] = Math.cos(angle) * radius;
      ring[k * 2 + 1] = Math.sin(angle) * radius;
    }
    rings[coast] = ring;
  }
  return ring;
}

/** La distance à la côte (px) : positive à terre, négative en mer */
export function shoreDistance(coast: Coast, x: number, y: number): number {
  const ring = ringOf(coast);
  let least = Infinity;
  for (let k = 0; k < RING * 2; k += 2) {
    const [ax, ay] = [ring[k], ring[k + 1]];
    const dx = ring[k + 2] - ax;
    const dy = ring[k + 3] - ay;
    const along = ((x - ax) * dx + (y - ay) * dy) / (dx * dx + dy * dy);
    const t = along < 0 ? 0 : along > 1 ? 1 : along;
    const px = x - ax - dx * t;
    const py = y - ay - dy * t;
    const square = px * px + py * py;
    if (square < least) {
      least = square;
    }
  }
  // (à terre : du côté du milieu du morceau de côte dans cette direction)
  const k = Math.min(
    RING - 1,
    Math.floor((about(Math.atan2(y, x)) / TURN) * RING)
  );
  const [ax, ay, bx, by] = ring.subarray(k * 2, k * 2 + 4);
  const inside = (bx - ax) * (y - ay) - (by - ay) * (x - ax) >= 0;
  return inside ? Math.sqrt(least) : -Math.sqrt(least);
}

/** Le point à `past` px au large de la côte, dans cette direction (rad) */
export function offShore(
  coast: Coast,
  angle: number,
  past: number
): { x: number; y: number } {
  const radius = radiusAt(coast, angle);
  const step = 0.02;
  const slope =
    (radiusAt(coast, angle + step) - radiusAt(coast, angle - step)) /
    (2 * step * radius);
  const reach = radius + past * Math.min(SLANT, Math.hypot(1, slope));
  return { x: Math.cos(angle) * reach, y: Math.sin(angle) * reach };
}
