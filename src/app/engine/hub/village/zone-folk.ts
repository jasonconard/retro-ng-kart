import type { VillagerLook } from "../hub-props";
import type { CarnetRegionId } from "../carnet/carnet-catalog";
import { ADULT, VillageFolk } from "./village-folk";

/**
 * Les habitants des ZONES, en données à la main (l'île n'est pas régénérée), dessinés et
 * bavards comme ceux du village (hub-village.ts) :
 *
 * - `indice` : un par zone qui n'avait que ses donneurs de défis. Ses répliques mènent à
 *   du vrai : un animal rare de sa zone (son heure, sa météo), un défi, un lieu ;
 * - `commerce` : le garage de Clémence hors du village (la même boutique, et ce
 *   qui ne se vend que dans sa zone : zone-merchants.ts) ;
 * - `quete` : ceux qui n'ont que des quêtes à proposer (quests/quest-table.ts), dans les
 *   deux zones sans habitant à indice.
 *
 * Les collines sakura ont Vieux Brumaire (météo et indices : hub-forecast.ts), le sud a
 * Père Marée (islet-folk.ts). Chaque réplique dit de quoi elle parle (`about`) et de
 * quel côté (`toward`) : zone-folk.spec.ts les compare aux données de l'île, et contrôle
 * chaque place (biome, sol, routes, circuits, parcours des défis).
 */

export type Compass =
  | "nord"
  | "sud"
  | "est"
  | "ouest"
  | "nord-est"
  | "nord-ouest"
  | "sud-est"
  | "sud-ouest";

/** De quoi parle une réplique : un animal rare, un défi, un lieu du carnet */
export type FolkAbout =
  { species: string } | { challenge: string } | { place: string };

export interface FolkLine {
  text: string;
  about?: FolkAbout;
  /** Le côté annoncé dans la réplique, vu de l'habitant */
  toward?: Compass;
}

export interface ZoneFolk extends VillageFolk {
  zone: CarnetRegionId;
  role: "indice" | "commerce" | "quete";
  says: readonly FolkLine[];
}

function look(
  tunic: string,
  tunicDark: string,
  hat: string,
  hatDark = tunicDark
): VillagerLook {
  return { tunic, tunicDark, hat, hatDark };
}

function folk(
  one: Omit<ZoneFolk, "scale" | "lines" | "gesture"> &
    Partial<Pick<ZoneFolk, "gesture">>
): ZoneFolk {
  return {
    scale: ADULT,
    gesture: "idle",
    ...one,
    lines: one.says.map((line) => line.text),
  };
}

/** Les garages hors du village : près d'eux aussi, la boutique des véhicules */
export const FIELD_GARAGES: readonly string[] = [
  "garage-neon-harbour",
  "garage-mirage",
];

