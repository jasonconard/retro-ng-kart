import { Checkpoint } from "../../models/checkpoint";
import { Point } from "../../models/point";
import type { MinimapMarker } from "../../arena/arena-mode";

/**
 * The mini-map of a race run on the island (the hub's round minimap, while the race
 * lasts): the circuit's outline framed to fill the disc, north up like the island's
 * maps and the races' own mini-map, its finish line, a dot per kart. Where the track
 * crosses itself on two levels (Valhalla's figure of eight), the stretch passing over
 * is drawn again with its dark edges, cutting the one under it: a bridge, not a
 * crossroads.
 */

/** A kart on the race's mini-map */
export interface HubRaceMapKart {
  x: number;
  y: number;
  /** Its driver's colour (CSS), null: none */
  color: string | null;
  /** Its driver's head (the races' own mini-map's), null or not loaded yet: a dot */
  head: HTMLImageElement | null;
  player: boolean;
}

/** Island px to the mini-map's: a scale, the island point at the disc's centre */
export interface HubRaceMapFrame {
  scale: number;
  centerX: number;
  centerY: number;
  size: number;
}

/** The disc's rim kept free round the track (a share of its size) */
export const RACE_MAP_PADDING = 0.13;
const PLAYER = "#ff4fa0";
const OPPONENT = "#f5f2fa";
const DARK = "#140c1e";
const TRACK = "rgba(245, 242, 250, 0.85)";
/** An arena's floor (a battle): the dome's ground, the karts read on it */
const ARENA_FLOOR = "#4a3d6b";
/** A stretch passing over another one: opaque (the one under it not seen through) */
const TRACK_OVER = "#dcd9e2";
/** ...its light drawn this many points of the line past its dark edges' ends */
const OVER_PAD = 2;

/**
 * The frame fitting the line in a disc `size` wide: its bounding box's centre at the
 * disc's, its farthest point on the padded rim (the largest scale a round map allows)
 */
export function frameRaceMap(
  line: readonly Point[],
  size: number,
  padding = RACE_MAP_PADDING
): HubRaceMapFrame {
  if (line.length === 0) {
    return { scale: 1, centerX: 0, centerY: 0, size };
  }
  let x0 = Infinity;
  let y0 = Infinity;
  let x1 = -Infinity;
  let y1 = -Infinity;
  for (const p of line) {
    x0 = Math.min(x0, p.x);
    y0 = Math.min(y0, p.y);
    x1 = Math.max(x1, p.x);
    y1 = Math.max(y1, p.y);
  }
  const centerX = (x0 + x1) / 2;
  const centerY = (y0 + y1) / 2;
  let reach = 0;
  for (const p of line) {
    reach = Math.max(reach, Math.hypot(p.x - centerX, p.y - centerY));
  }
  return {
    scale: (size * (0.5 - padding)) / (reach || 1),
    centerX,
    centerY,
    size,
  };
}

/** An island point on the mini-map (north up: no rotation) */
export function projectRaceMap(
  frame: HubRaceMapFrame,
  x: number,
  y: number
): [number, number] {
  return [
    frame.size / 2 + (x - frame.centerX) * frame.scale,
    frame.size / 2 + (y - frame.centerY) * frame.scale,
  ];
}

/**
 * The race's background, drawn once: the disc, the track's outline, the stretches
 * passing over another one (`over`: [from, to], the line's indexes), its finish line
 */
