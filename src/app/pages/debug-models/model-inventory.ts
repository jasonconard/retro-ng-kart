import { PILOT_LOCKS } from "../../engine/race/pilot-locks";
import {
  SPLIT_VARIANTS,
  hasFarModel,
  propTypeNames,
} from "../../engine/hub/hub-props";
import { LIGHT_PARTS, PILOT_LOOKS } from "../../engine/kart3d/kart3d-looks";
import type { Kart3dLook, PilotDetail } from "../../engine/kart3d/kart3d";
import { ALIEN_PROPS } from "../../engine/world/props/alien";
import { CASTLE_PROPS } from "../../engine/world/props/castle";
import { DOJO_PROPS } from "../../engine/world/props/dojo";
import { FROST_PROPS } from "../../engine/world/props/frost";
import { HARBOUR_PROPS } from "../../engine/world/props/harbour";
import { ICE_PROPS } from "../../engine/world/props/ice";
import { ROOFTOP_PROPS } from "../../engine/world/props/rooftop";
import type { PropBuilder } from "../../engine/world/lowpoly";
import {
  COMBAT_GADGETS,
  GaragePart,
  KART_GADGETS,
  TYRES,
  VEHICLES,
} from "../../menu/catalog";
import { OUTFITS } from "../../menu/outfits";
import { ISLAND_BIOMES, ISLAND_PROP_INDEX } from "./models-index";
import { variantNames } from "./variant-names";

/*
 * L'inventaire des modèles du jeu pour la page cachée /debug/models : ce qui existe
 * réellement dans le code, rangé par catégories puis par groupes (biome, kit, pièce
 * du kart). Rien de construit ici : les noms, les variantes, le modèle lointain, les
 * outils qui les écrivent (models-index.ts, généré depuis les données de l'île).
 */

export type ModelKind = "prop" | "kit" | "kart" | "boss";

export type CategoryId =
  | "decors"
  | "emblemes"
  | "pieces"
  | "course"
  | "faune"
  | "kits"
  | "karts"
  | "boss";

export const CATEGORIES: readonly { id: CategoryId; name: string }[] = [
  { id: "decors", name: "Décors de l'île" },
  { id: "emblemes", name: "Lieux emblématiques" },
  { id: "pieces", name: "Lieux en pièces" },
  { id: "course", name: "Routes, ponts et course" },
  { id: "faune", name: "Faune" },
  { id: "kits", name: "Kits des courses et arènes" },
  { id: "karts", name: "Véhicules et pilotes" },
  { id: "boss", name: "Boss" },
];

export interface ModelEntry {
  /** Unique : `${kind}:${key}` */
  id: string;
  name: string;
  category: CategoryId;
  /** Le groupe dans sa catégorie (biome, kit...) */
  group: string;
  kind: ModelKind;
  /** Le type de décor, la clé du kit, le fichier .glb */
  key: string;
  /** Les variantes (le 6e nombre d'un décor : pièces, teinte) ; [0] : une seule */
  variants: readonly number[];
  /** Les noms connus de ses variantes (variante → nom : cochon, vache...) */
  variantNames: Readonly<Record<number, string>>;
  /** Chaque variante dans son propre maillage (SPLIT_VARIANTS) */
  split: boolean;
  /** Un modèle lointain fait à la main (FAR_MODELS) */
  far: boolean;
  /** ...ou fait du sien sur les profils légers seulement (AUTO_FAR) */
  farLighter: boolean;
  /** Combien sur l'île */
  count: number;
  /** Ses biomes sur l'île (noms), les plus fréquents d'abord */
  biomes: readonly string[];
  /** L'identifiant de son biome principal (la palette par défaut) */
  biome: string | null;
  /** Le fichier ou les outils qui le génèrent */
  tools: readonly string[];
  /** Un kart : son allure */
  look?: Kart3dLook;
}

