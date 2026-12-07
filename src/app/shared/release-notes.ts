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
export const RELEASE_NOTES: ReleaseNote[] = [];
