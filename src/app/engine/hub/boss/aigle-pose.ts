import { Object3D } from "three";
import type { Aigle, AigleState } from "./aigle";

/**
 * Les poses de l'Aigle des cimes : son modèle est fait de pièces rigides articulées
 * (design/boss/blender/aigle_kit.py), sans squelette. Une pose est une liste d'angles
 * (degrés) ; on passe de l'une à l'autre en douceur, le battement des ailes en plus.
 */

/** Aile : flèche, roulis, levée ; avant-aile ; bout ; corps, tête, pattes, bec, queue */
export type EaglePose = readonly [
  number,
  number,
  number,
  number,
  number,
  number,
  number,
  number,
  number,
  number,
  number,
  number,
  number,
  number,
];

export const EAGLE_POSES = {
  fly: [0, 0, 10, 0, 0, -6, 0, 0, -6, 4, 4, 70, 0, 0],
  /** Il freine, les serres en avant */
  brake: [-6, -34, 26, 4, 0, 4, 6, 0, 6, 44, -40, -14, 8, 16],
  dive: [-48, 14, 8, -26, 0, 0, -14, 0, 0, -34, 12, 40, 14, -8],
  slam: [-20, -10, 38, -10, 0, 12, -6, 0, 8, 14, -4, -4, 20, 18],
  skim: [-8, 0, 4, -6, 0, -4, -4, 0, -4, -4, 8, 60, 12, 0],
  hover: [4, -26, 22, 4, 0, 4, 6, 0, 0, 36, -30, 10, 10, 14],
  perch: [-86, 74, 0, -8, 4, 0, 8, 0, 0, 46, -46, -46, 0, -10],
  /** Au nid, les ailes ouvertes pour intimider */
  spread: [-16, -30, 34, -2, 0, 8, 4, 0, 10, 50, -48, -50, 18, 16],
  scream: [-10, -24, 30, -4, 0, 6, 4, 0, 8, 40, -20, -20, 26, 18],
  bow: [-86, 74, -4, -8, 4, 0, 8, 0, 0, 30, -62, -30, 0, -14],
} as const satisfies Record<string, EaglePose>;

export type EaglePoseId = keyof typeof EAGLE_POSES;

/** Sa pose dans chaque état, l'ampleur (degrés) et le rythme (par s) de ses ailes */
const STATES: Readonly<
  Record<AigleState, readonly [EaglePoseId, number, number]>
> = {
  wait: ["fly", 24, 1.15],
  stalk: ["hover", 30, 1.8],
  dive: ["dive", 0, 1],
  rise: ["fly", 38, 2.4],
  land: ["brake", 30, 2.4],
  perched: ["perch", 0, 1],
  leave: ["fly", 42, 2.6],
  flap: ["hover", 40, 1.7],
  blow: ["hover", 46, 3.4],
  line: ["fly", 26, 1.6],
  skim: ["skim", 4, 1],
  phase: ["scream", 34, 2.2],
  tonest: ["brake", 30, 2.2],
  nest: ["perch", 0, 1],
  brace: ["spread", 7, 1.5],
  hurl: ["spread", 40, 3.2],
  dead: ["bow", 0, 1],
};

export function eagleStance(foe: Pick<Aigle, "state">, progress: number) {
  const [pose, flap, pace] = STATES[foe.state];
  // (la chute finie, il s'étale ; près de se poser, il freine : avant, il vole)
  if (foe.state === "rise" && progress < 0.22) {
    return { pose: "slam" as const, flap: 0, pace: 1 };
  }
  if ((foe.state === "land" || foe.state === "tonest") && progress < 0.45) {
    return { pose: "fly" as const, flap: 34, pace: 2 };
  }
  if (foe.state === "dead" && progress < 0.8) {
    return { pose: "brake" as const, flap: 26, pace: 1.6 };
  }
  return { pose, flap, pace };
}

export const EAGLE_PARTS = [
  "Aigle_body",
  "Aigle_head",
  "Aigle_jaw",
  "Aigle_tail",
  "Aigle_wingL",
  "Aigle_foreL",
  "Aigle_tipL",
  "Aigle_wingR",
  "Aigle_foreR",
  "Aigle_tipR",
  "Aigle_legL",
  "Aigle_legR",
] as const;

const rad = (degrees: number) => (degrees * Math.PI) / 180;

/**
 * Le modèle (axes glTF : devant +Z, haut +Y) mis dans la pose `at` ; `beat` : la levée de
 * ses ailes en plus (degrés) ; `turn` : sa tête tournée de côté (rad) ; `bank` : penché
 */
export function poseEagle(
  parts: readonly Object3D[],
  at: readonly number[],
  beat: number,
  turn: number,
  bank: number
) {
  const [body, head, jaw, tail] = parts;
  body.rotation.set(-rad(at[9] + beat * 0.05), 0, bank, "ZYX");
  head.rotation.set(-rad(at[10]), turn, 0, "YXZ");
  jaw.rotation.x = rad(at[12]);
  tail.rotation.x = rad(at[13] - beat * 0.12);
  for (const [s, first, leg] of [
    [1, 4, 10],
    [-1, 7, 11],
  ]) {
    for (let k = 0; k < 3; k++) {
      // (le bout de l'aile suit avec un temps de retard : il plie en montant)
      const lift = beat * [1, 0.45, 0.35][k];
      parts[first + k].rotation.set(
        rad(at[k * 3 + 1]),
        -s * rad(at[k * 3]),
        s * rad(at[k * 3 + 2] + lift),
        "ZYX"
      );
    }
    parts[leg].rotation.x = -rad(at[11]);
  }
}