/** Les éléments des routes et des courses posés sur l'île (catégorie « course ») */
const COURSE_TYPES = new Set([
  "jumpramp",
  "landramp",
  "launchramp",
  "signpost",
  "tunnel",
  "tunnelsection",
  "harbourtunnel",
  "bridgestone",
  "bridgewood",
  "bridgedeck",
  "culvert",
  "cliffgallery",
  "gallery",
  "parapet",
  "breakwater",
  "frostrun",
  "hintstele",
  "trafficlight",
  "busstop",
  "lamppost",
]);

/** Les kits des courses et des arènes (world/props) et leur fichier */
export const KITS: readonly (readonly [
  string,
  string,
  Record<string, PropBuilder>,
])[] = [
  ["Toits (arène)", "world/props/rooftop.ts", ROOFTOP_PROPS],
  ["Dojo (arène)", "world/props/dojo.ts", DOJO_PROPS],
  ["Glace (arène)", "world/props/ice.ts", ICE_PROPS],
  ["Port néon (circuit)", "world/props/harbour.ts", HARBOUR_PROPS],
  ["Vaisseau alien (circuit)", "world/props/alien.ts", ALIEN_PROPS],
  ["Frost Peak (circuit)", "world/props/frost.ts", FROST_PROPS],
  ["Château ninja (circuit)", "world/props/castle.ts", CASTLE_PROPS],
];

/** Les modèles du boss Wukong (assets/models) */
export const BOSS_MODELS: readonly (readonly [string, string])[] = [
  ["boss-bourbeux", "Le Grand Bourbeux"],
  ["boss-wukong", "Wukong"],
  ["boss-wukong-far", "Wukong (lointain)"],
  ["boss-wukong-cloud", "Nuage de Wukong"],
  ["boss-wukong-cloud-far", "Nuage de Wukong (lointain)"],
  ["boss-kraken", "Le Kraken"],
  ["boss-kraken-far", "Le Kraken (lointain)"],
  ["boss-kraken-deep", "Le fond du Kraken"],
  ["boss-dragon-azur", "Dragon azur"],
  ["boss-aigle", "L'Aigle des cimes"],
  ["boss-aigle-far", "L'Aigle des cimes (lointain)"],
  ["boss-roi-champignon", "Le Roi champignon"],
  ["boss-roi-champignon-far", "Le Roi champignon (lointain)"],
  ["boss-colosse", "Le Colosse de givre"],
  ["boss-colosse-far", "Le Colosse de givre (lointain)"],
  ["boss-titan-lave", "Le Titan de lave"],
  ["boss-titan-lave-far", "Le Titan de lave (lointain)"],
  ["boss-capitaine", "Le Capitaine fantôme"],
  ["boss-capitaine-galion", "Le galion fantôme"],
  ["boss-capitaine-galion-far", "Le galion fantôme (lointain)"],
  ["boss-dj-neon", "DJ Néon"],
  ["boss-dj-neon-far", "DJ Néon (lointain)"],
  ["boss-moissonneuse", "La Moissonneuse"],
  ["boss-moissonneuse-far", "La Moissonneuse (lointain)"],
  ["boss-carpe-celeste", "La Carpe céleste"],
  ["boss-carpe-celeste-far", "La Carpe céleste (lointain)"],
];

const NO_PLACE = "Hors de l'île (non placés)";

/** Le nom d'un biome par son identifiant */
export function biomeName(id: string): string {
  return ISLAND_BIOMES.find(([biome]) => biome === id)?.[1] ?? id;
}

/** Les effets du kart éteints (des modèles nus) */
const NO_EFFECTS: Kart3dLook["effects"] = {
  flame: { on: false, color: "#ffffff" },
  neon: { on: false, color: "#ffffff" },
  trail: { on: false, color: "#ffffff" },
};

/** Le pilote des karts montrés pour un véhicule, une roue, un accessoire */
export const SHOWN_PILOT = "tooney";

