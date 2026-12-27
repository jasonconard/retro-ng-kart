import type { IslandNpc } from "../island";
import { SQUARE } from "./city.data";

/** Marteline, la contremaîtresse des forges : la quête de l'enclume (quests/quest-table.ts) */

/** Au bord de la Place du Marteau, tournée vers la rue (rad, carte) ; plus grande que les autres */
export const FOREWOMAN = {
  id: "forgeronne",
  x: SQUARE.x + 19,
  y: SQUARE.y + 12,
  z: SQUARE.z,
  way: 0.95,
  scale: 1.4,
} as const;
/** Les enclumes qui attendent près d'elle : leur écart (px), leur cap, leur taille */
export const SPARES = [
  [11, -10, 0.5, 1],
  [14, -21, 1.4, 0.8],
] as const;

let npcs: IslandNpc[] | null = null;
export function forgeNpcs(): IslandNpc[] {
  const { id, x, y, z, way, scale } = FOREWOMAN;
  return (npcs ??= [
    {
      id,
      name: "Marteline Ducreuset",
      nameEn: "Marteline Ducreuset",
      x,
      y,
      h: z,
      head: 8.6 * scale,
      view: [x + Math.cos(way) * 46, y + Math.sin(way) * 46],
      lines: [
        "Ici, on tape d'abord et on discute après. Bonjour quand même.",
        "Le marteau-pilon, c'est mon réveil. Et celui de toute la vallée. De rien.",
        "Le train est toujours à l'heure. C'est l'heure qui est en retard.",
      ],
      linesEn: [
        "Here we hit first and talk later. Hello anyway.",
        "The big hammer is my alarm clock. And the whole valley's. You're welcome.",
        "The train is always on time. It's time that runs late.",
      ],
    },
  ]);
}
