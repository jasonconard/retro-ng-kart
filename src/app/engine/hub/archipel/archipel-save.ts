/**
 * Ce que garde une île construite, sur l'appareil. Relu comme s'il venait d'ailleurs :
 * tout ce qui n'est pas reconnu est laissé de côté, jamais d'erreur.
 */
import { Decor, MAX_DECOR, clampDecor, decorRoom } from "./decor";
import { decorInfo } from "./decor-catalog";
import {
  CATALOG,
  LEVEL_TOP,
  Piece,
  PieceKind,
  lengthOf,
  variantsOf,
} from "./pieces";
import { LandGrid, PAINTS, isEmpty, packGrid, unpackGrid } from "./paint";
import { PLOTS } from "./plot";
import { PLOT_SIZE } from "./plot-shape";
import { MAX_SHAPES, SHAPES, Shape, ShapeKind, clampShape } from "./shapes";
import { LINK, MAX_PIECES } from "./track";
import { TRACK_STYLES, TrackStyle } from "./track-decks";

export const ARCHIPEL_STORAGE_KEY = "retro-ng-kart.archipel";
/** Une copie de ce qu'on n'a pas su lire, avant la première modification */
export const ARCHIPEL_BACKUP_KEY = `${ARCHIPEL_STORAGE_KEY}.old`;
/**
 * 3 : plusieurs îles, celles qu'on possède ; 2 : une seule, son relief, ses biomes, ses
 * décors ; 1 : sa piste seule (relus tels quels)
 */
export const ARCHIPEL_FORMAT = 3;
const OLDEST = 1;
const NAME_LENGTH = 24;

export const LAPS = [1, 2, 3, 5] as const;
export const OPPONENTS = [0, 3, 7] as const;

export interface PlotSave {
  name: string;
  circuit: string;
  style: TrackStyle;
  pieces: Piece[];
  shapes: Shape[];
  /** Les décors posés (decor.ts) */
  decor: Decor[];
  /** Le relief adouci, les biomes peints (paint.ts) ; null : rien */
  soft: LandGrid | null;
  paint: LandGrid | null;
  laps: number;
  opponents: number;
  items: boolean;
}

/** Une île telle qu'elle s'écrit : ses grilles en texte */
type PlotText = Omit<PlotSave, "soft" | "paint"> & {
  soft: string | null;
  paint: string | null;
};

export interface ArchipelSave {
  format: number;
  /** Les îles à soi, dans l'ordre des emplacements (plot.ts) */
  plots: PlotText[];
}

const CIRCUIT = "Ma boucle";

export function newPlot(name: string): PlotSave {
  return {
    name,
    circuit: CIRCUIT,
    style: "wood",
    pieces: [],
    shapes: [],
    decor: [],
    soft: null,
    paint: null,
    laps: 3,
    opponents: 7,
    items: true,
  };
}

type Loose = Record<string, unknown>;
const record = (value: unknown): Loose | null =>
  typeof value === "object" && value !== null && !Array.isArray(value)
    ? (value as Loose)
    : null;

const within = (value: unknown, min: number, max: number): value is number =>
  typeof value === "number" && value >= min && value <= max;

const oneOf = <T>(value: unknown, among: readonly T[], otherwise: T): T =>
  among.includes(value as T) ? (value as T) : otherwise;

const REACH = PLOT_SIZE / 2;
const KINDS = new Set<unknown>([...CATALOG.map(({ kind }) => kind), "link"]);

const placed = (value: Loose) =>
  within(value["x"], -REACH, REACH) &&
  within(value["y"], -REACH, REACH) &&
  within(value["dir"], 0, 360) &&
  within(value["level"], 0, LEVEL_TOP) &&
  Number.isInteger(value["level"]);

/** Un côté que la pièce connaît (au milieu : une plaque, un piège) */
const sideOf = (kind: PieceKind, value: unknown): Piece["side"] =>
  oneOf(
    value,
    variantsOf(kind).map(({ side }) => side),
    1
  );

function readPiece(value: unknown, id: number): Piece | null {
  const one = record(value);
  if (!one || !KINDS.has(one["kind"]) || !placed(one)) {
    return null;
  }
  const kind = one["kind"] as PieceKind;
  const piece: Piece = {
    id,
    kind,
    x: one["x"] as number,
    y: one["y"] as number,
    dir: one["dir"] as number,
    level: one["level"] as number,
    side: sideOf(kind, one["side"]),
    rise: one["rise"] === -1 ? -1 : 1,
    ...(one["half"] === true ? { half: true } : {}),
  };
  if (kind !== "link") {
    return piece;
  }
  const link = record(one["link"]);
  if (!link || !placed(link) || !within(link["pull"], 1, REACH)) {
    return null;
  }
  const joined: Piece = {
    ...piece,
    link: {
      x: link["x"] as number,
      y: link["y"] as number,
      dir: link["dir"] as number,
      level: link["level"] as number,
      pull: link["pull"],
    },
  };
  // (jamais plus long que ceux du jeu : la piste d'un ami se calcule en roulant)
  return lengthOf(joined) <= LINK.max + 1 ? joined : null;
}

const SHAPE_KINDS = new Set<unknown>(SHAPES.map(({ kind }) => kind));

function readShape(value: unknown, id: number): Shape | null {
  const one = record(value);
  if (
    !one ||
    !SHAPE_KINDS.has(one["kind"]) ||
    !within(one["x"], -REACH, REACH) ||
    !within(one["y"], -REACH, REACH) ||
    !within(one["dir"], 0, 360) ||
    !within(one["size"], 0, PLOT_SIZE) ||
    !within(one["height"], 0, PLOT_SIZE) ||
    !within(one["round"], 0, 1)
  ) {
    return null;
  }
  return clampShape({
    id,
    kind: one["kind"] as ShapeKind,
    x: one["x"],
    y: one["y"],
    dir: one["dir"],
    size: one["size"],
    height: one["height"],
    round: one["round"],
  });
}