export const ZONE_FOLK: readonly ZoneFolk[] = [
  folk({
    id: "indice-ville",
    zone: "ville",
    role: "indice",
    name: "Basile du balai",
    x: 4058,
    y: 11_399,
    rotation: 247,
    gesture: "work",
    look: look("#e0a030", "#a87420", "#3a4a5a"),
    says: [
      {
        text: "J'ai vu un pigeon tout en or, en plein jour, au milieu des gris. Roule au pas : il se vexe pour un rien.",
        about: { species: "pigeon-dore" },
      },
      {
        text: "Nox allume ses lanternes la nuit, vers le Toit Néon. Avant 20 heures, inutile d'insister : ça dort.",
        about: { challenge: "night-ville" },
      },
      {
        text: "À Neon Harbour, au nord, Gigi Jante tient un garage. Tu y trouveras des véhicules, et beaucoup de mouettes.",
        about: { place: "neon-harbour" },
        toward: "nord",
      },
    ],
  }),
  folk({
    id: "garage-neon-harbour",
    zone: "ville",
    role: "commerce",
    name: "Gigi Jante",
    // (hors des 420 px de l'entrée de la course : elle passerait devant sa boutique)
    x: 3025,
    y: 9563,
    rotation: 200,
    look: look("#2f7f8a", "#225c64", "#e67e22"),
    says: [
      {
        text: "Clémence m'envoie ses véhicules par bateau. Les mêmes qu'au village, avec un peu de sel.",
      },
      {
        text: "Des pièces plein les poches ? Arrête-toi là, je t'ouvre le garage !",
      },
    ],
  }),
  folk({
    id: "indice-campagne",
    zone: "campagne",
    role: "indice",
    name: "Colin des moutons",
    x: 8152,
    y: 11_918,
    rotation: 45,
    look: look("#8a6a4a", "#644c34", "#efe6d0"),
    says: [
      {
        text: "En journée, par temps gris, je compte un mouton de trop. Il broute au-dessus des autres. Au-dessus !",
        about: { species: "mouton-nuage" },
      },
      {
        text: "Fermière Paulette a encore perdu ses œufs, à l'est d'ici. Les poules, elles, trouvent ça très drôle.",
        about: { challenge: "collect-campagne" },
        toward: "est",
      },
      {
        text: "Au sud-ouest, une cigogne couve un œuf plus gros qu'elle. Il faudrait voler pour lui dire bonjour.",
        about: { place: "nid-montgolfieres" },
        toward: "sud-ouest",
      },
    ],
  }),
  folk({
    id: "indice-bambou",
    zone: "bambou",
    role: "indice",
    name: "Ping du bosquet",
    x: 4022,
    y: 4777,
    rotation: 180,
    look: look("#c0562a", "#8e3e1e", "#d9b24a"),
    says: [
      {
        text: "En journée, sous la pluie, un bambou respire vers l'Allée des Lanternes. Les autres font semblant de rien.",
        about: { species: "dragon-bambou" },
      },
      {
        text: "Moine Bao court après un voleur, au sud, près de la Fontaine des Moines. Il court très mal. Aide-le !",
        about: { challenge: "chase-bambou" },
        toward: "sud",
      },
      {
        text: "Les pêches de l'oratoire disparaissent toujours. Je n'ai rien vu. Et ce n'est pas du jus, sur mes doigts.",
        about: { place: "bambou-oratoire" },
      },
    ],
  }),
  folk({
    id: "indice-nord",
    zone: "nord",
    role: "indice",
    name: "Dédé Copeau",
    x: 9960,
    y: 2993,
    rotation: 0,
    gesture: "work",
    look: look("#b03a2e", "#7e2a21", "#4a3a2a"),
    says: [
      {
        text: "Au petit matin, dans la brume, une colline ronfle du côté de la Forêt Potage. N'y plante rien !",
        about: { species: "ours-moussu" },
      },
      {
        text: "Sapinette cherche un duel au Château de la Hulotte, au sud. Les arbres ont déjà parié.",
        about: { challenge: "duel-nord" },
        toward: "sud",
      },
      {
        text: "Certaines nuits, l'air se remplit de spores chez les champignons géants. Un cerf y marche, tout en lumière.",
        about: { species: "cerf-spores" },
      },
    ],
  }),
  folk({
    id: "indice-toundra",
    zone: "toundra",
    role: "indice",
    name: "Nanouk Moufle",
    x: 12_782,
    y: 3966,
    rotation: 270,
    look: look("#4a8ab8", "#35658a", "#f0f0f4", "#c8d0dc"),
    says: [
      {
        text: "Dans le blizzard, à l'est, vers la Combe des Bois de renne, un ami immense se promène. Sans laisser de traces.",
        about: { species: "mammouth-fantome" },
        toward: "est",
      },
      {
        text: "À l'est, en haut d'une paroi gelée, quelqu'un vend des glaces. Il faut de sacrés pneus pour en goûter une.",
        about: { place: "grotte-bleue" },
        toward: "est",
      },
      {
        text: "Olaf cherche ses éclats d'aurore, juste à côté. Il raconte une histoire par éclat. Compte large.",
        about: { challenge: "collect-toundra" },
      },
    ],
  }),
  folk({
    id: "indice-montagne",
    zone: "montagne",
    role: "indice",
    name: "Edmée du refuge",
    x: 16_084,
    y: 3120,
    rotation: 182,
    look: look("#8a3a5a", "#642a42", "#f0e6d2"),
    says: [
      {
        text: "Je laisse une tasse dehors. En journée, quand il neige, un sapin vient la boire. Un sapin avec des pieds.",
        about: { species: "yeti-timide" },
      },
      {
        text: "Rocaille t'attend à Frost Peak, au sud. Son duel finit ici : je garde la soupe au chaud.",
        about: { challenge: "duel-montagne" },
        toward: "sud",
      },
      {
        text: "Loin à l'ouest, des macaques se prélassent dans les sources chaudes. Ils ne rendent jamais les serviettes.",
        about: { place: "sources-macaques" },
        toward: "ouest",
      },
    ],
  }),
  folk({
    id: "indice-volcan",
    zone: "volcan",
    role: "indice",
    name: "Zélie Cendrée",
    x: 24_570,
    y: 9267,
    rotation: 295,
    look: look("#5a5a64", "#42424a", "#e0622a"),
    says: [
      {
        text: "Le soir, s'il neige des cendres, regarde le petit tas vers l'Observatoire. Lui aussi te regarde.",
        about: { species: "phenix-cendre" },
      },
      {
        text: "Braise lance des duels à l'Observatoire du Volcan, tout au nord. Prends de l'eau. Beaucoup d'eau.",
        about: { challenge: "duel-volcan" },
        toward: "nord",
      },
      {
        text: "Ambre annonce une coulée de lave tous les matins. Un jour, elle aura raison, et on rira moins.",
        about: { challenge: "escape-volcan" },
      },
    ],
  }),
  folk({
    id: "indice-basalte",
    zone: "basalte",
    role: "indice",
    name: "Loïc Casier",
    x: 27_199,
    y: 8114,
    rotation: 39,
    look: look("#2a4a7a", "#1e3558", "#e8c030"),
    says: [
      {
        text: "En journée, dans les embruns, un macareux borgne compte les bourses sur la lande, au sud. Recompte la tienne après.",
        about: { species: "macareux-pirate" },
        toward: "sud",
      },
      {
        text: "Yvon guette la marée aux Marches du Géant, au sud. Pour l'instant, c'est la marée qui gagne.",
        about: { challenge: "escape-basalte" },
        toward: "sud",
      },
      {
        text: "Au nord, sur un îlot, un phare ne s'allume plus. Quelqu'un devrait monter. Pas moi, j'ai mes casiers.",
        about: { place: "ilot-phare" },
        toward: "nord",
      },
    ],
  }),
  folk({
    id: "indice-gres",
    zone: "gres",
    role: "indice",
    name: "Mei des ponts",
    x: 27_287,
    y: 20_475,
    rotation: 313,
    look: look("#3f8f7a", "#2d6858", "#d9743a"),
    says: [
      {
        text: "En fin de journée, sous le soleil, un air de musique monte de la corniche. Coupe le moteur : c'est un concert.",
        about: { species: "singe-musicien" },
      },
      {
        text: "Quand il pleut, une partie de la Cascade du Dragon coule vers le haut. C'est au nord, et c'est normal.",
        about: { species: "dragon-cascade" },
        toward: "nord",
      },
      {
        text: "Loin à l'ouest, Singe Doré fait passer les karts dans des anneaux. Il note le style. Il note sévèrement.",
        about: { challenge: "rings-gres" },
        toward: "ouest",
      },
    ],
  }),
  folk({
    id: "indice-desert",
    zone: "desert",
    role: "indice",
    name: "Nour des caravanes",
    x: 15_948,
    y: 12_400,
    rotation: 90,
    look: look("#3a6ab0", "#2b5088", "#e8d8b0", "#c8b890"),
    says: [
      {
        text: "Les nuits étoilées, un tout petit dinosaure cherche sa mère, au nord d'ici. Roule doucement : il s'attache vite.",
        about: { species: "bebe-dinosaure" },
        toward: "nord",
      },
      {
        text: "Barkhane t'attend pour un duel aux Ruines du désert, au sud-ouest. Prévois une pelle.",
        about: { challenge: "duel-desert" },
        toward: "sud-ouest",
      },
      {
        text: "Au sud, le Relais du Mirage existe pour de vrai. On y ouvre même un garage. J'ai pincé la pompe pour vérifier.",
        about: { place: "relais-mirage" },
        toward: "sud",
      },
    ],
  }),
  folk({
    id: "garage-mirage",
    zone: "desert",
    role: "commerce",
    name: "Sacha Plein-Pot",
    x: 16_356,
    y: 17_226,
    rotation: 225,
    look: look("#d0483a", "#96322a", "#7ad7e0", "#4a98a0"),
    says: [
      {
        text: "Ici, c'est le garage de Clémence, version désert. Les mêmes véhicules, et le sable est offert.",
      },
      {
        text: "Tu as des pièces ? J'ai des véhicules. On devrait s'entendre !",
      },
    ],
  }),
  folk({
    id: "indice-cote",
    zone: "cote",
    role: "indice",
    name: "Mousse Bigorneau",
    x: 1922,
    y: 7104,
    rotation: 36,
    look: look("#e8e0d0", "#b8b0a0", "#c03030"),
    says: [
      {
        text: "En journée, sous le soleil, un gros coquillage roule tout seul sur la plage. J'ai vérifié : il a des roues.",
        about: { species: "bernard-kart" },
      },
      {
        text: "Facteur Marin cherche ses bouteilles, un peu au sud. Du courrier par la mer… Et on s'étonne des retards !",
        about: { challenge: "collect-cote" },
        toward: "sud",
      },
      {
        text: "Capitaine Embrun défie les pilotes au Repaire des Forbans, à l'autre bout de l'île. Un duel, puis on est copains.",
        about: { challenge: "duel-cote" },
      },
    ],
  }),
  // (les donneurs de quêtes des deux zones sans habitant à indice : quests/)
  folk({
    id: "quete-sakura",
    zone: "sakura",
    role: "quete",
    name: "Hana Râteau",
    x: 5021,
    y: 6010,
    rotation: 0,
    gesture: "work",
    look: look("#f2a8c4", "#c87a9c", "#8a5a3a"),
    says: [
      {
        text: "Je ratisse les pétales. Il en tombe d'autres. Je ratisse. C'est un métier d'avenir.",
        about: { place: "dojo" },
      },
      {
        text: "Kaede s'entraîne près du Dojo. Si tu la bats, fais semblant que c'était difficile.",
        about: { challenge: "duel-sakura" },
      },
    ],
  }),
  folk({
    id: "quete-sud",
    zone: "sud",
    role: "quete",
    name: "Firmin Ressort",
    x: 6238,
    y: 16_027,
    rotation: 199,
    gesture: "work",
    look: look("#7a8a96", "#55626c", "#e8a020"),
    says: [
      {
        text: "Je répare les robots de l'Usine. Enfin, je leur parle, et ils se réparent pour avoir la paix.",
        about: { place: "usine-robots" },
      },
      {
        text: "Rosalie Boulon a démonté ses freins. J'ai les freins ici, si quelqu'un en cherche.",
        about: { challenge: "duel-sud" },
      },
    ],
  }),
];
