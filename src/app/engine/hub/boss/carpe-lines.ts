/** Les bulles d'aide de la Carpe céleste, une fois chacune (hud.boss.carpe.<id>) */
export const CARPE_BUBBLES = {
  shadow: "Son ombre te suit : quand elle se fige, file !",
  drink: "Elle a soif ! Longe-la et arrache ses écailles d'or !",
  late: "Elle a fini de boire : tiens bon jusqu'à la prochaine fois",
  bubble: "Des bulles prison : ne les touche pas !",
  trapped: "Prisonnier ! Appuie vite sur saut pour crever la bulle !",
  leap: "Elle ressort plus loin : quitte aussi le cercle d'écume !",
  slap: "Sa queue va frapper : prends ses écailles par la tête !",
  rise: "Elle appelle la cascade du ciel : recule !",
  climb: "Tes griffes tiennent l'eau : remonte la cascade !",
  gap: "Une vague descend : passe par le trou !",
  lane: "Elle va dévaler la cascade : quitte la bande sombre !",
  station: "Elle s'arrête pour boire : touche son écaille d'or !",
  summit: "La Source ! Sa dernière écaille d'or : fonce !",
} as const;

export type CarpeLine = keyof typeof CARPE_BUBBLES;
