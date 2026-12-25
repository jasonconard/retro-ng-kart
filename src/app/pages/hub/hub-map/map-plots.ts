import type { TrackStyle } from "../../../engine/hub/archipel/track-decks";
import { DOCKS, PLOT_AT } from "../../../engine/hub/archipel/ferry";
import type { Decor } from "../../../engine/hub/archipel/decor";
import type { Land } from "../../../engine/hub/archipel/land";
import { PLOT_SIZE, offShore } from "../../../engine/hub/archipel/plot-shape";
import { TRACK_HALF } from "../../../engine/hub/archipel/pieces";
import type { MapPen } from "./map-secrets";
import { plotPicture } from "./plot-picture";

/**
 * L'île construite sur la carte et la minimap : la carte peinte n'en montre que la mer.
 * Sa côte (celle du terrain : plot-shape.ts), sa piste telle qu'elle est posée, les
 * deux pontons de la navette.
 */

/** Ses anneaux, du large vers l'herbe : jusqu'où (px depuis la côte), leur couleur */
const RINGS = [
  [90, "rgba(96, 190, 226, 0.45)"],
  [40, "rgba(126, 212, 232, 0.6)"],
  [0, "#ecd9a0"],
  [-58, "#8fb552"],
] as const;
const SHALLOWS = [RINGS[0], RINGS[1], [0, "#79c9df"]] as const;
const CORNERS = 72;
const INK = "rgba(20, 30, 40, 0.75)";
const PLANKS = "#a9713f";
/** Une piste reste lisible carte entière (px d'écran) */
const LEAST = 1.6;

const ROADWAY: Record<TrackStyle, string> = {
  wood: "#b97a45",
  earth: "#a8703c",
  road: "#4d525c",
  snow: "#e8f1f9",
  neon: "#2b2a55",
};

export interface PlotSketch {
  /** Le milieu de chaque suite de pièces (px depuis le milieu de l'île) */
  lines: readonly (readonly { x: number; y: number }[])[];
  style: TrackStyle;
  land: Land;
  decor: readonly Decor[];
}

export function drawPlot({ ctx, at, scale, ratio }: MapPen, plot: PlotSketch) {
  ctx.save();
  ctx.lineJoin = "round";
  const picture = plotPicture(plot.land, plot.decor);
  // (l'image a sa côte à elle, ses criques : dessous, les hauts-fonds seulement)
  for (const [past, color] of picture ? SHALLOWS : RINGS) {
    ctx.beginPath();
    for (let k = 0; k < CORNERS; k++) {
      const { x, y } = offShore((k / CORNERS) * Math.PI * 2, past);
      ctx.lineTo(...at(PLOT_AT.x + x, PLOT_AT.y + y));
    }
    ctx.closePath();
    ctx.fillStyle = color;
    ctx.fill();
  }
  if (picture) {
    const half = PLOT_SIZE / 2;
    const from = at(PLOT_AT.x - half, PLOT_AT.y - half);
    const to = at(PLOT_AT.x + half, PLOT_AT.y + half);
    ctx.drawImage(picture, ...from, to[0] - from[0], to[1] - from[1]);
  }
  ctx.lineCap = "butt";
  const wide = Math.max(LEAST * ratio, 2 * TRACK_HALF * scale);
  for (const [color, width] of [
    [INK, wide + 1.6 * ratio],
    [ROADWAY[plot.style], wide],
  ] as const) {
    ctx.strokeStyle = color;
    ctx.lineWidth = width;
    for (const line of plot.lines) {
      ctx.beginPath();
      for (const { x, y } of line) {
        ctx.lineTo(...at(PLOT_AT.x + x, PLOT_AT.y + y));
      }
      ctx.stroke();
    }
  }
  ctx.strokeStyle = PLANKS;
  ctx.lineWidth = Math.max(LEAST * ratio, 44 * scale);
  for (const dock of DOCKS) {
    ctx.beginPath();
    ctx.moveTo(...at(dock.x, dock.y));
    ctx.lineTo(...at(dock.x, dock.y + (dock.dir === 0 ? 240 : -240)));
    ctx.stroke();
  }
  ctx.restore();
}
