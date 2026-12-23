/**
 * L'aspect du dessus d'un tablier (hub-decks.ts), le nombre lu par son shader
 * (tsl/hub-deck.tsl.ts) : des planches (1, 2), des plaques de métal (3 et plus), et la
 * bande de bord de chacun
 */
export const DECK_LOOK = {
  /** Des planches, une poutre plus sombre au bord */
  planks: 1,
  /** Des planches, un vibreur clair et braise au bord (Lava Works) */
  lavaPlanks: 2,
  /** Des plaques rivetées, un liseré jaune et noir (l'usine, le labo) */
  factory: 3,
  /** Des plaques rivetées, un vibreur clair et braise (Lava Works) */
  lavaPlates: 4,
  /** Des plaques rivetées, un liseré de laiton (la Gorge rouage) */
  brass: 5,
  /** Des plaques rivetées seules (une spirale : ses murets sont déjà bandés) */
  bare: 6,
  /** Une plaque d'une route tordue : sa normale à la place du motif */
  bent: -1,
} as const;