export function drawRaceMapTrack(
  ctx: CanvasRenderingContext2D,
  frame: HubRaceMapFrame,
  line: readonly Point[],
  finish: Checkpoint | null,
  over: readonly (readonly [number, number])[] = [],
  /** The other ways at its forks, drawn under it, a little thinner */
  ways: readonly (readonly Point[])[] = []
) {
  const s = frame.size;
  ctx.fillStyle = "#1b1530";
  ctx.fillRect(0, 0, s, s);
  ctx.lineJoin = "round";
  ctx.lineCap = "round";
  for (const [width, color] of [
    [0.06, DARK],
    [0.032, TRACK],
  ] as const) {
    ctx.lineWidth = s * width;
    ctx.strokeStyle = color;
    for (const way of ways) {
      ctx.beginPath();
      way.forEach((p, i) => {
        const [x, y] = projectRaceMap(frame, p.x, p.y);
        if (i === 0) {
          ctx.moveTo(x, y);
        } else {
          ctx.lineTo(x, y);
        }
      });
      ctx.stroke();
    }
  }
  ctx.beginPath();
  line.forEach((p, i) => {
    const [x, y] = projectRaceMap(frame, p.x, p.y);
    if (i === 0) {
      ctx.moveTo(x, y);
    } else {
      ctx.lineTo(x, y);
    }
  });
  ctx.closePath();
  ctx.lineWidth = s * 0.075;
  ctx.strokeStyle = DARK;
  ctx.stroke();
  ctx.lineWidth = s * 0.045;
  ctx.strokeStyle = TRACK;
  ctx.stroke();
  for (const [from, to] of over) {
    // (over the other stretch: its dark edges across it, square ends; then the
    // track again a little longer, joining its own ends without a notch)
    const count = line.length;
    const span = (to - from + count) % count;
    const stretch = (pad: number) => {
      ctx.beginPath();
      for (let k = -pad; k <= span + pad; k++) {
        const p = line[(from + k + count * 2) % count];
        const [x, y] = projectRaceMap(frame, p.x, p.y);
        if (k === -pad) {
          ctx.moveTo(x, y);
        } else {
          ctx.lineTo(x, y);
        }
      }
    };
    ctx.lineCap = "butt";
    stretch(0);
    ctx.lineWidth = s * 0.095;
    ctx.strokeStyle = DARK;
    ctx.stroke();
    stretch(OVER_PAD);
    ctx.lineWidth = s * 0.045;
    ctx.strokeStyle = TRACK_OVER;
    ctx.stroke();
    ctx.lineCap = "round";
  }
  if (finish) {
    // (a fixed length across the road, whatever the checkpoint's own)
    const [ax, ay] = projectRaceMap(frame, finish.a.x, finish.a.y);
    const [bx, by] = projectRaceMap(frame, finish.b.x, finish.b.y);
    const mx = (ax + bx) / 2;
    const my = (ay + by) / 2;
    const length = Math.hypot(bx - ax, by - ay) || 1;
    const hx = ((bx - ax) / length) * s * 0.055;
    const hy = ((by - ay) / length) * s * 0.055;
    ctx.lineCap = "butt";
    ctx.beginPath();
    ctx.moveTo(mx - hx, my - hy);
    ctx.lineTo(mx + hx, my + hy);
    ctx.lineWidth = s * 0.05;
    ctx.strokeStyle = DARK;
    ctx.stroke();
    ctx.lineWidth = s * 0.026;
    ctx.strokeStyle = "#ffd640";
    ctx.stroke();
  }
}

/** A stretch under the rising lava (Lava Works' low lane, hub-lava-rise.ts) */
const FLOODED = "#ff4a1c";

/**
 * A stretch of the line covered by the rising lava (`from`, `to`: its indexes),
 * drawn red over the track every frame while it is
 */
export function drawRaceMapFlooded(
  ctx: CanvasRenderingContext2D,
  frame: HubRaceMapFrame,
  line: readonly Point[],
  from: number,
  to: number
) {
  ctx.beginPath();
  for (let i = from; i <= to && i < line.length; i++) {
    const [x, y] = projectRaceMap(frame, line[i].x, line[i].y);
    if (i === from) {
      ctx.moveTo(x, y);
    } else {
      ctx.lineTo(x, y);
    }
  }
  ctx.lineCap = "round";
  ctx.lineWidth = frame.size * 0.045;
  ctx.strokeStyle = FLOODED;
  ctx.stroke();
}

/**
 * An arena's background (a battle on the island), drawn once: the disc, its dome's
 * floor filled with a dark rim, its item boxes' places as small gold squares
 */
export function drawRaceMapArena(
  ctx: CanvasRenderingContext2D,
  frame: HubRaceMapFrame,
  outline: readonly Point[],
  boxes: readonly Point[] = []
) {
  const s = frame.size;
  ctx.fillStyle = "#1b1530";
  ctx.fillRect(0, 0, s, s);
  ctx.lineJoin = "round";
  ctx.beginPath();
  outline.forEach((p, i) => {
    const [x, y] = projectRaceMap(frame, p.x, p.y);
    if (i === 0) {
      ctx.moveTo(x, y);
    } else {
      ctx.lineTo(x, y);
    }
  });
  ctx.closePath();
  ctx.fillStyle = ARENA_FLOOR;
  ctx.fill();
  ctx.lineWidth = s * 0.03;
  ctx.strokeStyle = DARK;
  ctx.stroke();
  ctx.lineWidth = s * 0.012;
  ctx.strokeStyle = TRACK;
  ctx.stroke();
  const half = s * 0.014;
  for (const box of boxes) {
    const [x, y] = projectRaceMap(frame, box.x, box.y);
    ctx.fillStyle = DARK;
    ctx.fillRect(x - half - 1, y - half - 1, half * 2 + 2, half * 2 + 2);
    ctx.fillStyle = "#ffd640";
    ctx.fillRect(x - half, y - half, half * 2, half * 2);
  }
}

