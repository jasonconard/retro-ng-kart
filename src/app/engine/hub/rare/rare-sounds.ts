/**
 * Les voix des animaux rares : de vraies prises (Freesound, CC0) et un son fabriqué,
 * choisis à l'oreille par le joueur (tools/sfx/rare-voices.py ; leurs sources :
 * tools/sfx/sfx-catalog.json). `call` : il se manifeste ; `leave` : il s'en va ;
 * `coin` : la pièce du macareux ramassée.
 */
export type RareSoundKind = "call" | "leave" | "coin";

/** Ceux de chaque espèce (le renard blanc n'en a pas) : leur volume, tout près */
export const RARE_SOUNDS: Record<
  string,
  Partial<Record<RareSoundKind, number>>
> = {
  "mouton-nuage": { leave: 1 },
  "yeti-timide": { leave: 1 },
  "macareux-pirate": { leave: 1, coin: 0.7 },
  "bebe-dinosaure": { call: 1, leave: 1 },
  "pigeon-dore": { leave: 1 },
  "dragon-bambou": { leave: 1 },
  "cerf-spores": { leave: 1 },
  "ours-moussu": { leave: 1 },
  "mammouth-fantome": { leave: 1 },
  "phenix-cendre": { call: 1, leave: 1 },
  "dragon-cascade": { leave: 1 },
  // (sa flûte revient souvent : plus douce)
  "singe-musicien": { call: 0.8, leave: 0.8 },
  "axolotl-lanterne": { leave: 1 },
  "baleine-etoiles": { leave: 1 },
  "bernard-kart": { leave: 1 },
  "tortue-ile": { call: 1, leave: 1 },
  "perroquet-fantome": { call: 1, leave: 1 },
};

const fileOf = (species: string, kind: string) =>
  `assets/sfx/rares/${species}-${kind}.mp3`;

/** Le son d'un animal rare, null : muet */
export function rareSound(
  species: string,
  kind: RareSoundKind
): { url: string; volume: number } | null {
  const volume = RARE_SOUNDS[species]?.[kind];
  return volume === undefined ? null : { url: fileOf(species, kind), volume };
}

/** Tous ses fichiers (chargés dès qu'il se montre : aucun retard ensuite) */
export function rareSoundFiles(species: string): string[] {
  return Object.keys(RARE_SOUNDS[species] ?? {}).map((kind) =>
    fileOf(species, kind)
  );
}
