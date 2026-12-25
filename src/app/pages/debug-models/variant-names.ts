import {
  ALPINE_SITE,
  BAMBOO_GROVE,
  DRAGON_BONE,
  GORGE_HOUSE,
  GORGE_MINE,
  GORGE_PROP,
  GORGE_STEAM,
  GORGE_WORKS,
  HIGH_SITE,
  LAVA_PROP,
  LAVA_WORKS,
  MARS_BASE,
  OPEN_SITE,
  PIRATE_PROP,
  VIKING_PROP,
  VIKING_VILLAGE,
} from "../../engine/hub/hub-props";
import { BEACH_PROP } from "../../engine/hub/props/beachprop";
import { BEAVER_WOOD } from "../../engine/hub/props/beaverwood";
import { UNDERGROWTH } from "../../engine/hub/props/undergrowth";

/*
 * Les noms des variantes des décors pour la page cachée /debug/models (la recherche,
 * la liste des variantes) : ceux que le code connaît. Écrits à la main d'après les
 * commentaires de hub-props.ts (LIVESTOCK_PARTS, les PARTS de chaque type), sinon les
 * clés des objets `bits` des types en pièces (leurs noms en anglais).
 */

/** Les variantes décrites dans les commentaires (en français) */
const NAMED: Record<string, Record<number, string>> = {
  // (farms.py, LIVESTOCK_PARTS : l'ordre de LIVESTOCK_MODELS)
  livestock: { 0: "mouton", 1: "vache brune", 2: "vache noire", 3: "cochon" },
  soupprop: {
    1: "grande marmite de soupe",
    2: "carotte géante",
    4: "brocoli géant",
    8: "tas de légumes",
  },
  woodland: {
    1: "bouquet de bouleaux",
    2: "arbre d'automne",
    4: "arbre mort",
    8: "tronc couché moussu",
    16: "souche moussue",
  },
  potageprop: {
    1: "poireau géant (lampe)",
    2: "poireau géant",
    4: "chou",
    8: "citrouilles",
    16: "muret de rondins",
    32: "muret de rondins blancs",
    64: "lanterne calebasse",
  },
  valhallaprop: {
    1: "blocs runiques (allumés)",
    2: "blocs runiques",
    4: "brasero",
    8: "poteau dragon",
    16: "bannière",
    32: "arbre givré",
    64: "esprit guerrier",
    128: "travée de pont",
    256: "pied de rocher",
  },
  nordprop: {
    1: "pierre runique",
    2: "brasero",
    4: "râtelier de boucliers",
    8: "palissade",
    16: "porte de la palissade",
    32: "arbre spectral",
  },
  gardenprop: {
    1: "balançoire",
    2: "banc",
    4: "corde à linge",
    8: "arbre fruitier",
    16: "perches et fanion du gué",
    32: "cairn du gué",
  },
  dojohall: {
    1: "salle du dojo",
    2: "salle latérale",
    4: "porte",
    8: "pavillon de la cloche",
    16: "pagode",
    32: "torii",
  },
  dojowall: {
    1: "mur de la cour",
    2: "lanterne de pierre",
    4: "clôture de bambou",
    8: "marches du temple",
  },
  castlekeep: {
    1: "donjon",
    2: "porte",
    4: "bannière rouge",
    8: "bannière blanche",
    16: "bannière sombre",
    32: "portail de galerie",
    64: "tourelle d'angle",
  },
  tinastand: {
    1: "tribune",
    2: "tour de chronométrage",
    4: "stands",
    8: "portique de départ",
  },
  tinaprop: {
    1: "piste",
    2: "mur de pneus",
    4: "drapeau à damier",
    8: "mât d'éclairage",
    16: "panneau",
    32: "podium",
  },
  ninjaprop: {
    1: "mannequin d'entraînement",
    2: "cible à shuriken",
    4: "passerelle rouge",
  },
  minecart: { 0: "wagon sur ses rails", 1: "rails seuls" },
};

/** Les types en pièces dont les variantes sont les bits d'un objet nommé */
const BITS: Record<string, Record<string, number>> = {
  dragonbone: DRAGON_BONE.bits,
  gorgeworks: GORGE_WORKS.bits,
  gorgesteam: GORGE_STEAM.bits,
  gorgeprop: GORGE_PROP.bits,
  gorgehouse: GORGE_HOUSE.bits,
  gorgemine: GORGE_MINE.bits,
  alpinesite: ALPINE_SITE.bits,
  highsite: HIGH_SITE.bits,
  opensite: OPEN_SITE.bits,
  pirateprop: PIRATE_PROP.bits,
  lavaworks: LAVA_WORKS.bits,
  lavaprop: LAVA_PROP.bits,
  marsbase: MARS_BASE.bits,
  bamboogrove: BAMBOO_GROVE.bits,
  undergrowth: UNDERGROWTH.bits,
  beaverwood: BEAVER_WOOD.bits,
  beachprop: BEACH_PROP.bits,
  vikingprop: VIKING_PROP.bits,
  vikingvillage: VIKING_VILLAGE.bits,
};

/** Les noms connus des variantes d'un type (variante → nom) ; une variante faite de
 * plusieurs bits nommés (ses pièces) : leurs noms joints */
export function variantNames(
  type: string,
  variants: readonly number[]
): Record<number, string> {
  const named = NAMED[type];
  const bits = Object.entries(BITS[type] ?? {});
  const names: Record<number, string> = {};
  for (const v of variants) {
    const parts = bits.filter(([, bit]) => bit > 0 && (v & bit) === bit);
    const name =
      named?.[v] ??
      bits.find(([, bit]) => bit === v)?.[0] ??
      (parts.length > 0 ? parts.map(([name]) => name).join(" + ") : null);
    if (name) {
      names[v] = name;
    }
  }
  return names;
}
