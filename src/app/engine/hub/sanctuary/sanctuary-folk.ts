import type { IslandNpc } from "../island";
import { KEEPER, SANCTUARY, Z, fromSanctuary } from "./sanctuary";

/** Le gardien du parvis : une vieille statue moussue, qui a eu le temps de réfléchir */
export const sanctuaryNpcs = (): IslandNpc[] => {
  const at = fromSanctuary(KEEPER.u, KEEPER.v);
  const view = fromSanctuary(KEEPER.u + 14, KEEPER.v - 22);
  return [
    {
      id: "sanctuaire-gardien",
      name: "Granit, le gardien",
      nameEn: "Granite, the keeper",
      x: at.x,
      y: at.y,
      head: KEEPER.tall,
      view: [view.x, view.y],
      lines: [
        "Quatre sceaux, quatre pouvoirs. La porte compte très bien. Moi, je compte surtout les siècles.",
        "Un sceau éteint, c'est un pouvoir qui te manque. Un sceau allumé, c'est un pouvoir que tu as. J'ai mis cent ans à trouver la formule.",
        "L'eau, la pierre, le vent, puis presque rien. Celui qui entre géant n'arrive jamais au cœur.",
        "Tu peux t'arrêter en route : la rune de gauche te ramènera où tu en étais. À droite, le sablier. Il est pressé, lui.",
        "Le dernier visiteur est passé en courant. Il a crié un nombre. Depuis, je me demande si c'était un bon temps.",
      ],
    },
  ];
};

/** On lui parle sur son parvis (pas du bas de la rampe, ni du gouffre) */
export const nearKeeper = (h: number): boolean =>
  h > SANCTUARY.base + Z.deck - 6 && h < SANCTUARY.base + Z.deck + 24;
