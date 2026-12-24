import { GameShot, gameSound } from "../sounds/game-sounds";
import { DEEP_GATES } from "./deep-layout";
import type { DeepNews } from "./hub-deep";

/** Ce qu'on entend au grand fond (sounds/game-sounds.ts), discret et étouffé */

/** Une colonne de bulles s'entend jusque-là (px) */
const GATE_HEARD = 190;
/** Le moteur sous l'eau : sa part de volume */
export const DEEP_ENGINE = 0.5;

/** Le bruit d'une nouvelle du fond (null : rien, ou celui de sa carte) */
export function deepNewsSound(news: DeepNews): GameShot | null {
  switch (news.kind) {
    case "enter": {
      return { id: "fond-plonge" };
    }
    case "exit": {
      return { id: "fond-sort" };
    }
    case "chest": {
      return { id: "fond-coffre" };
    }
    case "bump": {
      return { id: "fond-choc" };
    }
    case "floor": {
      return { id: "fond-choc", volume: 0.35, rate: 0.8 };
    }
    case "round": {
      return news.event === "lost"
        ? null
        : { id: "course-porte", rate: news.event === "start" ? 0.9 : 1.05 };
    }
    case "round-end": {
      return { id: news.medal ? "course-victoire" : "course-porte" };
    }
    default: {
      return null;
    }
  }
}

/** Les boucles en (u, v), à la hauteur h : l'eau, la fosse en descendant, les bulles */
export function deepLoops(
  u: number,
  v: number,
  h: number
): Map<string, { url: string; volume: number }> {
  const loops = new Map<string, { url: string; volume: number }>();
  const add = (id: GameShot["id"], share: number) => {
    const sound = gameSound(id);
    if (sound && share > 0.01) {
      loops.set(id, { url: sound.url, volume: sound.volume * share });
    }
  };
  const dark = Math.max(0, Math.min(1, (-h - 260) / 200));
  add("fond-ambiance", 1 - dark * 0.7);
  add("fond-fosse", dark);
  let near = 0;
  for (const gate of DEEP_GATES) {
    const d = Math.hypot(u - gate.u, v - gate.v);
    near = Math.max(near, 1 - d / GATE_HEARD);
  }
  add("fond-bulles", Math.max(0, near) ** 1.5);
  return loops;
}
