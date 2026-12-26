import { ADULT, type VillageFolk } from "../village/village-folk";

/**
 * Les COMMISSAIRES DE COUPE : un par circuit de chaque coupe, au bord de sa grille de
 * départ, tous dans la même veste. Chez n'importe lequel, la coupe se lance (depuis sa
 * première course) et se reprend (hub-page). Dessinés et bavards comme les autres
 * habitants (hub-village.ts) ; leurs places sont contrôlées par zone-merchants.spec.ts.
 */
export interface CupHost extends VillageFolk {
  cup: string;
  /** Le circuit à côté duquel il se tient */
  circuit: string;
}

/**
 * Si près de lui (px), la touche d'action est à sa coupe ; plus loin, dans le cercle de
 * l'entrée du circuit, elle lance la course seule
 */
export const CUP_HOST_REACH = 85;

/** La tenue de la Coupe Néon : la même pour ses quatre commissaires */
const NEON = {
  cup: "neon",
  scale: ADULT,
  look: {
    tunic: "#ff2fa0",
    tunicDark: "#a81468",
    hat: "#25e6ff",
    hatDark: "#1489b8",
  },
  gesture: "call",
} as const;

export const CUP_HOSTS: readonly CupHost[] = [
  {
    ...NEON,
    id: "coupe-neon",
    circuit: "city",
    name: "Ziggy Damier",
    x: 3367,
    y: 12_393,
    rotation: 34,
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
  {
    ...NEON,
    id: "coupe-neon-port",
    circuit: "harbour",
    name: "Marina Fluo",
    x: 2585,
    y: 9300,
    rotation: 90,
    lines: [
      "La Coupe Néon passe par ici ! Les mouettes aussi, mais elles ne respectent aucun drapeau.",
      "On m'a dit de porter une veste discrète. J'ai pris la moins rose du magasin.",
      "Inscris-toi ici, la coupe commence à Retro City. Le trajet est offert, pas le café.",
    ],
    linesEn: [
      "The Neon Cup comes through here! So do the seagulls, but they ignore every flag.",
      "They told me to wear something discreet. This was the least pink jacket in the shop.",
      "Sign up here, the cup starts in Retro City. The ride is free, the coffee isn't.",
    ],
  },
  {
    ...NEON,
    id: "coupe-neon-glace",
    circuit: "frost-peak",
    name: "Anatole Givre",
    x: 16_148,
    y: 5488,
    rotation: 22,
    lines: [
      "La Coupe Néon, c'est ici ! Enfin, je crois. Mon panneau est quelque part sous la neige.",
      "Je ne tremble pas, j'échauffe mon bras pour le drapeau à damier.",
      "Après Frost Peak, la coupe file dans la lave. J'ai demandé à échanger ma place : refusé.",
    ],
    linesEn: [
      "The Neon Cup is right here! I think. My sign is somewhere under the snow.",
      "I'm not shivering, I'm warming up my flag arm.",
      "After Frost Peak, the cup heads into the lava. I asked to swap places: denied.",
    ],
  },
  {
    ...NEON,
    id: "coupe-neon-lave",
    circuit: "lava-works",
    name: "Brigitte Braise",
    x: 23_618,
    y: 6307,
    rotation: 34,
    lines: [
      "Dernière étape de la Coupe Néon ! Si ma veste fume, c'est normal. Si elle flambe, préviens-moi.",
      "Le drapeau à damier était en tissu. Celui-ci est en tôle. Une longue histoire, très courte.",
      "Inscris-toi ici, la coupe commence à Retro City. Il y fait bon, il paraît.",
    ],
    linesEn: [
      "Last stop of the Neon Cup! If my jacket smokes, that's fine. If it burns, tell me.",
      "The chequered flag used to be cloth. This one is sheet metal. A long story, very short.",
      "Sign up here, the cup starts in Retro City. I hear it's cool there.",
    ],
  },
];

/** La coupe de cet habitant (null : un autre habitant) */
export function cupOfHost(id: string | null | undefined): string | null {
  return CUP_HOSTS.find((host) => host.id === id)?.cup ?? null;
}

/** Le commissaire à portée de main du kart (px de la carte ; null : aucun) */
export function cupHostAt(x: number, y: number): string | null {
  for (const host of CUP_HOSTS) {
    if (Math.hypot(host.x - x, host.y - y) < CUP_HOST_REACH) {
      return host.id;
    }
  }
  return null;
}