/**
 * An arena game's marks over the floor (the world/minimap.ts ones, at the disc's
 * scale): the survival's safe zone (a dashed circle), the zone, the bases, the flags,
 * the bomb over its holder
 */
export function drawRaceMapMarkers(
  ctx: CanvasRenderingContext2D,
  frame: HubRaceMapFrame,
  markers: readonly MinimapMarker[],
  now: number
) {
  const u = frame.size / 190;
  for (const marker of markers) {
    const [x, y] = projectRaceMap(frame, marker.x, marker.y);
    ctx.save();
    switch (marker.kind) {
      case "circle": {
        ctx.beginPath();
        ctx.arc(x, y, (marker.radius ?? 0) * frame.scale, 0, Math.PI * 2);
        ctx.setLineDash([4 * u, 3 * u]);
        ctx.lineWidth = 2 * u;
        ctx.strokeStyle = marker.color;
        ctx.stroke();
        break;
      }
      case "zone": {
        const pulse = 1 + 0.25 * Math.sin(now / 160);
        ctx.beginPath();
        ctx.arc(x, y, 7 * u * pulse, 0, Math.PI * 2);
        ctx.fillStyle = marker.color + "66";
        ctx.fill();
        ctx.lineWidth = 2 * u;
        ctx.strokeStyle = marker.color;
        ctx.stroke();
        break;
      }
      case "base": {
        ctx.beginPath();
        ctx.arc(x, y, 8 * u, 0, Math.PI * 2);
        ctx.fillStyle = marker.color + "44";
        ctx.fill();
        ctx.lineWidth = 1.5 * u;
        ctx.strokeStyle = marker.color;
        ctx.stroke();
        break;
      }
      case "flag": {
        ctx.lineWidth = 1.5 * u;
        ctx.strokeStyle = "#f5f2fa";
        ctx.beginPath();
        ctx.moveTo(x - 3 * u, y + 6 * u);
        ctx.lineTo(x - 3 * u, y - 7 * u);
        ctx.stroke();
        ctx.fillStyle = marker.color;
        ctx.beginPath();
        ctx.moveTo(x - 3 * u, y - 7 * u);
        ctx.lineTo(x + 6 * u, y - 4 * u);
        ctx.lineTo(x - 3 * u, y - u);
        ctx.fill();
        break;
      }
      case "bomb": {
        ctx.beginPath();
        ctx.arc(x, y - 13 * u, 4 * u, 0, Math.PI * 2);
        ctx.fillStyle = "#26222c";
        ctx.fill();
        ctx.fillStyle = Math.floor(now / 120) % 2 ? "#ffe36a" : marker.color;
        ctx.fillRect(x + u, y - 19 * u, 3 * u, 3 * u);
        break;
      }
    }
    ctx.restore();
  }
}

/**
 * The karts over the track: each driver's head in a small disc rimmed with its colour
 * (a plain dot of that colour until the head is loaded), the player's bigger, rimmed
 * white, above the others
 */
export function drawRaceMapKarts(
  ctx: CanvasRenderingContext2D,
  frame: HubRaceMapFrame,
  karts: readonly HubRaceMapKart[]
) {
  const s = frame.size;
  for (const pass of [false, true]) {
    for (const kart of karts) {
      if (kart.player !== pass) {
        continue;
      }
      const [x, y] = projectRaceMap(frame, kart.x, kart.y);
      const r = s * (kart.player ? 0.068 : 0.052);
      const color = kart.player ? PLAYER : (kart.color ?? "#8a84a0");
      const head =
        kart.head?.complete && kart.head.naturalWidth > 0 ? kart.head : null;
      if (kart.player) {
        ctx.beginPath();
        ctx.arc(x, y, r + s * 0.03, 0, Math.PI * 2);
        ctx.fillStyle = "#ffffff";
        ctx.fill();
        ctx.lineWidth = s * 0.01;
        ctx.strokeStyle = DARK;
        ctx.stroke();
      }
      ctx.beginPath();
      ctx.arc(x, y, r + s * 0.014, 0, Math.PI * 2);
      ctx.fillStyle = color;
      ctx.fill();
      if (!kart.player) {
        // (a light rim: the dark drivers' discs still read off the road)
        ctx.lineWidth = s * 0.008;
        ctx.strokeStyle = OPPONENT;
        ctx.stroke();
      }
      if (head) {
        ctx.save();
        ctx.beginPath();
        ctx.arc(x, y, r, 0, Math.PI * 2);
        ctx.fillStyle = "#1d1d2b";
        ctx.fill();
        ctx.clip();
        ctx.imageSmoothingEnabled = true;
        ctx.imageSmoothingQuality = "high";
        ctx.drawImage(head, x - r, y - r, r * 2, r * 2);
        ctx.restore();
      }
    }
  }
}
