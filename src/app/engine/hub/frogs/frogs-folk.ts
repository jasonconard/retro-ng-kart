import type { IslandNpc } from "../island";
import { HOST } from "./frogs-layout";

/** Rosalie Rainette, l'ouvreuse, à l'entrée du concert */
export const USHER = {
  id: "rosalie-grenouilles",
  ...HOST,
  /** Où elle regarde (rad, monde : 0 vers l'est, + vers le nord) */
  turn: 2.3,
  tall: 12,
  name: "Rosalie Rainette, l'ouvreuse",
  nameEn: "Rosalie Treefrog, the usherette",
  lines: [
    "Chut ! Le concert a commencé il y a onze ans. On en est presque au refrain.",
    "Le chef s'appelle Maestro Coassini. Il a avalé sa première baguette. Et la deuxième. Celle-ci, on l'a attachée.",
    "Les cinq tambours autour du chef ? Prenez-les tous d'un coup, sans toucher l'eau : il adore ça, il ne le dira jamais.",
    "Le xylophone vous met pile dans l'axe du premier tambour. Regardez vers le suivant, et laissez-vous porter.",
    "La contrebassiste a perdu ses clés dans son étui. Il faudrait être vraiment tout petit pour aller les chercher.",
    "Le public est très bon, ce soir. Personne n'a mangé personne.",
  ],
  linesEn: [
    "Shh! The concert started eleven years ago. We're nearly at the chorus.",
    "The conductor is Maestro Croakini. He swallowed his first baton. And the second. We tied this one on.",
    "The five drums round the conductor? Take them all in one go without touching the water: he loves it, and will never admit it.",
    "The xylophone lines you up with the first drum. Look towards the next one and let it carry you.",
    "The bass player lost her keys in her case. You'd have to be really tiny to go and fetch them.",
    "Lovely audience tonight. Nobody has eaten anybody.",
  ],
} as const;

/** Avec les autres personnages de l'île */
export function frogsNpcs(): IslandNpc[] {
  const { id, name, nameEn, x, y, tall, lines, linesEn } = USHER;
  return [
    {
      id,
      name,
      nameEn,
      x,
      y,
      head: tall,
      view: [x - 22, y - 20],
      lines: [...lines],
      linesEn: [...linesEn],
    },
  ];
}
