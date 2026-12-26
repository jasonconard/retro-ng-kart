import type { CarnetRegionId } from "../../hub/carnet/carnet-catalog";

/** La zone du carnet où est chaque biome de l'île (celle de la plupart de ses lieux) */
export const BIOME_ZONES: Readonly<Record<string, CarnetRegionId>> = {
  city: "ville",
  meadow: "campagne",
  sakura: "sakura",
  bamboo: "bambou",
  forest: "nord",
  mushroom: "nord",
  taiga: "nord",
  tundra: "toundra",
  snow: "montagne",
  rock: "montagne",
  helcrater: "montagne",
  jungle: "volcan",
  forgevalley: "volcan",
  volcano: "volcan",
  blacksand: "volcan",
  basalt: "basalte",
  sandstone: "gres",
  desert: "desert",
  crystalwaste: "desert",
  redcanyon: "desert",
  gorge: "desert",
  swamp: "sud",
  wasteland: "sud",
  beach: "cote",
  sea: "cote",
};

/** La zone d'un biome ; ailleurs (le fond marin, une grotte sans biome) : le littoral */
export function zoneOf(biome: string | null): CarnetRegionId {
  return (biome && BIOME_ZONES[biome]) || "cote";
}
