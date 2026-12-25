import type { TrackStyle } from "../../../engine/hub/archipel/track-decks";
import type { PlotSketch } from "../../../engine/hub/archipel/archipel.service";
import {
  type Dock,
  HOME_DOCK,
  PLOT_DOCKS,
} from "../../../engine/hub/archipel/ferry";
import { plotRing } from "../../../engine/hub/archipel/home-camera";
import { PLOTS, plotMiddle } from "../../../engine/hub/archipel/plot";
import { PLOT_SIZE } from "../../../engine/hub/archipel/plot-shape";
import { TRACK_HALF } from "../../../engine/hub/archipel/pieces";
import type { MapPen } from "./map-secrets";
import { plotPicture } from "./plot-picture";

/**
 * Les îles construites sur la carte et la minimap : la carte peinte n'en montre que la
 * mer. Leur côte (celle du terrain : plot-shape.ts), leur piste telle qu'elle est posée,
 * les pontons de la navette ; les emplacements libres, un rond de bouées.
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

/** Les bouées d'un emplacement libre, au moins aussi grosses (px d'écran) */
const BUOYS = 28;
const BUOY = 1.5;

/** Le bouton de l'archipel : la case vide à droite de ses deux premières îles */
export const ISLES_AT = {
  x: (PLOTS[1].rx + 1) * PLOT_SIZE + 90,
  y: (PLOTS[1].ry + 0.5) * PLOT_SIZE,
};

/** Les emplacements encore libres : les `from` premiers sont à soi */
export function drawFreePlots({ ctx, at, scale, ratio }: MapPen, from: number) {
  const radius = Math.max(BUOY * ratio, 22 * scale);
  for (let k = from; k < PLOTS.length; k++) {
    for (const [n, { x, y }] of plotRing(k, 0, BUOYS).entries()) {
      ctx.beginPath();
      ctx.arc(...at(x, y), radius, 0, 2 * Math.PI);
      ctx.fillStyle = n % 2 ? "#f1ead8" : "#e2452f";
      ctx.fill();
    }
  }
}

export function drawPlot({ ctx, at, scale, ratio }: MapPen, plot: PlotSketch) {
  const middle = plotMiddle(plot.at);
  ctx.save();
  ctx.lineJoin = "round";
  const picture = plotPicture(plot.land, plot.decor);
  // (l'image a sa côte à elle, ses criques : dessous, les hauts-fonds seulement)
  for (const [past, color] of picture ? SHALLOWS : RINGS) {
    ctx.beginPath();
    for (const { x, y } of plotRing(plot.at, past, CORNERS)) {
      ctx.lineTo(...at(x, y));
    }
    ctx.closePath();
    ctx.fillStyle = color;
    ctx.fill();
  }
  if (picture) {
    const half = PLOT_SIZE / 2;
    const from = at(middle.x - half, middle.y - half);
    const to = at(middle.x + half, middle.y + half);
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
        ctx.lineTo(...at(middle.x + x, middle.y + y));
      }
      ctx.stroke();
    }
  }
  ctx.strokeStyle = PLANKS;
  ctx.lineWidth = Math.max(LEAST * ratio, 44 * scale);
  const pier = (dock: Dock) => {
    const reach = dock.segments * 16;
    ctx.beginPath();
    ctx.moveTo(...at(dock.x, dock.y));
    ctx.lineTo(...at(dock.x, dock.y + (dock.dir === 0 ? reach : -reach)));
    ctx.stroke();
  };
  pier(PLOT_DOCKS[plot.at]);
  // (celui de la grande île, une fois)
  if (plot.at === 0) {
    pier(HOME_DOCK);
  }
  ctx.restore();
}
