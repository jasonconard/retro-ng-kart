import { GROTTO_DOOR } from "../grotto/grotto-layout";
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
  // (en mer, les remous droit devant, le rocher et sa cascade derrière eux)
  grotte: {
    name: "La Grotte engloutie",
    at: [GROTTO_DOOR.sea.x + 60, GROTTO_DOOR.sea.y + 90, 0, 214],
    dive: true,
    lent: "plongée et pneus à griffes prêtés",
  },
};