function readDecor(value: unknown, id: number): Decor | null {
  const one = record(value);
  const kind = one?.["kind"];
  const info = typeof kind === "string" ? decorInfo(kind) : undefined;
  if (
    !info ||
    !within(one["variant"], 0, info.variants.length - 1) ||
    !Number.isInteger(one["variant"]) ||
    !within(one["x"], -REACH, REACH) ||
    !within(one["y"], -REACH, REACH) ||
    !within(one["dir"], 0, 360) ||
    !within(one["scale"], 0, PLOT_SIZE)
  ) {
    return null;
  }
  return clampDecor({
    id,
    kind: info.id,
    variant: one["variant"],
    x: one["x"],
    y: one["y"],
    dir: one["dir"],
    scale: one["scale"],
  });
}

/** Les décors compris, tant qu'il reste de la place sur l'île */
function readDecors(values: unknown[]): Decor[] {
  const kept: Decor[] = [];
  let room = 0;
  for (const [k, value] of values.slice(0, MAX_DECOR).entries()) {
    const one = readDecor(value, k + 1);
    const takes = one ? decorRoom([one]) : 0;
    if (one && room + takes <= MAX_DECOR) {
      kept.push(one);
      room += takes;
    }
  }
  return kept;
}

export const cleanPlotName = (name: string) =>
  name.replaceAll(/\s+/g, " ").trim().slice(0, NAME_LENGTH);

function readPlot(value: unknown, name: string): PlotSave {
  const plot = newPlot(name);
  const one = record(value);
  if (!one) {
    return plot;
  }
  const list = (key: string) =>
    Array.isArray(one[key]) ? (one[key] as unknown[]) : [];
  const text = (key: string, otherwise: string) => {
    const saved = one[key];
    return (typeof saved === "string" && cleanPlotName(saved)) || otherwise;
  };
  return {
    name: text("name", name),
    circuit: text("circuit", CIRCUIT),
    style: oneOf(one["style"], TRACK_STYLES, plot.style),
    pieces: list("pieces")
      .slice(0, MAX_PIECES)
      .map((piece, k) => readPiece(piece, k + 1))
      .filter((piece) => piece !== null),
    shapes: list("shapes")
      .slice(0, MAX_SHAPES)
      .map((shape, k) => readShape(shape, k + 1))
      .filter((shape) => shape !== null),
    decor: readDecors(list("decor")),
    soft: unpackGrid(one["soft"], 255),
    paint: unpackGrid(one["paint"], PAINTS.length),
    laps: oneOf<number>(one["laps"], LAPS, plot.laps),
    opponents: oneOf<number>(one["opponents"], OPPONENTS, plot.opponents),
    items: one["items"] !== false,
  };
}

/** Tout ce qui était écrit de cette île a été compris */
function understood(value: unknown, plot: PlotSave): boolean {
  const saved = record(value);
  if (!saved) {
    return false;
  }
  const whole = (key: "pieces" | "shapes" | "decor") => {
    const list = saved[key];
    return !Array.isArray(list) || list.length === plot[key].length;
  };
  const grid = (key: "soft" | "paint") =>
    typeof saved[key] !== "string" || plot[key] !== null;
  return (
    whole("pieces") &&
    whole("shapes") &&
    whole("decor") &&
    grid("soft") &&
    grid("paint")
  );
}

/**
 * Les îles à soi relues (la première est offerte : toujours là) ; `name` : celui d'une
 * île sans nom, par son rang. `known` : false quand l'enregistrement n'a pas été
 * compris en entier (abîmé, d'une version plus récente) : en garder une copie avant
 * d'écrire
 */
export function readArchipel(
  raw: string | null,
  name: (at: number) => string
): { plots: PlotSave[]; known: boolean } {
  if (raw === null) {
    return { plots: [newPlot(name(0))], known: true };
  }
  let value: Loose | null;
  try {
    value = record(JSON.parse(raw));
  } catch {
    value = null;
  }
  if (
    !within(value?.["format"], OLDEST, ARCHIPEL_FORMAT) ||
    !Array.isArray(value["plots"])
  ) {
    return { plots: [newPlot(name(0))], known: false };
  }
  const saved = value["plots"] as unknown[];
  const kept = saved.length > 0 ? saved.slice(0, PLOTS.length) : [null];
  const plots = kept.map((plot, k) => readPlot(plot, name(k)));
  return {
    plots,
    known:
      saved.length <= PLOTS.length &&
      plots.every((plot, k) => k >= saved.length || understood(saved[k], plot)),
  };
}

const text = (grid: LandGrid | null) =>
  grid && !isEmpty(grid) ? packGrid(grid) : null;

const plotText = (plot: PlotSave): PlotText => ({
  ...plot,
  soft: text(plot.soft),
  paint: text(plot.paint),
});

export const writeArchipel = (plots: readonly PlotSave[]): string =>
  JSON.stringify({
    format: ARCHIPEL_FORMAT,
    plots: plots.map((plot) => plotText(plot)),
  } satisfies ArchipelSave);

/** Une île seule, pour les amis en ligne (multi/multi-isles.ts) */
export const writePlot = (plot: PlotSave): string =>
  JSON.stringify(plotText(plot));

/** Une île reçue d'un ami, relue comme les siennes ; illisible : une île nue */
export function readSharedPlot(raw: string, name: string): PlotSave {
  try {
    return readPlot(JSON.parse(raw), name);
  } catch {
    return newPlot(name);
  }
}
