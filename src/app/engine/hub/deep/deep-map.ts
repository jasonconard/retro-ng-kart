import {
  DEEP_SIZE,
  DEEP_ZONES,
  PASSAGE,
  deepZone,
  toLine,
  toPath,
  trenchAt,
} from "./deep-layout";
import { DeepGround } from "./deep-ground";

/**
 * La carte du grand fond, dessinée d'après ses hauteurs : une fois (deepMapImage), puis
 * autour du kart (la mini-carte) ou en entier (la pause, onglet Carte).
 */

/** La taille du dessin (px), un point tous les 10 px du fond */
export const DEEP_MAP_SIZE = 360;

const ROCK = [30, 44, 66];
/** Du plus profond au plus haut */
const RAMP: readonly (readonly [number, number, number, number])[] = [
  [-580, 30, 24, 84],
  [-430, 56, 52, 130],
  [-300, 38, 104, 158],
  [-225, 74, 158, 176],
  [-150, 214, 200, 146],
  [-70, 128, 150, 142],
  [0, 62, 82, 104],
];

function tone(h: number): [number, number, number] {
  for (let k = 0; k + 1 < RAMP.length; k++) {
    const [a, ...from] = RAMP[k];
    const [b, ...to] = RAMP[k + 1];
    if (h <= b) {
      const t = Math.max(0, (h - a) / (b - a));
      return [0, 1, 2].map((c) => from[c] + (to[c] - from[c]) * t) as [
        number,
        number,
        number,
      ];
    }
  }
  return [ROCK[0], ROCK[1], ROCK[2]];
}

/** Les chemins de sable, clairs : on les suit aussi sur la carte */
function onPath(
  color: [number, number, number],
  away: number
): [number, number, number] {
  const share = Math.max(0, Math.min(1, (30 - away) / 12)) * 0.55;
  return color.map((c, k) => c + ([246, 232, 186][k] - c) * share) as [
    number,
    number,
    number,
  ];
}

/** Le village et son passage : rien n'en paraît tant qu'on ne l'a pas trouvé */
function secret(u: number, v: number): boolean {
  const village = deepZone("village");
  return (
    Math.hypot(u - village.u, v - village.v) < village.r + 130 ||
    (trenchAt(u, v) > 1.02 && toLine(PASSAGE, u, v).d < 110)
  );
}

/** Les points d'un fond, gardés : les cartes les reprennent sans rien recalculer */
interface MapSheet {
  /** Tout dessiné (rvba), le village compris */
  pixels: Uint8ClampedArray;
  /** 1 : à cacher tant que le village n'est pas trouvé */
  secrets: Uint8Array;
  /** Les rangées faites */
  rows: number;
}

const SHEETS = new WeakMap<DeepGround, MapSheet>();

function sheetOf(ground: DeepGround): MapSheet {
  let sheet = SHEETS.get(ground);
  if (!sheet) {
    const count = DEEP_MAP_SIZE * DEEP_MAP_SIZE;
    sheet = {
      pixels: new Uint8ClampedArray(count * 4),
      secrets: new Uint8Array(count),
      rows: 0,
    };
    SHEETS.set(ground, sheet);
  }
  return sheet;
}

/**
 * Une rangée de plus (de quoi la préparer par petits bouts, avant d'arriver au fond) ;
 * vrai : la carte est prête
 */
export function deepMapRow(ground: DeepGround): boolean {
  const sheet = sheetOf(ground);
  if (sheet.rows >= DEEP_MAP_SIZE) {
    return true;
  }
  const j = sheet.rows++;
  const step = DEEP_SIZE / DEEP_MAP_SIZE;
  const v = (j + 0.5) * step;
  for (let i = 0; i < DEEP_MAP_SIZE; i++) {
    const u = (i + 0.5) * step;
    const h = ground.floorAt(u, v);
    const hide = h > -4;
    const [r, g, b] = hide ? ROCK : onPath(tone(h), toPath(u, v));
    // (la lumière du nord-ouest, comme la carte de l'île)
    const slope = hide
      ? 0
      : ground.floorAt(u + step, v + step) - ground.floorAt(u - step, v - step);
    const light = 1 + Math.max(-0.3, Math.min(0.28, slope * 0.014));
    const at = j * DEEP_MAP_SIZE + i;
    sheet.secrets[at] = secret(u, v) ? 1 : 0;
    sheet.pixels[at * 4] = r * light;
    sheet.pixels[at * 4 + 1] = g * light;
    sheet.pixels[at * 4 + 2] = b * light;
    sheet.pixels[at * 4 + 3] = 255;
  }
  return sheet.rows >= DEEP_MAP_SIZE;
}

