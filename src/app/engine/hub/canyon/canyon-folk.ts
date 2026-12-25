import type { VillagerLook } from "../hub-props";
import type { IslandNpc } from "../island";
import { LEDGE } from "./canyon-layout";

/** L'habitante du refuge : le villageois des îlots à ses couleurs, sa bulle (hub-talk.ts) */
export const CANYON_FOLK = {
  id: "tante-bise",
  x: 21_752,
  y: 12_002,
  z: LEDGE.z,
  /** Elle regarde le vide, vers le nord-est (radians, monde) */
  turn: 0.5,
  size: 1.3,
  look: {
    tunic: "#2f8f8a",
    tunicDark: "#1f6663",
    hat: "#f0b93a",
    hatDark: "#c08a1e",
  } satisfies VillagerLook,
  name: "Tante Bise",
  nameEn: "Auntie Breeze",
  lines: [
    "Ma maison tient à la falaise par quatre cordes et une bonne dose d'optimisme.",
    "Ici, on ne balaie pas. On ouvre la porte.",
    "La poussière qui tourne, c'est l'ascenseur. Garde le saut, il fait le reste.",
    "Tu vois l'aiguille, au fond du cirque ? Les faucons y rangent ce qu'ils volent. Ils visent les pilotes.",
    "Plus de planeur ? Roule tout droit au fond : le canyon a une sortie. Le vent, lui, ne l'a jamais trouvée.",
    "Une fois, il n'y a pas eu de vent. On est tous tombés. C'était un mardi.",
  ],
  linesEn: [
    "My house hangs on the cliff by four ropes and a good deal of optimism.",
    "I never sweep. I just open the door.",
    "The swirling dust is the lift. Hold jump, it does the rest.",
    "See the needle, at the end of the canyon? The falcons keep what they steal up there. They aim for drivers.",
    "No glider? Just roll along the bottom: the canyon has a way out. The wind never found it.",
    "Once, there was no wind. We all fell over. It was a Tuesday.",
  ],
} as const;

/** Avec les autres personnages de l'île */
export function canyonNpcs(): IslandNpc[] {
  const { id, name, nameEn, x, y, size, lines, linesEn } = CANYON_FOLK;
  return [
    {
      id,
      name,
      nameEn,
      x,
      y,
      head: 9.6 * size,
      view: [x + 34, y - 10],
      lines: [...lines],
      linesEn: [...linesEn],
    },
  ];
}
