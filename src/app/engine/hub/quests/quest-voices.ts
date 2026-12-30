import { ANIMAL_CALLS } from "../animal-sounds";
import { GameSoundId, gameSound } from "../sounds/game-sounds";
import { DENTURE_QUEST, SULKER_QUEST, SUITCASE_QUEST } from "./quest-table";
import type { QuestThing } from "./quest-table";

/**
 * Ce qu'on entend des petites quêtes : Gérard qui bêle, le poussin du bonnet, la théière
 * qui siffle… Que des sons déjà dans le jeu (choisis par le joueur), plus aigus ou plus
 * graves. Aucun son ici : le service demande quoi jouer, l'île le joue.
 */
export interface QuestVoice {
  url: string;
  volume: number;
  /** Sa hauteur : entre les deux, au hasard */
  rate: readonly [number, number];
  /** Toutes les tant de secondes, au hasard entre les deux */
  every: readonly [number, number];
}

const of = (
  sound: { url: string; volume: number } | null | undefined,
  volume: number,
  rate: QuestVoice["rate"],
  every: QuestVoice["every"]
): QuestVoice => ({
  url: sound?.url ?? "",
  volume: (sound?.volume ?? 0) * volume,
  rate,
  every,
});
const game = (id: GameSoundId) => gameSound(id);

/** En route, à côté du kart */
export const RIDE_VOICES: Partial<Record<QuestThing, QuestVoice>> = {
  // (gonflé : la voix de quelqu'un qui a avalé de l'hélium)
  sheep: of(ANIMAL_CALLS["mouton"], 0.8, [1.35, 1.6], [6, 13]),
  hat: of(ANIMAL_CALLS["passereau"], 0.8, [1.4, 1.7], [7, 14]),
  pot: of(ANIMAL_CALLS["crabe"], 0.8, [1, 1.2], [8, 15]),
  teapot: of(game("lieu-vapeur"), 1, [1.5, 1.8], [9, 16]),
};

/** Au sol, quand le joueur le cherche de près : il boude */
export const SULKS: Partial<Record<QuestThing, QuestVoice>> = {
  sheep: of(ANIMAL_CALLS["mouton"], 0.7, [0.82, 0.92], [5, 9]),
};

/** D'un coup : retrouvé, sauvé, rendu */
const once = (id: GameSoundId, rate = 1) =>
  of(game(id), 1, [rate, rate], [0, 0]);
export const FLEES_OFF = once("kart-saut", 1.35);
/** Le dîner de Barnabé : attrapé en l'air ; rendu, il repart avec lui */
export const CAUGHT = once("cratere-diner");
export const SOUP_OFF = once("cratere-soupe");
/** Une bête à attraper se laisse toucher : ce qu'elle fait entendre ; la dernière fois */
export const TOUCHED: Partial<Record<string, QuestVoice>> = {
  [SUITCASE_QUEST]: FLEES_OFF,
  [DENTURE_QUEST]: once("bayou-croc"),
};
export const TAKEN: Partial<Record<string, QuestVoice>> = {
  [SUITCASE_QUEST]: once("air-attrape"),
};
/** Rendue : Boudu se regonfle d'un coup ; le dentier rentre dans la bouche */
export const RETURNED: Partial<Record<string, QuestVoice>> = {
  [SULKER_QUEST]: once("ballon-bruleur", 1.1),
  [DENTURE_QUEST]: once("bayou-croc", 0.9),
};
/** Boudu se dégonfle : la quête prise, puis de temps en temps à côté de lui */
export const SIGHS = of(game("ballon-boude"), 1, [0.94, 1.06], [12, 20]);
/** Le dentier claque tant qu'il court */
export const CLACKS = of(game("bayou-dentier"), 1, [0.94, 1.08], [2, 3]);

export const FOUND: Partial<Record<QuestThing, QuestVoice>> = {
  sheep: once("kart-bouee-gonfle"),
};
export const GIVEN: Partial<Record<QuestThing, QuestVoice>> = {
  sheep: once("kart-bouee-degonfle", 0.9),
  anvil: once("lieu-forge", 0.6),
};

/** Une voix de temps en temps : l'heure de la prochaine */
export class QuestCries {
  private voice: QuestVoice | null = null;
  private due = 0;

  constructor(private readonly random: () => number = Math.random) {}

  /** À chaque image, `now` en s : ce qu'il faut jouer maintenant, ou rien */
  update(
    now: number,
    voice: QuestVoice | null
  ): { url: string; volume: number; rate: number } | null {
    if (voice !== this.voice) {
      this.voice = voice;
      // (la première vite : on sait tout de suite à qui on a affaire)
      this.due = now + 1.2 + this.random();
      return null;
    }
    if (!voice || now < this.due) {
      return null;
    }
    this.due = now + this.between(voice.every);
    return this.say(voice);
  }

  say({ url, volume, rate }: QuestVoice) {
    return { url, volume, rate: this.between(rate) };
  }

  private between([a, b]: readonly [number, number]) {
    return a + (b - a) * this.random();
  }
}
