/**
 * Ce que garde une île construite, sur l'appareil. Relu comme s'il venait d'ailleurs :
 * tout ce qui n'est pas reconnu est laissé de côté, jamais d'erreur.
 */
import { CATALOG, LEVEL_TOP, Piece, PieceKind } from "./pieces";
import { PLOT_SIZE } from "./plot-shape";
import { MAX_PIECES } from "./track";
import { TRACK_STYLES, TrackStyle } from "./track-decks";

export const ARCHIPEL_STORAGE_KEY = "retro-ng-kart.archipel";
/** Une copie de ce qu'on n'a pas su lire, avant la première modification */
export const ARCHIPEL_BACKUP_KEY = `${ARCHIPEL_STORAGE_KEY}.old`;
export const ARCHIPEL_FORMAT = 1;
const NAME_LENGTH = 24;

export const LAPS = [1, 2, 3, 5] as const;
export const OPPONENTS = [0, 3, 7] as const;

export interface PlotSave {
  name: string;
  circuit: string;
  style: TrackStyle;
  pieces: Piece[];
  laps: number;
  opponents: number;
  items: boolean;
}

export interface ArchipelSave {
  format: number;
  plots: PlotSave[];
}

const CIRCUIT = "Ma boucle";

export function newPlot(name: string): PlotSave {
  return {
    name,
    circuit: CIRCUIT,
    style: "wood",
    pieces: [],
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
    side: one["side"] === -1 ? -1 : 1,
    rise: one["rise"] === -1 ? -1 : 1,
    ...(one["half"] === true ? { half: true } : {}),
  };
  if (kind !== "link") {
    return piece;
  }
  const link = record(one["link"]);
  return link && placed(link) && within(link["pull"], 1, REACH)
    ? {
        ...piece,
        link: {
          x: link["x"] as number,
          y: link["y"] as number,
          dir: link["dir"] as number,
          level: link["level"] as number,
          pull: link["pull"],
        },
      }
    : null;
}

export const cleanPlotName = (name: string) =>
  name.replaceAll(/\s+/g, " ").trim().slice(0, NAME_LENGTH);

function readPlot(value: unknown, name: string): PlotSave {
  const plot = newPlot(name);
  const one = record(value);
  if (!one) {
    return plot;
  }
  const list = Array.isArray(one["pieces"]) ? one["pieces"] : [];
  const text = (key: string, otherwise: string) => {
    const saved = one[key];
    return (typeof saved === "string" && cleanPlotName(saved)) || otherwise;
  };
  return {
    name: text("name", name),
    circuit: text("circuit", CIRCUIT),
    style: oneOf(one["style"], TRACK_STYLES, plot.style),
    pieces: list
      .slice(0, MAX_PIECES)
      .map((piece, k) => readPiece(piece, k + 1))
      .filter((piece) => piece !== null),
    laps: oneOf<number>(one["laps"], LAPS, plot.laps),
    opponents: oneOf<number>(one["opponents"], OPPONENTS, plot.opponents),
    items: one["items"] !== false,
  };
}

/**
 * L'enregistrement relu. `known` : false quand il n'a pas été compris en entier
 * (abîmé, d'une version plus récente) : en garder une copie avant d'écrire
 */
export function readArchipel(
  raw: string | null,
  name: string
): { plot: PlotSave; known: boolean } {
  if (raw === null) {
    return { plot: newPlot(name), known: true };
  }
  let value: Loose | null;
  try {
    value = record(JSON.parse(raw));
  } catch {
    value = null;
  }
  if (value?.["format"] !== ARCHIPEL_FORMAT || !Array.isArray(value["plots"])) {
    return { plot: newPlot(name), known: false };
  }
  const [first] = value["plots"] as unknown[];
  const plot = readPlot(first, name);
  const count = record(first)?.["pieces"];
  return {
    plot,
    known: !Array.isArray(count) || count.length === plot.pieces.length,
  };
}

export const writeArchipel = (plot: PlotSave): string =>
  JSON.stringify({
    format: ARCHIPEL_FORMAT,
    plots: [plot],
  } satisfies ArchipelSave);
