import { FR_HUD } from "./fr-hud";

/** A key of the « hud » part */
export type HudKey = keyof typeof FR_HUD;
export type HudParams = Record<string, string | number>;
/** A text of the « hud » part in a language (I18nService.t, or hudFr) */
export type HudTr = (key: HudKey, params?: HudParams) => string;

/** A text to say in the player's language: its key, its values */
export interface HudSaid {
  key: HudKey;
  params?: HudParams;
}

/** The French text (the default of the pure functions, their tests) */
export const hudFr: HudTr = (key, params) =>
  FR_HUD[key].replace(/{(\w+)}/g, (all, name: string) =>
    params && name in params ? String(params[name]) : all
  );

/** « 1er », « 2e »… (« 1st », « 2nd »…) */
export const ordKey = (n: number): HudKey =>
  n === 1
    ? "hud.ord.1"
    : n === 2
      ? "hud.ord.2"
      : n === 3
        ? "hud.ord.3"
        : "hud.ord.n";
