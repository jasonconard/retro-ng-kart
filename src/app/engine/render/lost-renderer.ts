/*
 * La carte graphique reprise par le navigateur : ce qui passe d'une page à la suivante.
 * Safari ne la redonne pas toujours à la même page (iPad, 2026-12-30 : refusée 8 s de
 * suite, puis donnée à la page rouverte) : la page se recharge alors toute seule.
 */

const LOST_KEY = "retro-ng-kart.lost-renderer";
/** Une nouvelle perte avant (ms) : comptée avec la précédente */
export const LOST_AGAIN = 180_000;
/**
 * Pertes de suite avant WebGL 2. Pas dès la deuxième : au premier chargement d'un iPad,
 * chaque essai garde ses matériaux déjà prêts, et le suivant passe
 */
const LOST_MOST = 3;

interface Lost<T> {
  /** L'heure de la perte (Date.now) */
  when: number;
  /** Pertes rapprochées */
  times: number;
  /** Où reprendre, une page rechargée pour ça ; repris une seule fois */
  back?: { at: T | null };
}

function read<T>(): Lost<T> | null {
  try {
    const raw = globalThis.sessionStorage?.getItem(LOST_KEY);
    return raw ? (JSON.parse(raw) as Lost<T>) : null;
  } catch {
    return null;
  }
}

function write<T>(lost: Lost<T>): boolean {
  try {
    globalThis.sessionStorage.setItem(LOST_KEY, JSON.stringify(lost));
    return true;
  } catch {
    return false;
  }
}

/** Une perte notée ; vrai si c'en est trop (de cette page ou d'avant) : WebGL 2 */
export function noteLost(now = Date.now()): boolean {
  const before = read();
  const times = before && now - before.when < LOST_AGAIN ? before.times + 1 : 1;
  write({ when: now, times });
  return times >= LOST_MOST;
}

/**
 * Où reprendre, laissé à la page rechargée. Faux sans stockage : ne pas recharger (elle
 * ne saurait ni où reprendre, ni qu'elle vient de le faire)
 */
export function leaveReturn<T>(at: T | null): boolean {
  return write({ when: Date.now(), times: 1, ...read(), back: { at } });
}

/** La page vient d'être rechargée pour ça : où reprendre (une seule fois), sinon null */
export function takeLostReturn<T>(): { at: T | null } | null {
  const lost = read<T>();
  if (!lost?.back) {
    return null;
  }
  write({ when: lost.when, times: lost.times });
  return lost.back;
}
