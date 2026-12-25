import type { IslandNpc } from "../island";
import { GROUND, LEVEL, onMap } from "./beach-layout";

/** Marcello, le glacier, à côté de sa charrette */
const [X, Y] = onMap(GROUND.ice.x - 17, GROUND.ice.y + 3);
export const VENDOR = {
  id: "marcello-plage",
  x: X,
  y: Y,
  z: LEVEL,
  /** Où il regarde (rad, monde : 0 vers l'est, + vers le nord) */
  turn: -1.9,
  tall: 12,
  name: "Marcello, le glacier",
  nameEn: "Marcello, the ice-cream man",
  lines: [
    "Gelati ! Vanille, fraise, pistache ! La pistache, c'est du sable vert, mais personne ne s'est plaint.",
    "Le château ? Un enfant l'a commencé un matin. Sa mère l'a appelé pour goûter. On attend toujours qu'il revienne chercher sa pelle.",
    "Prenez la rampe, faites le tour du donjon, puis descendez le manche de la pelle. Au bout, visez le soleil de la serviette !",
    "Trop vite, vous finissez dans la dune. Trop doucement, dans le sable. Moi, je vends des glaces, je ne juge pas.",
    "Le râteau a fait des sillons. Mes boules de glace n'aiment pas du tout les sillons.",
    "Il y a quelqu'un dans le grand coquillage. Quelqu'un de tout petit, qui me doit trois cornets.",
  ],
  linesEn: [
    "Gelati! Vanilla, strawberry, pistachio! The pistachio is green sand, but nobody has complained.",
    "The castle? A child started it one morning. His mother called him in for tea. We're still waiting for him to come back for his spade.",
    "Take the ramp, drive round the keep, then go down the spade's handle. At the end, aim for the sun on the towel!",
    "Too fast and you end up in the dune. Too slow, in the sand. I sell ice cream, I don't judge.",
    "The rake left furrows. My ice-cream scoops don't care for furrows at all.",
    "There's someone in the big seashell. Someone very small, who owes me three cones.",
  ],
} as const;

/** Avec les autres personnages de l'île */
export function beachNpcs(): IslandNpc[] {
  const { id, name, nameEn, x, y, tall, lines, linesEn } = VENDOR;
  return [
    {
      id,
      name,
      nameEn,
      x,
      y,
      head: tall,
      view: [x - 10, y + 28],
      lines: [...lines],
      linesEn: [...linesEn],
    },
  ];
}
