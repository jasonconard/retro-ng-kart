import type { FolkSpecies } from "./folk-models";

/**
 * Le peuple de chaque habitant (cadrage du 2026-12-29), par son id : les donneurs des
 * défis à thème et les champions (theme-table.ts), les habitants à indice, les
 * garagistes et les marchands (village/), les commissaires des coupes (cup-hosts.ts).
 * Une zone, un peuple ; des humains là où l'histoire le demande (la ville, le village de
 * départ, le hameau, le gala). Absent : le vieux villageois (Zorblax n'est d'ici nulle part).
 */
const BY_SPECIES: Readonly<Partial<Record<FolkSpecies, readonly string[]>>> = {
  human: [
    "delivery-ville",
    "night-ville",
    "indice-ville",
    "garage-neon-harbour",
    "coupe-neon",
    "coupe-prestige-ville",
    "coupe-prestige-gala",
    "coupe-prestige-riviera",
    "coupe-galaxie-station",
    "coupe-mystere-rouage",
    "village-crier",
    "village-mechanic",
    "village-tailor",
    "village-guide",
    "village-gardener",
    "village-well",
    "village-walker-1",
    "village-walker-2",
    "village-child",
    "hamlet-greeter",
    "hamlet-fisher",
    "hamlet-child",
  ],
  robot: [
    "duel-ville",
    "coupe-neon-port",
    "coupe-galaxie",
    "coupe-organisateur",
  ],
  pig: [
    "collect-campagne",
    "precision-campagne",
    "duel-campagne",
    "indice-campagne",
    "coupe-prestige",
  ],
  fox: [
    "duel-sakura",
    "quete-sakura",
    "marchand-sakura",
    "coupe-sauvage-ninja",
  ],
  monkey: [
    "chase-bambou",
    "collect-bambou",
    "duel-bambou",
    "indice-bambou",
    "marchand-bambou",
  ],
  bear: ["night-nord", "indice-nord", "coupe-sauvage"],
  hedgehog: ["duel-nord", "marchand-nord", "coupe-mystere-champignon"],
  penguin: ["escape-toundra", "indice-toundra", "coupe-sauvage-viking"],
  walrus: ["collect-toundra", "duel-toundra", "marchand-toundra"],
  ibex: [
    "rings-montagne",
    "duel-montagne",
    "indice-montagne",
    "marchand-montagne",
    "coupe-neon-glace",
  ],
  salamander: [
    "escape-volcan",
    "duel-volcan",
    "indice-volcan",
    "marchand-volcan",
    "coupe-neon-lave",
    "coupe-sauvage-volcan",
  ],
  crab: ["escape-basalte", "indice-basalte"],
  otter: [
    "collect-basalte",
    "duel-basalte",
    "marchand-basalte",
    "coupe-mystere-cite",
  ],
  crane: ["precision-gres", "duel-gres", "indice-gres", "marchand-gres"],
  goldmonkey: ["rings-gres"],
  fennec: ["duel-desert", "garage-mirage", "coupe-mystere"],
  camel: ["chase-desert", "indice-desert"],
  frog: ["night-sud", "quete-sud", "coupe-galaxie-labo"],
  crocodile: ["delivery-sud", "duel-sud", "marchand-sud"],
  gull: ["collect-cote", "indice-cote"],
  pelican: ["duel-cote", "marchand-cote"],
};

const SPECIES = new Map<string, FolkSpecies>(
  Object.entries(BY_SPECIES).flatMap(([species, ids]) =>
    ids.map((id): [string, FolkSpecies] => [id, species as FolkSpecies])
  )
);

/** Tous ceux qui ont un peuple (les essais : chacun existe) */
export const FOLK_IDS: readonly string[] = [...SPECIES.keys()];

/** Le peuple de cet habitant (undefined : le villageois) */
export const speciesOf = (id: string): FolkSpecies | undefined =>
  SPECIES.get(id);
