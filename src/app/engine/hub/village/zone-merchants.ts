import type { CarnetRegionId } from "../carnet/carnet-catalog";
import { SKY_FOLK } from "../sky-garden/sky-folk";
import type { VillagerLook } from "../hub-props";
import {
  ADULT,
  GARAGE_KEEPER,
  VILLAGE_FOLK,
  VillageFolk,
} from "./village-folk";
import { ZONE_FOLK } from "./zone-folk";

/**
 * Les MARCHANDS DE ZONE : dans chaque zone, quelqu'un ouvre la boutique du garage sur ce
 * qui ne se vend que là (menu/zone-goods.ts). Trois l'étaient déjà : Clémence au village
 * de départ (la campagne), Gigi Jante à Neon Harbour (la ville), Sacha Plein-Pot au
 * désert ; en voici dix, en données à la main (l'île n'est pas régénérée), dessinés et
 * bavards comme les autres habitants (hub-village.ts). Tous ont le bonnet orange des
 * garagistes : on les reconnaît de loin.
 *
 * Leurs places : cherchées par tools/challenges/plan-merchants.ts, contrôlées par
 * zone-merchants.spec.ts (biome, sol, routes, circuits, parcours, voisins).
 */

/** Où l'on vend : une zone du carnet, ou les Jardins suspendus (sky-garden/) */
export type ShopZone = CarnetRegionId | "ciel";

export interface ZoneMerchant extends VillageFolk {
  zone: CarnetRegionId;
}

const HAT = "#e67e22";

function merchant(
  zone: CarnetRegionId,
  [name, x, y, rotation]: readonly [string, number, number, number],
  [tunic, tunicDark]: readonly [string, string],
  lines: readonly string[],
  linesEn: readonly string[]
): ZoneMerchant {
  const look: VillagerLook = { tunic, tunicDark, hat: HAT, hatDark: tunicDark };
  return {
    id: `marchand-${zone}`,
    zone,
    name,
    x,
    y,
    rotation,
    scale: ADULT,
    look,
    gesture: "idle",
    lines,
    linesEn,
  };
}

