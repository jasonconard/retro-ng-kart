/** Les bulles d'aide du Capitaine fantôme, une fois chacune (hud.boss.capitaine.<id>) */
export const CAPITAINE_BUBBLES = {
  volley: "Une bordée ! Passe entre les cercles",
  barrels: "Un baril ! Fonce dedans en regardant le navire",
  missed: "Raté ! Vise les canons quand tu pousses un baril",
  crew: "L'équipage sort du sable : fonce dans le tas",
  bearer: "Un boutefeu ! Percute-le face au navire",
  board: "Il est tombé ! À l'abordage, par la rampe !",
  gust: "Il souffle : tiens-toi, tu redescends",
  anchor: "Il débarque ! Écarte-toi de son cercle",
  whirl: "Son ancre tourne : saute la chaîne !",
  fling: "Il va lancer l'ancre : quitte le couloir !",
  planted: "L'ancre est plantée : fonce sur lui !",
  chain: "Encore des marins : gare aux sabres",
  duel: "Il t'attend là-haut : monte sur le pont !",
  sabre: "Son sabre balaie le pont : va dans le couloir libre !",
  dash: "Il va charger : écarte-toi !",
  lodged: "Il est sans défense : fonce sur lui !",
  roll: "Un baril roule vers toi : renvoie-le, bien en face !",
  rally: "Il le renvoie ! Encore une fois !",
} as const;

export type CapitaineLine = keyof typeof CAPITAINE_BUBBLES;
