/**
 * Les autocollants des animaux rares : posé sur le kart, il remplace l'emblème du
 * pilote (kart3d.ts) ; gagné en rencontrant l'animal (son id : sa page du carnet)
 */
export const STICKERS = [
  "renard-blanc",
  "mouton-nuage",
  "yeti-timide",
  "macareux-pirate",
  "bebe-dinosaure",
  "pigeon-dore",
  "dragon-bambou",
  "cerf-spores",
  "ours-moussu",
  "mammouth-fantome",
  "phenix-cendre",
  "dragon-cascade",
  "singe-musicien",
  "axolotl-lanterne",
  "baleine-etoiles",
  "bernard-kart",
  "tortue-ile",
  "perroquet-fantome",
] as const;

export type StickerId = (typeof STICKERS)[number];

export function isSticker(id: unknown): id is StickerId {
  return (STICKERS as readonly unknown[]).includes(id);
}

/** Son image (48 × 48 px, un écusson rond comme les emblèmes) */
export function stickerUrl(id: string): string {
  return `assets/img/emblems/rares/${id}.png`;
}
