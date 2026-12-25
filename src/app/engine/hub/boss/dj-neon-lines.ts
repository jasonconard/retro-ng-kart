/** Les bulles d'aide de DJ Néon, une fois chacune (hud.boss.neon.<id>) */
export const NEON_BUBBLES = {
  red: "Dalles rouges : quitte-les avant le temps fort !",
  gold: "Sois sur une dalle dorée au temps fort : tu lui voles le rythme !",
  missed: "Raté ! Au temps fort, il faut être sur la dalle dorée",
  cut: "Ses prises sont à nu : fonce dedans !",
  late: "Il a tout rebranché ! Encore une dalle dorée",
  blur: "Plus de son, plus d'image : fonce sur lui !",
  again: "Il a sauté plus loin : encore un coup !",
  vinyl: "Un vinyle géant : quitte la ligne rose !",
  laser: "Lasers : saute-les, ou reste dans l'anneau vert !",
  last: "Le bouquet final : garde le rythme !",
} as const;

export type NeonLine = keyof typeof NEON_BUBBLES;
