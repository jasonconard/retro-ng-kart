import { CANYON_RIM } from "./canyon-layout";

/** Un lieu où `hubDebug.lieu` emmène : où poser le kart (x, y, hauteur, cap) */
export interface LonePlace {
  name: string;
  at: readonly [number, number, number, number];
  glide?: boolean;
  dive?: boolean;
  /** Ce qui est prêté, dit à la console */
  lent: string;
}

/** Les lieux d'essai, par leur nom court */
export const LONE_PLACES: Readonly<Record<string, LonePlace | undefined>> = {
  // (au bord du plateau, au-dessus du premier courant, le canyon devant)
  canyon: {
    name: "Le Grand Canyon des Vents",
    at: [22_700, 11_370, CANYON_RIM + 2, 207],
    glide: true,
    lent: "planeur et pneus à griffes prêtés",
  },
};
