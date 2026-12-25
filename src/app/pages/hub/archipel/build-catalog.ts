import type { BuildTab } from "../../../engine/hub/archipel/archipel.service";
import type { PieceKind } from "../../../engine/hub/archipel/pieces";
import type { TextKey } from "../../../shared/i18n/i18n.service";

export type Family =
  "all" | "straight" | "turn" | "height" | "speed" | "loop" | "fork" | "trap";

/** Une pièce du tiroir, dans l'ordre de la maquette */
export interface DrawerPiece {
  kind: PieceKind;
  family: Exclude<Family, "all">;
  image: string;
  label: TextKey;
}

const piece = (
  kind: PieceKind,
  family: DrawerPiece["family"],
  image: string
): DrawerPiece => ({
  kind,
  family,
  image: `assets/hub/archipel/pc-${image}.png`,
  label: `arch.piece.${kind}` as TextKey,
});

export const DRAWER: readonly DrawerPiece[] = [
  piece("straight", "straight", "droite"),
  piece("short", "straight", "courte"),
  piece("turn", "turn", "virage"),
  piece("tight", "turn", "serre"),
  piece("chicane", "turn", "chicane"),
  piece("climb", "height", "montee"),
  piece("climbTurn", "height", "montvir"),
  piece("bridge", "height", "pont"),
  piece("boost", "speed", "planche"),
  piece("ramp", "speed", "tremplin"),
  piece("loop", "loop", "looping"),
  piece("wall", "loop", "paroi"),
  piece("fork", "fork", "fourche"),
  piece("spikes", "trap", "piege"),
  piece("press", "trap", "presse"),
  piece("shock", "trap", "electrique"),
];

export const FAMILIES: readonly { id: Family; label: TextKey }[] = [
  { id: "all", label: "arch.family.all" },
  { id: "straight", label: "arch.family.straight" },
  { id: "turn", label: "arch.family.turn" },
  { id: "height", label: "arch.family.height" },
  { id: "speed", label: "arch.family.speed" },
  { id: "loop", label: "arch.family.loop" },
  { id: "fork", label: "arch.family.fork" },
  { id: "trap", label: "arch.family.trap" },
];

/** Les onglets */
export const TABS: readonly {
  id: BuildTab;
  icon: string;
  label: TextKey;
}[] = [
  { id: "relief", icon: "mountain", label: "arch.tab.relief" },
  { id: "biomes", icon: "palette", label: "arch.tab.biomes" },
  { id: "track", icon: "route", label: "arch.tab.track" },
  { id: "decor", icon: "trees", label: "arch.tab.decor" },
];

/** Ce que dit la bulle du raccord, d'après la pièce qui manque */
export function linkLabel(kind: PieceKind): TextKey {
  switch (kind) {
    case "straight":
    case "short":
      return "arch.link.straight";
    case "turn":
    case "tight":
      return "arch.link.turn";
    case "climb":
    case "climbTurn":
      return "arch.link.climb";
    default:
      return "arch.link.link";
  }
}

/**
 * L'allure moyenne d'un tour (px/s) fois la cylindrée (enums/difficulty.ts : 150 en
 * 100cc, 80 en 200cc), mesurée avec les adversaires sur quatre pistes
 */
const LAP_PACE = 13_200;

/** Un temps (ms) : 0:23.8 ; `rough` : 0:24 */
export function lapText(ms: number, rough = false): string {
  const tenths = Math.round(ms / 100);
  const minutes = Math.floor(tenths / 600);
  const seconds = (tenths - minutes * 600) / 10;
  return rough
    ? `${Math.floor(Math.round(ms / 1000) / 60)}:${String(Math.round(ms / 1000) % 60).padStart(2, "0")}`
    : `${minutes}:${seconds.toFixed(1).padStart(4, "0")}`;
}

/** La durée d'un tour de cette longueur (px) dans cette cylindrée, à peu près */
export const lapEstimate = (length: number, difficulty: number) =>
  lapText(((length * difficulty) / LAP_PACE) * 1000, true);
