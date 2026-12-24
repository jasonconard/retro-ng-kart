import {
  CARNET_SPECIES,
  CarnetRegionId,
  CarnetSpecies,
} from "./carnet-catalog";

/**
 * Les zones où vit chaque espèce (le menu Progression : montrée dans toutes, vue une
 * fois = cochée partout), la plus peuplée d'abord. Comptées sur l'île : les animaux
 * posés dans chaque zone de la carte (tools/hub/map_zones.py), les zones où une espèce
 * n'est qu'un oiseau égaré (moins d'une sur dix, ou un seul) laissées de côté.
 */
const ZONES: Record<string, readonly CarnetRegionId[]> = {
  "vache-brune": ["campagne"],
  "vache-noire": ["campagne"],
  mouton: ["campagne", "montagne"],
  cochon: ["campagne"],
  pigeon: ["ville"],
  mouette: ["cote", "basalte"],
  poisson: ["sud", "nord", "volcan"],
  crabe: ["cote"],
  corbeau: ["nord", "volcan", "sud"],
  passereau: ["nord", "volcan", "sakura"],
  papillon: ["campagne", "sakura", "bambou"],
  ecureuil: ["nord", "campagne"],
  renard: ["campagne", "sakura", "nord", "bambou"],
  hibou: ["nord", "montagne"],
  crocodile: ["sud", "volcan"],
  grenouille: ["volcan", "campagne", "sakura", "nord"],
  "escargot-geant": ["nord"],
  treant: ["nord"],
  tortue: ["cote"],
  flamant: ["sud", "campagne"],
  canard: ["campagne"],
  singe: ["volcan"],
  perroquet: ["volcan"],
  renne: ["nord", "montagne"],
  bouquetin: ["montagne"],
  lievre: ["montagne", "nord"],
  yack: ["montagne"],
  loup: ["montagne", "nord", "toundra"],
  aigle: ["montagne"],
  macaque: ["montagne"],
  manchot: ["montagne"],
  scorpion: ["desert", "sud"],
  lezard: ["desert", "sud", "volcan"],
  "chauve-souris": ["volcan", "nord", "montagne", "desert"],
  "robot-explorateur": ["sud"],
  gerboise: ["desert", "sud"],
  salamandre: ["volcan"],
  // (la gorge rouage : dans le grand désert, comme ses lieux)
  marmotte: ["desert"],
  cincle: ["desert"],
  "faucon-cuivre": ["desert"],
  dirigeable: ["desert"],
  "feu-follet": ["sud"],
  "panda-roux": ["bambou"],
  grue: ["bambou"],
  "boeuf-musque": ["toundra"],
  lagopede: ["toundra"],
  macareux: ["basalte"],
  phoque: ["basalte"],
  rhinopitheque: ["gres"],
  goral: ["gres"],
};

/** Les zones d'une espèce ; un animal rare : celle de sa stèle */
export function speciesZones(
  species: Pick<CarnetSpecies, "id" | "hintRegion">
): readonly CarnetRegionId[] {
  return ZONES[species.id] ?? (species.hintRegion ? [species.hintRegion] : []);
}

const BY_ZONE = new Map<CarnetRegionId, CarnetSpecies[]>();

/** Les espèces d'une zone, dans l'ordre du catalogue (ses animaux rares à la fin) */
export function zoneSpecies(zone: CarnetRegionId): readonly CarnetSpecies[] {
  let list = BY_ZONE.get(zone);
  if (!list) {
    list = CARNET_SPECIES.filter((kind) => speciesZones(kind).includes(zone));
    BY_ZONE.set(zone, list);
  }
  return list;
}

/** Celles qui comptent dans son avancement (pas les curiosités) */
export function countedInZone(zone: CarnetRegionId): readonly CarnetSpecies[] {
  return zoneSpecies(zone).filter((kind) => !kind.curiosity);
}
