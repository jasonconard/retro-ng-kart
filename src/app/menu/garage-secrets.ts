/**
 * Les SURPRISES du garage : ce que donnent les boss, le traîneau et la fusée. Ni leur nom ni leur
 * allure avant de les avoir, un simple indice qui ne dit pas qui il faut battre.
 */
export const GARAGE_SECRETS: Readonly<
  Record<string, { fr: string; en: string }>
> = {
  "moto-neon": {
    fr: "Elle ne sort que la nuit, là où la musique ne s'arrête jamais…",
    en: "It only comes out at night, where the music never stops…",
  },
  tracteur: {
    fr: "Quelque chose gronde derrière les champs, et ce n'est pas l'orage…",
    en: "Something rumbles behind the fields, and it isn't thunder…",
  },
  carpe: {
    fr: "Elle nage très bien. L'eau, elle s'en passe…",
    en: "It swims beautifully. Water is optional…",
  },
  nuage: {
    fr: "Son maître ne le prête qu'à plus malin que lui, quelque part entre les bambous…",
    en: "Its master only lends it to someone craftier than he is, somewhere among the bamboo…",
  },
  traineau: {
    fr: "Il dévale la neige, tout au nord, et il vaut mieux avoir de l'avance…",
    en: "It hurtles down the snow, far up north. A head start helps…",
  },
  fusee: {
    fr: "Au musée, une place d'honneur attend toujours. Il y a cinq lampes autour…",
    en: "In the museum, a place of honour is still waiting. There are five lamps around it…",
  },
  "dune-crest": {
    fr: "Le sable du grand désert bouge tout seul, par endroits…",
    en: "In places, the great desert's sand moves on its own…",
  },
  "capitaine-fantome": {
    fr: "Une grève où plus aucun bateau n'accoste. Enfin, presque aucun…",
    en: "A shore where no ship lands any more. Well, hardly any…",
  },
  "dj-neon": {
    fr: "Quelqu'un mixe pour toute la ville, et la ville lève la tête…",
    en: "Someone is mixing for the whole city, and the city looks up…",
  },
};