export const ZONE_MERCHANTS: readonly ZoneMerchant[] = [
  // (près du Château du Dédale Ninja)
  merchant(
    "sakura",
    ["Suzu Tirelire", 6405, 3878, 169],
    ["#e88aae", "#b8607f"],
    [
      "Un pétale sur ton pare-brise ? Cadeau de la maison. Tout le reste est à vendre.",
      "Mes carpes peintes nagent à contre-courant. Comme mes prix, mais en plus joli.",
    ],
    [
      "A petal on your windscreen? On the house. Everything else is for sale.",
      "My painted carp swim against the current. So do my prices, less gracefully.",
    ]
  ),
  // (la route de la Fontaine des Moines)
  merchant(
    "bambou",
    ["Tante Lian", 4409, 6016, 124],
    ["#3f8f5a", "#2c6640"],
    [
      "Peinture panda, garantie sans panda. Il a lu le contrat, puis il l'a mangé.",
      "Le jade est la couleur du calme. Ça n'a jamais empêché personne de foncer.",
    ],
    [
      "Panda paint, guaranteed panda-free. He read the contract, then he ate it.",
      "Jade is the colour of calm. It never stopped anyone from flooring it.",
    ]
  ),
  // (au pied du Château de la Hulotte)
  merchant(
    "nord",
    ["Gudrun Pelote", 11_539, 5691, 248],
    ["#b8433a", "#862f28"],
    [
      "Une maille à l'endroit, un virage à l'envers. Et voilà : ton kart a un pull.",
      "Sapin, laine et patience : tout vient d'ici. La patience, je n'en ai plus en stock.",
    ],
    [
      "Knit one, drift two. There you go: your kart has a jumper.",
      "Pine, wool and patience: all local. I'm out of stock on patience.",
    ]
  ),
  // (face au Cercle des Aurores)
  merchant(
    "toundra",
    ["Siku Grelotte", 14_395, 4549, 175],
    ["#5a7fc0", "#3e5a8c"],
    [
      "La nuit, je mets l'aurore en pot. Le plus dur, c'est de visser le couvercle.",
      "Il gèle à pierre fendre, et mes prix sont gelés aussi. Profites-en !",
    ],
    [
      "At night I put the aurora in jars. The hard part is getting the lid on.",
      "It's freezing out here, and so are my prices. Make the most of it!",
    ]
  ),
  // (la route de Frost Peak)
  merchant(
    "montagne",
    ["Gaston Meule", 15_441, 5410, 45],
    ["#d9b45a", "#a3833c"],
    [
      "Ma peinture a des trous, mon fromage aussi. Ne les mélange pas : j'ai essayé.",
      "Mon aileron givré reste givré, même au soleil. Moi aussi, d'ailleurs.",
    ],
    [
      "My paint has holes, and so does my cheese. Don't mix them up: I did.",
      "My frosted wing stays frosted, even in the sun. So do I, come to think of it.",
    ]
  ),
  // (à l'entrée de la vallée des forges)
  merchant(
    "volcan",
    ["Pépita Magma", 25_130, 7429, 247],
    ["#4a4048", "#322a30"],
    [
      "Garanti contre la lave ! Enfin, garanti orange. C'est presque pareil.",
      "L'obsidienne, c'est de la lave qui s'est calmée. J'attends ça de mes clients.",
    ],
    [
      "Guaranteed lava-proof! Well, guaranteed orange. Same thing, nearly.",
      "Obsidian is lava that calmed down. I wish my customers would.",
    ]
  ),
  // (la Lande des Macareux)
  merchant(
    "basalte",
    ["Enora Vitrail", 27_567, 9750, 310],
    ["#6a4aa8", "#4a3278"],
    [
      "Six côtés, six couleurs. La côte a eu l'idée avant moi, mais c'est moi qui encaisse.",
      "Un macareux m'a volé un échantillon. Il est très élégant, maintenant.",
    ],
    [
      "Six sides, six colours. The coast thought of it first, but I'm the one with the till.",
      "A puffin stole one of my samples. He looks very elegant now.",
    ]
  ),
  // (le Belvédère des Mille Piliers)
  merchant(
    "gres",
    ["Yun l'écaillère", 25_509, 19_728, 292],
    ["#c0503a", "#8a3626"],
    [
      "Ces écailles ? Un dragon les a laissées ici. S'il repasse, tu ne m'as jamais vue.",
      "Mille piliers, et pas un pour accrocher mon enseigne. Regarde plutôt la marchandise.",
    ],
    [
      "These scales? A dragon left them here. If he comes back, you never saw me.",
      "A thousand pillars, and not one to hang my sign on. Look at the goods instead.",
    ]
  ),
  // (le bord du marais lumineux)
  merchant(
    "sud",
    ["Marcel Récup", 11_075, 17_088, 338],
    ["#7a7a4a", "#555533"],
    [
      "Rien n'est volé : tout est tombé d'un camion. Le mien. Il penche.",
      "La rouille, c'est de la peinture qui travaille toute seule. Je ne compte que les heures.",
    ],
    [
      "None of it is stolen: it all fell off a lorry. Mine. It leans.",
      "Rust is just paint that does its own work. I only charge for the hours.",
    ]
  ),
  // (au pied des phares)
  merchant(
    "cote",
    ["Josée Bigorneau", 27_869, 14_414, 247],
    ["#2f5fa0", "#21446f"],
    [
      "La rayure marine amincit le kart. Les frites, beaucoup moins.",
      "Corail, sel et bonne humeur : tout est de saison. Surtout le sel.",
    ],
    [
      "Sailor stripes are slimming on a kart. Chips, rather less so.",
      "Coral, salt and good cheer: all in season. Mostly the salt.",
    ]
  ),
];

/** Qui ouvre la boutique, et sur les spécialités de quelle zone (son id d'habitant) */
export const SHOP_KEEPERS: ReadonlyMap<string, ShopZone> = new Map<
  string,
  ShopZone
>([
  [GARAGE_KEEPER, "campagne"],
  ["garage-neon-harbour", "ville"],
  ["garage-mirage", "desert"],
  ["jardins-oscar", "ciel"],
  ...ZONE_MERCHANTS.map(({ id, zone }) => [id, zone] as const),
]);

/** La zone dont cet habitant vend les spécialités (pas un marchand : null) */
export function shopZone(npc: string | undefined): ShopZone | null {
  return SHOP_KEEPERS.get(npc ?? "") ?? null;
}

/** Le nom du marchand d'une zone (le garage dit chez qui trouver ses spécialités) */
export function merchantName(
  zone: ShopZone,
  language: "fr" | "en" = "fr"
): string {
  const id = [...SHOP_KEEPERS].find(([, at]) => at === zone)?.[0];
  const folk = [
    ...ZONE_MERCHANTS,
    ...VILLAGE_FOLK,
    ...ZONE_FOLK,
    ...SKY_FOLK,
  ].find((one) => one.id === id);
  return (language === "en" ? folk?.nameEn : undefined) ?? folk?.name ?? "";
}
