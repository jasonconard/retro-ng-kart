/**
 * Les phrases de l'île : de courts motifs originaux, écrits en degrés de gamme (0 : la
 * fondamentale) pour se jouer dans toutes. Le directeur en change la hauteur, le rythme
 * et la fin ; il n'invente pas de notes au hasard.
 */

/** [degré ou accord, temps, durée en temps, force 0..1] */
export type PhraseNote = readonly [
  degree: number | readonly number[],
  beat: number,
  length?: number,
  velocity?: number,
];

export type PhraseKind = "calme" | "route" | "arret";

export interface Phrase {
  id: string;
  kind: PhraseKind;
  /** Temps par minute */
  tempo: number;
  notes: readonly PhraseNote[];
}

const make =
  (kind: PhraseKind, tempo: number) =>
  (id: string, ...notes: PhraseNote[]): Phrase => ({ id, kind, tempo, notes });
const calm = make("calme", 66);
const slow = make("calme", 52);
const road = make("route", 104);
const stop = make("arret", 58);

export const PHRASES: readonly Phrase[] = [
  // La balade : une ou deux idées, de l'air
  calm("deux-gouttes", [4, 0, 2], [2, 1.5, 3, 0.6]),
  calm("question", [0, 0], [2, 0.75], [4, 1.5, 3]),
  calm("reponse", [6, 0], [4, 0.75], [3, 1.5], [2, 2.25, 3, 0.6]),
  calm("grand-pas", [0, 0, 2], [7, 1, 3, 0.7]),
  calm("clairiere", [[0, 4], 0, 4, 0.6], [8, 1.5, 2], [7, 2.25, 3, 0.6]),
  calm("herbe", [4, 0, 0.5], [5, 0.5, 0.5], [7, 1, 3]),
  calm("retour", [7, 0], [5, 1], [4, 1.5], [0, 3, 3, 0.6]),
  calm("fenetre", [[0, 2, 4], 0, 4, 0.55]),
  calm("escalier", [2, 0], [3, 0.5], [4, 1], [8, 2, 3, 0.6]),
  calm("echo", [5, 0], [5, 1.5, 1, 0.5], [5, 3, 3, 0.28]),
  calm("plume", [9, 0, 1, 0.6], [7, 0.66, 1, 0.6], [4, 1.33, 3, 0.6]),
  calm("balance", [2, 0], [4, 1], [2, 2], [1, 3, 3, 0.6]),
  slow("une-note", [4, 0, 4]),
  slow("quinte", [[0, 4], 0, 4, 0.6]),
  slow("loin", [7, 0, 3, 0.6], [6, 2, 4, 0.45]),
  slow("soupir", [5, 0, 2], [4, 1, 4, 0.55]),
  slow("nuage", [[1, 5], 0, 3, 0.55], [[0, 4], 2.5, 4, 0.5]),
  slow("lueur", [[2, 6], 0, 4, 0.55], [9, 1.5, 3, 0.4]),
  slow("ancre", [0, 0, 4, 0.7], [4, 1.5, 3, 0.45], [9, 3, 3, 0.35]),
  slow("trois-pas", [0, 0], [1, 1], [4, 2, 4, 0.6]),
  // La route : des arpèges légers, un élan
  road("foulee", [0, 0], [4, 0.5], [7, 1], [4, 1.5], [8, 2, 2]),
  road(
    "galop",
    [0, 0, 1, 0.8],
    [2, 0.33],
    [4, 0.66],
    [7, 1, 2],
    [5, 2, 2, 0.6]
  ),
  road("montee", [0, 0], [2, 0.5], [4, 1], [6, 1.5], [9, 2, 3]),
  road("descente", [9, 0], [7, 0.5], [5, 1], [4, 1.5], [2, 2, 3]),
  road("rebond", [4, 0], [7, 0.75], [4, 1.5], [9, 2.25, 2]),
  road("ruban", [2, 0], [4, 0.5], [5, 1], [4, 1.5], [2, 2], [0, 2.5, 3]),
  road("elan", [[0, 4], 0, 1, 0.6], [7, 1], [8, 1.5], [11, 2, 3]),
  road("lacets", [4, 0], [2, 0.5], [5, 1], [4, 1.5], [7, 2, 3]),
  road("roue", [0, 0], [4, 0.5], [9, 1], [4, 1.5], [0, 2], [4, 2.5], [8, 3, 3]),
  road("vent", [7, 0], [8, 0.33], [9, 0.66], [11, 1, 3]),
  road("relance", [4, 0], [4, 0.5, 1, 0.5], [7, 1], [[2, 9], 2, 3, 0.6]),
  road("cap", [0, 0], [7, 0.5], [4, 1], [8, 1.5], [5, 2], [9, 2.5, 3]),
  // L'arrêt : la signature d'un lieu
  stop(
    "horizon",
    [[0, 4], 0, 5, 0.6],
    [2, 1],
    [6, 2],
    [7, 3, 2],
    [4, 4.5, 4, 0.6]
  ),
  stop("refuge", [[0, 2, 4], 0, 4, 0.5], [7, 1.5], [6, 2.25], [4, 3, 4]),
  stop("source", [4, 0], [7, 0.5], [9, 1], [8, 2, 2], [[0, 4], 3.5, 5, 0.55]),
  stop("veille", [0, 0, 3], [5, 1.5], [4, 2.5], [[1, 5], 4, 5, 0.5]),
  stop("memoire", [7, 0], [6, 1], [4, 1.5], [2, 2.5], [[0, 4], 4, 5, 0.55]),
  stop(
    "lanterne",
    [2, 0],
    [4, 0.75],
    [9, 1.5, 2],
    [7, 3],
    [[0, 2], 4, 5, 0.55]
  ),
  stop(
    "rivage",
    [[0, 4], 0, 3, 0.55],
    [5, 1.5],
    [[1, 5], 3, 3, 0.5],
    [7, 4.5, 4]
  ),
  stop("cime", [0, 0, 4], [4, 1, 4], [8, 2, 4], [11, 3.5, 5, 0.5]),
];

export const phrasesOf = (kind: PhraseKind) =>
  PHRASES.filter((p) => p.kind === kind);

/** La signature d'un lieu : toujours la même pour un biome */
export function signatureOf(biome: string | null, cave: boolean): Phrase {
  const all = phrasesOf("arret");
  let hash = 0;
  for (const c of cave ? "grotte" : (biome ?? "ile")) {
    hash = (hash * 31 + c.charCodeAt(0)) >>> 0;
  }
  return all[hash % all.length];
}
