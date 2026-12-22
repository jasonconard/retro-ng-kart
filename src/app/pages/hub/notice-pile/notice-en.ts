/**
 * The notices' texts in English (the pile shows them so when the game is in English):
 * the notices are written in French by the services that push them (the notebook, the
 * bosses, the challenges; their sounds read the French eyebrow), the pile translates
 * their fixed words here. Names (places, animals, bosses, successes) stay as they are.
 */
const NOTICE_EN: [RegExp, string][] = [
  [/^Succès débloqué$/, "Achievement unlocked"],
  [/^Lieu découvert$/, "Place discovered"],
  [/^Nouvelle photo$/, "New photo"],
  [/^Nouveau tampon !$/, "New stamp!"],
  [/^Animal rare découvert$/, "Rare animal discovered"],
  [/^Curiosité !$/, "Curiosity!"],
  [/^Animal découvert$/, "Animal discovered"],
  [/^Nouvelle couleur !$/, "New colour!"],
  [/^Zone complète !$/, "Zone complete!"],
  [/^Prélude$/, "Prelude"],
  [/^Boss endormi · défis (\d+)\/(\d+)$/, "Sleeping boss · challenges $1/$2"],
  [/^Boss · (.+) · défis (\d+)\/(\d+)$/, "Boss · $1 · challenges $2/$3"],
  [/^Un boss vous attend…$/, "A boss awaits you…"],
  [/^Réussis les (\d+) défis en bronze$/, "Get bronze in all $1 challenges"],
  [/^(.+) · repère sur la carte$/, "$1 · marked on the map"],
  [/^(.+) · pour réveiller le boss$/, "$1 · to wake the boss"],
  [/^Nouvelle photo : (.+)$/, "New photo: $1"],
  [/^Animal rare : (.+)$/, "Rare animal: $1"],
  [/^Lieu : (.+)$/, "Place: $1"],
  [/^Animal : (.+)$/, "Animal: $1"],
  [/^Succès : (.+)$/, "Achievement: $1"],
  [/^Boss : défis (\d+)\/(\d+)$/, "Boss: challenges $1/$2"],
  [/^Boss : (.+)$/, "Boss: $1"],
];

/** A notice's French text in English (unchanged when it isn't one of the fixed ones) */
export function noticeEn(text: string): string {
  for (const [pattern, english] of NOTICE_EN) {
    if (pattern.test(text)) {
      return text.replace(pattern, english);
    }
  }
  return text;
}
