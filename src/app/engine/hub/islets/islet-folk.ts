import type { IslandNpc } from "../island";

/**
 * Le pêcheur de la plage sous les marais : l'indice pour la première sortie en mer.
 * Dessiné par islets-view.ts (le villageois de hub-props.ts), sa bulle par hub-talk.ts
 */
export const FISHERMAN = { x: 8985, y: 19_262, size: 1.9 } as const;

export const isletNpcs = (): IslandNpc[] => [
  {
    id: "pecheur",
    name: "Père Marée",
    nameEn: "Old Tide",
    x: FISHERMAN.x,
    y: FISHERMAN.y,
    head: 18,
    view: [FISHERMAN.x - 90, FISHERMAN.y - 40],
    lines: [
      "Au sud-ouest, j'ai pêché près d'un îlot. Le lendemain, il avait bougé.",
      "Un kart qui flotte ? Alors va voir au large : la mer cache quatre îlots.",
      "Le vieux galion est échoué à l'ouest. On entre par sa proue ouverte.",
      "Le phare du nord-est ne s'allume plus. Personne n'ose monter.",
      "Au sud, des champignons grands comme des maisons. Saute dessus, tu verras !",
    ],
    linesEn: [
      "South-west of here I fished by an islet. The next day, it had moved.",
      "A kart that floats? Then head out: the sea hides four islets.",
      "The old galleon lies aground to the west. You get in through its open bow.",
      "The north-east lighthouse no longer shines. Nobody dares climb it.",
      "To the south, mushrooms as big as houses. Jump on one, you'll see!",
    ],
  },
];
