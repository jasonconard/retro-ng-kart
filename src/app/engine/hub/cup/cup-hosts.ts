import { ADULT, type VillageFolk } from "../village/village-folk";

/**
 * Les COMMISSAIRES DE COUPE : un habitant par coupe, près de son premier circuit, chez
 * qui elle se lance et se reprend (hub-page). Dessinés et bavards comme les autres
 * (hub-village.ts) ; leurs places viennent de tools/challenges/plan-merchants.ts,
 * contrôlées par cup-hosts.spec.ts.
 */
export interface CupHost extends VillageFolk {
  cup: string;
}

export const CUP_HOSTS: readonly CupHost[] = [
  // (la rue à l'est de Retro City, face à la chaussée)
  {
    id: "coupe-neon",
    cup: "neon",
    name: "Ziggy Damier",
    x: 3996,
    y: 12_147,
    rotation: 304,
    scale: ADULT,
    look: {
      tunic: "#ff2fa0",
      tunicDark: "#a81468",
      hat: "#25e6ff",
      hatDark: "#1489b8",
    },
    gesture: "call",
    lines: [
      "Quatre courses, une coupe, zéro sieste ! Je suis commissaire, et ma veste éclaire mieux que les lampadaires.",
      "J'agite le drapeau à damier même au petit déjeuner. Mes tartines finissent toujours premières.",
      "La ville, le port, la glace, la lave : prends un pull. Puis retire-le. Vite.",
    ],
    linesEn: [
      "Four races, one cup, zero naps! I'm the marshal, and my jacket outshines the street lamps.",
      "I wave the chequered flag even at breakfast. My toast always comes first.",
      "City, harbour, ice, lava: bring a jumper. Then take it off. Quickly.",
    ],
  },
];

/** La coupe de cet habitant (null : un autre habitant) */
export function cupOfHost(id: string | undefined): string | null {
  return CUP_HOSTS.find((host) => host.id === id)?.cup ?? null;
}
