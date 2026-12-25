/**
 * Les dessins des affiches et des bouts de carte (treasures.ts), en traits : une image SVG
 * de 120 × 64. Chaque trait : son tracé, sa couleur, plein ou non.
 */
export interface Stroke {
  d: string;
  color: string;
  fill?: true;
}

const INK = "#7a5b46";
const SEA = "#4f9dbb";
const RED = "#d9453d";
const cross = (x: number, y: number): Stroke => ({
  d: `M${x - 4} ${y - 4}l8 8M${x + 4} ${y - 4}l-8 8`,
  color: RED,
});

export const SKETCHES: Readonly<Record<string, readonly Stroke[]>> = {
  // (deux grues, le quai, un trou de souris et ses notes)
  ville: [
    { d: "M4 54h112", color: INK },
    { d: "M24 54V14l26 0M24 14l-10 8M44 14v16", color: INK },
    { d: "M58 54V22l24 0M58 22l-8 7M76 22v12", color: INK },
    { d: "M94 54v-6a6 6 0 0 1 12 0v6z", color: INK, fill: true },
    {
      d: "M95 38v-12l8-2v11M95 38a2 2 0 1 1-1-2M103 35a2 2 0 1 1-1-2",
      color: RED,
    },
    { d: "M4 60q6-4 12 0t12 0 12 0 12 0", color: SEA },
  ],
  // (le virage de la route, un planeur en pointillé, le piton et la couronne)
  montagne: [
    { d: "M6 30h22q10 0 10-10V4", color: INK },
    { d: "M44 22q20-6 40 14", color: SEA },
    { d: "M56 12l10 7-13 1z", color: SEA, fill: true },
    { d: "M82 60l4-20h18l4 20z", color: INK, fill: true },
    { d: "M87 38l-2-10 6 5 4-8 4 8 6-5-2 10z", color: "#dfa325", fill: true },
  ],
  // (quatre lucioles autour d'un bocal, la cabane et le sentier)
  sud: [
    { d: "M50 24h20v4l3 4v18H47V32l3-4z", color: INK },
    { d: "M30 16l2 0M90 16l2 0M28 50l2 0M92 50l2 0", color: "#a9c92f" },
    {
      d: "M26 12l4 3M36 12l-3 3M86 12l4 3M96 12l-3 3M24 46l4 3M34 46l-3 3M88 46l4 3M98 46l-3 3",
      color: INK,
    },
    { d: "M108 40l6-6 6 6v12h-12z", color: INK, fill: true },
    { d: "M4 62q50-6 104-10", color: INK },
  ],
  // (le cercle de pierres, la table de glace à l'est)
  toundra: [
    { d: "M20 32m-14 0a14 14 0 1 0 28 0a14 14 0 1 0-28 0", color: INK },
    { d: "M40 40q18 6 34 2", color: INK },
    { d: "M74 42l18-14", color: SEA },
    { d: "M90 26h20l4 24H86z", color: SEA, fill: true },
    cross(100, 18),
  ],
  // (deux falaises, un pilier seul entre elles, le vent)
  gres: [
    { d: "M2 8h28v44H2z", color: INK, fill: true },
    { d: "M92 18h26v34H92z", color: INK, fill: true },
    { d: "M58 26h12l3 26H55z", color: "#c98a5c", fill: true },
    { d: "M34 10q12-4 24 6M36 16q8-2 16 4", color: SEA },
    cross(64, 16),
  ],
  // (le château, la plage, trois bouées en rond)
  cote: [
    { d: "M50 4v10h4V9h4v5h4V9h4v5h4V4z", color: "#c9a23a", fill: true },
    { d: "M4 20q14-4 28 0t28 0 28 0 28 0", color: SEA },
    { d: "M60 20v20", color: INK },
    {
      d: "M44 38a3 3 0 1 0 .1 0M76 38a3 3 0 1 0 .1 0M60 56a3 3 0 1 0 .1 0",
      color: RED,
    },
    cross(60, 46),
  ],
};