function kartLook(change: Partial<Kart3dLook>): Kart3dLook {
  return {
    driver: SHOWN_PILOT,
    vehicle: "kart",
    wheel: "classique",
    accessory: null,
    effects: NO_EFFECTS,
    ...change,
  };
}

const pilotName = (id: string) =>
  PILOT_LOCKS[id]?.name ??
  id
    .split("-")
    .map((word) => word[0].toUpperCase() + word.slice(1))
    .join(" ");

function propEntry(type: string, fauna: boolean): ModelEntry {
  const index = ISLAND_PROP_INDEX[type];
  const split = SPLIT_VARIANTS[type];
  const hues = index?.hues ?? [0];
  let category: CategoryId = "decors";
  if (fauna) {
    category = "faune";
  } else if (index?.landmarks) {
    category = "emblemes";
  } else if (COURSE_TYPES.has(type)) {
    category = "course";
  } else if (split) {
    category = "pieces";
  }
  const biome = index?.biomes[0] ?? null;
  const variants = split ? [...split] : hues.length > 0 ? hues : [0];
  return {
    id: `prop:${type}`,
    name: type,
    category,
    group:
      category === "pieces" || category === "course"
        ? index?.count
          ? "Sur l'île"
          : NO_PLACE
        : biome
          ? biomeName(biome)
          : NO_PLACE,
    kind: "prop",
    key: type,
    variants,
    variantNames: variantNames(type, variants),
    split: !!split,
    far: hasFarModel(type),
    farLighter: !hasFarModel(type) && hasFarModel(type, true),
    count: index?.count ?? 0,
    biomes: (index?.biomes ?? []).map(biomeName),
    biome,
    tools: ["engine/hub/hub-props.ts", ...(index?.tools ?? [])],
  };
}

/** Les trois modèles d'un pilote, d'une tenue, d'un véhicule : ses variantes, dans cet ordre */
export const PILOT_DETAILS: readonly PilotDetail[] = ["full", "eco", "mini"];
const DETAIL_NAMES = { 0: "optimal", 1: "économique", 2: "super économique" };

/** ...pour un kart montré pour son pilote, ou qui a lui aussi ses modèles légers */
function withDetails(entry: ModelEntry, light = true): ModelEntry {
  if (!light) {
    return entry;
  }
  return {
    ...entry,
    variants: PILOT_DETAILS.map((_, i) => i),
    variantNames: DETAIL_NAMES,
  };
}

function kartEntry(
  key: string,
  name: string,
  group: string,
  look: Kart3dLook
): ModelEntry {
  return {
    id: `kart:${key}`,
    name,
    category: "karts",
    group,
    kind: "kart",
    key,
    variants: [0],
    variantNames: {},
    split: false,
    far: false,
    farLighter: false,
    count: 0,
    biomes: [],
    biome: null,
    tools: [
      "engine/kart3d/kart3d.ts",
      `assets/models/${look.vehicle}.glb`,
      `assets/models/${look.outfit ?? look.driver}.glb`,
    ],
    look,
  };
}

const withModel = (parts: readonly GaragePart[]) =>
  parts.filter(
    (part, i) =>
      part.model && parts.findIndex((other) => other.model === part.model) === i
  );

