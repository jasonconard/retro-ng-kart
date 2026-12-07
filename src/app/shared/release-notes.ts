/** What changed in one version of the game, in simple words for the players. */
export interface ReleaseNote {
  /** Version number, as in package.json (without the "v"). */
  version: string;
  /** Release date (YYYY-MM-DD). */
  date: string;
  /** One simple sentence per change, in French, from the player's point of view. */
  notes: string[];
}

/**
 * Release notes shown in the game (Paramètres → Données, « À propos »). The latest
 * version comes first. Updated at each release by the `release` Claude skill
 * (.claude/skills/release/SKILL.md).
 */
export const RELEASE_NOTES: ReleaseNote[] = [
  {
    version: "0.1.1",
    date: "2026-12-07",
    notes: [
      "Le jeu a un numéro de version. Le jeu installé sur l'écran d'accueil propose la nouvelle version dès qu'elle est prête, jamais en pleine course.",
      "Courses contre 7 adversaires, coupes, défis et une arène avec 6 jeux, sur une vingtaine de circuits.",
      "Nouveau mode Île : une grande île à parcourir librement, avec le jour et la nuit et une météo propre à chaque région.",
      "L'île : chaque circuit a son site à visiter, et les courses en intérieur sont devenues des bâtiments.",
      "L'île : villages, ville, châteaux, tours de guet, temple sakura, marais lumineux, ruisseaux qui descendent des collines.",
      "L'île : sur la route de Frost Peak, un vrai tunnel sous le col et des galeries taillées dans la falaise.",
    ],
  },
];