/** Les points de la carte (rvba) ; `village` : trouvé, donc dessiné */
export function deepMapPixels(
  ground: DeepGround,
  village: boolean
): Uint8ClampedArray {
  while (!deepMapRow(ground)) {
    // (ce qui restait à faire)
  }
  const { pixels, secrets } = sheetOf(ground);
  const out = new Uint8ClampedArray(pixels);
  if (!village) {
    for (const [at, hide] of secrets.entries()) {
      if (hide) {
        out.set(ROCK, at * 4);
      }
    }
  }
  return out;
}

/** Le dessin de la carte (null : pas de toile, dans un test) */
export function deepMapImage(
  ground: DeepGround,
  village: boolean
): HTMLCanvasElement | null {
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = DEEP_MAP_SIZE;
  const ctx = canvas.getContext("2d");
  if (!ctx) {
    return null;
  }
  const image = ctx.createImageData(DEEP_MAP_SIZE, DEEP_MAP_SIZE);
  image.data.set(deepMapPixels(ground, village));
  ctx.putImageData(image, 0, 0);
  return canvas;
}

/** Les zones nommées sur la carte : celles qu'on a vues */
export function namedZones(seen: ReadonlySet<string>) {
  return DEEP_ZONES.filter((zone) => seen.has(zone.id));
}

/** Une flèche dans le sens du kart (rotation 0 : le sud, 90 : l'est) */
export function drawArrow(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  angle: number,
  r: number
) {
  const dx = Math.sin(angle);
  const dy = Math.cos(angle);
  ctx.beginPath();
  ctx.moveTo(x + dx * r * 1.4, y + dy * r * 1.4);
  ctx.lineTo(x - dx * r + dy * r * 0.8, y - dy * r - dx * r * 0.8);
  ctx.lineTo(x - dx * r * 0.4, y - dy * r * 0.4);
  ctx.lineTo(x - dx * r - dy * r * 0.8, y - dy * r + dx * r * 0.8);
  ctx.closePath();
  ctx.fillStyle = "#ffffff";
  ctx.fill();
  ctx.lineWidth = r * 0.24;
  ctx.strokeStyle = "#ff4fa0";
  ctx.stroke();
}

/** Le départ de la Cité engloutie sur la carte : un drapeau à damier */
export function drawStart(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  r: number
) {
  ctx.save();
  ctx.translate(x, y);
  ctx.beginPath();
  ctx.arc(0, 0, r, 0, Math.PI * 2);
  ctx.fillStyle = "#ffcf5c";
  ctx.fill();
  ctx.lineWidth = r * 0.24;
  ctx.strokeStyle = "#0a1626";
  ctx.stroke();
  // (un drapeau à damier, deux cases sur deux)
  const c = r * 0.46;
  ctx.fillStyle = "#0a1626";
  ctx.fillRect(-c, -c, c, c);
  ctx.fillRect(0, 0, c, c);
  ctx.restore();
}

/** Une colonne de bulles sur la carte : par là, on remonte */
export function drawGate(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  r: number
) {
  ctx.lineWidth = r * 0.28;
  ctx.strokeStyle = "#ffffff";
  ctx.fillStyle = "#35c8ff";
  for (const [dx, dy, s] of [
    [0, 0.25, 0.75],
    [0.65, -0.6, 0.42],
    [-0.5, -0.85, 0.3],
  ]) {
    ctx.beginPath();
    ctx.arc(x + dx * r, y + dy * r, s * r, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
  }
}