/** Tous les modèles, catégorie par catégorie (l'ordre de CATEGORIES), groupe par groupe */
export function buildInventory(): ModelEntry[] {
  const { models, fauna } = propTypeNames();
  const faunaSet = new Set(fauna);
  const props = [
    ...models.filter((type) => !faunaSet.has(type)),
    ...fauna.filter((type) => !models.includes(type)),
  ].map((type) => propEntry(type, faunaSet.has(type)));

  const kits = KITS.flatMap(([group, file, builders]) =>
    Object.keys(builders).map((key): ModelEntry => ({
      id: `kit:${key}`,
      name: key,
      category: "kits",
      group,
      kind: "kit",
      key,
      variants: [0],
      variantNames: {},
      split: false,
      far: false,
      farLighter: false,
      count: 0,
      biomes: [],
      biome: null,
      tools: [`engine/${file}`],
    }))
  );

  const karts = [
    ...VEHICLES.map((part) =>
      withDetails(
        kartEntry(
          `vehicle-${part.model}`,
          part.name,
          "Véhicules",
          kartLook({ vehicle: part.model })
        ),
        LIGHT_PARTS.has(part.model)
      )
    ),
    ...Object.keys(PILOT_LOOKS).map((driver) =>
      withDetails(
        kartEntry(
          `pilot-${driver}`,
          pilotName(driver),
          "Pilotes",
          kartLook({ driver })
        )
      )
    ),
    ...OUTFITS.map(({ id, driverId, name, model }) =>
      withDetails(
        kartEntry(
          `outfit-${id}`,
          `${pilotName(driverId)} · ${name}`,
          "Tenues",
          kartLook({ driver: driverId, outfit: model })
        )
      )
    ),
    ...withModel(TYRES).map((part) =>
      withDetails(
        kartEntry(
          `wheel-${part.model}`,
          part.name,
          "Roues",
          kartLook({ wheel: part.model })
        ),
        LIGHT_PARTS.has(`wheel-${part.model}`)
      )
    ),
    ...withModel([...KART_GADGETS, ...COMBAT_GADGETS]).map((part) =>
      kartEntry(
        `acc-${part.model}`,
        part.name,
        "Accessoires",
        kartLook({ accessory: part.model ?? null })
      )
    ),
  ];

  const bosses = BOSS_MODELS.map(([key, name]): ModelEntry => ({
    id: `boss:${key}`,
    name,
    category: "boss",
    group: "Wukong",
    kind: "boss",
    key,
    variants: [0],
    variantNames: {},
    split: false,
    far: false,
    farLighter: false,
    count: 0,
    biomes: [],
    biome: "jungle",
    tools: ["engine/hub/boss/wukong-view.ts", `assets/models/${key}.glb`],
  }));

  const all = [...props, ...kits, ...karts, ...bosses];
  const order = (entry: ModelEntry) =>
    CATEGORIES.findIndex((category) => category.id === entry.category);
  // (the groups in their first entry's order, the places off the island last)
  return all
    .map((entry, i) => ({ entry, i }))
    .sort(
      (a, b) =>
        order(a.entry) - order(b.entry) ||
        Number(a.entry.group === NO_PLACE) -
          Number(b.entry.group === NO_PLACE) ||
        a.entry.group.localeCompare(b.entry.group, "fr") ||
        a.i - b.i
    )
    .map(({ entry }) => entry);
}

/** Sans accents ni casse */
const plain = (text: string) =>
  text
    .normalize("NFD")
    .replaceAll(/[\u0300-\u036F]/g, "")
    .toLowerCase();

/** Un texte cherché dans le nom, la clé, les groupes ou le nom d'une variante (sans
 * accents ni casse) */
export function matchesSearch(entry: ModelEntry, search: string): boolean {
  const wanted = plain(search.trim());
  return (
    !wanted ||
    [entry.name, entry.key, entry.group].some((text) =>
      plain(text).includes(wanted)
    ) ||
    matchingVariant(entry, search) !== null
  );
}

/** La première variante dont le nom contient le texte cherché, sinon null */
export function matchingVariant(
  entry: ModelEntry,
  search: string
): number | null {
  const wanted = plain(search.trim());
  if (!wanted) {
    return null;
  }
  const found = entry.variants.find((v) =>
    plain(entry.variantNames[v] ?? "").includes(wanted)
  );
  return found ?? null;
}

/** Une variante dans la liste : son nombre, son nom s'il est connu */
export function variantLabel(entry: ModelEntry, v: number): string {
  const name = entry.variantNames[v];
  return name ? `${v} · ${name}` : `${v}`;
}
