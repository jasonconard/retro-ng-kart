import {
  CARNET_PLACES,
  CarnetRegionId,
  inRegion,
} from "../carnet/carnet-catalog";

/** Les biomes qu'on tolère en plus de ceux des lieux d'une zone */
const EXTRA_BIOMES: Partial<Record<CarnetRegionId, string[]>> = {
  // (un parc en ville, la plage du port)
  ville: ["meadow", "beach"],
  // (la clairière de Wukong, prêtée aux collines : challenge-catalog.ts)
  sakura: ["bamboo"],
  // (la bambouseraie est étroite : son drift finit sous les cerisiers voisins)
  bambou: ["sakura"],
  // (la toundra, ses bois de taïga et ses neiges)
  toundra: ["taiga", "snow"],
  nord: ["tundra"],
  // (les Villages de pêcheurs, au bord des collines sakura)
  cote: ["meadow", "sakura"],
  // (le désert au pied des piliers : les plateaux sont trop étroits pour des anneaux)
  gres: ["beach", "desert"],
  // (la jungle derrière la côte de basalte, sa lisière retouchée : la côte est trop
  // étroite et pentue pour un drift, celui du socle passe dans la jungle voisine)
  basalte: ["jungle"],
  sud: ["desert"],
};

/**
 * Les biomes d'une zone : ceux de ses lieux (carnet), et ceux qu'on y tolère. Un défi
 * de la zone part de l'un d'eux (course-planner.spec.ts, theme-planner.spec.ts ; les
 * outils de tools/challenges y cherchent)
 */
export function zoneBiomes(region: CarnetRegionId): string[] {
  return [
    ...new Set([
      ...CARNET_PLACES.filter((p) => inRegion(p, region)).map((p) => p.biome),
      ...(EXTRA_BIOMES[region] ?? []),
    ]),
  ];
}
