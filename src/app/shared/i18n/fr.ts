/**
 * The French texts of the Roam Riders interface (the reference: every key is here,
 * en.ts translates them). "Roam Riders" and "Race Your Own Way" stay in English.
 */
export const FR = {
  "game.name": "Roam Riders",
  "game.slogan": "Race Your Own Way",

  "title.pressStart": "Press Start",
  "title.anyKey": "Toutes les touches",
  "title.enter": "Entrée",
  "title.tap": "Toucher l'écran",
  "title.updating": "Mise à jour en cours…",
  "title.updatingSub":
    "Nouvelle version {version} : le jeu se lance dès qu'elle est prête.",
  "title.updatingSubUnknown": "Le jeu se lance dès qu'elle est prête.",
  "title.updateReady": "Nouvelle version prête",
  "title.updateReadySub": "Version {version} téléchargée.",
  "title.updateInstall": "Installer et redémarrer",
  "title.updateFailed": "La mise à jour n'a pas pu être téléchargée.",
  "title.install": "Installer le jeu",
  "title.installTitle": "Installer Roam Riders",
  "title.installStep1": "Touche <b>Partager</b> en bas de Safari",
  "title.installStep2": "Choisis <b>Sur l'écran d'accueil</b>",
  "title.installStep3": "Touche <b>Ajouter</b> : le jeu s'ouvre en plein écran",
  "title.installOk": "Compris",
  "title.credits": "Musique : « Lap of Leisure », générée avec Suno",

  "settings.language": "Langue",
  "settings.languageSub": "Textes et menus du jeu",
} as const;

export type TextKey = keyof typeof FR;
