/**
 * RAPETISSER (la capacité « rapetisser », abilities.ts) : une touche, et le kart devient
 * minuscule environ 8 s, puis il faut attendre un peu. Pur : ni three.js, ni service,
 * rien d'alloué par pas.
 *
 * UNE SEULE VALEUR fait foi : `scale`, de 1 (sa taille) à SHRINK_SCALE (minuscule). La
 * conduite (`shrunkPace`), le modèle, la caméra, les phares, l'ombre et les autres
 * joueurs la lisent ; `at(alpha)` la donne lissée entre deux pas, pour le dessin.
 *
 * On ne regrandit JAMAIS où il n'y a pas la place (`room` faux) : le temps écoulé, le
 * kart reste petit, sans limite, jusqu'à ce qu'il soit sorti. Et un kart à sa taille
 * posé dans un endroit étroit (une téléportation, un retour de course) y devient petit,
 * capacité ou non : personne n'est jamais coincé.
 *
 * S'en servir (un pas de physique : 1/60 s) :
 *
 *     const shrink = new Shrink();
 *     const event = shrink.tick({ held, may, room, narrow });
 *     racer… * shrunkPace(shrink.scale)
 *
 * UN COMBAT (la phase 4 du Roi champignon) ne passe pas par la touche :
 *
 *     shrink.lend(true, LENT_SCALE);   // les spores : petit tant que ça dure, sans touche ni capacité
 *     shrink.lend(false);  // fini : il regrandit, dès qu'il a la place
 *
 * `player.z` (la hauteur de la caméra de dos, donnée à la création du kart) n'est JAMAIS
 * touché : la caméra lit `player.z * shrink.at(alpha)`.
 */

/** Sa taille, minuscule (part de la sienne) */
export const SHRINK_SCALE = 0.1;
/**
 * Les lieux du petit kart (terriers, Chapeau-Bas, le circuit miniature) sont dessinés et
 * mesurés dans leur repère, puis posés sur l'île à cette échelle : le petit kart y est
 * long de SHRINK_SCALE / TINY_WORLD = 0,4
 */
export const TINY_WORLD = SHRINK_SCALE / 0.4;
/** Prêté par un combat (le Roi champignon, son herbe géante) : moins petit, plus vif */
export const LENT_SCALE = 0.4;
export const LENT_PACE = 0.72;
/** Il reste petit (pas) : 8 s */
export const SHRINK_TIME = 8 * 60;
/** Regrandi, la touche attend (pas) : 4 s */
export const SHRINK_WAIT = 4 * 60;
/** Il rapetisse, il regrandit, en ce temps (pas) */
export const SHRINK_EASE = 18;
/** Sous cette taille, il passe par les ouvertures étroites */
export const SHRINK_FITS = 0.2;
/** Sa vitesse de pointe, minuscule (part de la sienne) : vif pour sa taille */
export const SHRINK_PACE = 0.18;
/** Il reste moins que ça (pas) : son temps va finir, on le lui montre */
export const SHRINK_SOON = 2 * 60;

export interface ShrinkInput {
  /** La touche, gardée ou non (seul l'appui compte) */
  held: boolean;
  /** Il a la capacité, et le droit de s'en servir ici */
  may: boolean;
  /** Un kart à sa taille tient ici, avec de la marge */
  room: boolean;
  /** Il est dans un endroit fait pour un petit kart (là, `room` est faux aussi) */
  narrow: boolean;
}

/**
 * Ce qu'un pas a fait : il rapetisse, il regrandit ; `waits` : son temps est fini mais
 * il n'a pas la place (dit une fois) ; `refused` : la touche, pendant l'attente
 */
export type ShrinkEvent = "shrink" | "grow" | "waits" | "refused" | null;

const smooth = (t: number) => t * t * (3 - 2 * t);

export class Shrink {
  /** 0 : sa taille ; 1 : minuscule ; au pas d'avant */
  private k = 0;
  private before = 0;
  private wanted = false;
  /** Le temps petit qui reste ; l'attente qui reste (pas) */
  private left = 0;
  private wait = 0;
  private held = false;
  private told = false;
  private lent = false;
  /** Sa taille une fois petit : la sienne, ou celle du combat */
  private goal = SHRINK_SCALE;

  /** LA valeur : sa taille à ce pas (1 … SHRINK_SCALE) */
  get scale(): number {
    return this.sized(this.k);
  }

  /** La même entre deux pas (0 : celui d'avant, 1 : celui-ci), pour le dessin */
  at(alpha: number): number {
    return this.sized(this.before + (this.k - this.before) * alpha);
  }

  private sized(k: number): number {
    return 1 - (1 - this.goal) * smooth(k);
  }

  /** Petit, ou en train de changer de taille */
  get active(): boolean {
    return this.wanted || this.k > 0;
  }

  /** Assez petit pour les ouvertures étroites */
  get fits(): boolean {
    return this.scale <= SHRINK_FITS;
  }

  /** Prêté : petit tant que ça dure */
  get isLent(): boolean {
    return this.lent;
  }

  /** Petit, son temps fini : il attend d'avoir la place */
  get waiting(): boolean {
    return this.wanted && !this.lent && this.left <= 0;
  }

  /** Petit pour bientôt plus longtemps (l'interface le montre) */
  get ending(): boolean {
    return this.wanted && !this.lent && this.left <= SHRINK_SOON;
  }

  /**
   * La jauge du bouton (0..1) : petit, le temps qui reste ; à sa taille, l'attente
   * faite (1 : prêt)
   */
  get gauge(): number {
    if (this.lent) {
      return 1;
    }
    return this.wanted
      ? Math.max(0, this.left) / SHRINK_TIME
      : 1 - this.wait / SHRINK_WAIT;
  }

  /** Un combat le rapetisse (vrai), ou le rend (faux) : il regrandit dès qu'il peut */
  lend(on: boolean, goal = SHRINK_SCALE) {
    if (on === this.lent) {
      return;
    }
    this.lent = on;
    this.left = 0;
    if (on) {
      this.goal = goal;
      this.wanted = true;
      this.told = false;
      this.wait = 0;
    }
  }

  /** Fini tout de suite (un vol, une plongée) : il regrandit, dès qu'il a la place */
  release() {
    if (!this.lent) {
      this.left = 0;
    }
  }

  /** Emmené ailleurs (un voyage, une course, une noyade) : à sa taille, sans attendre */
  reset() {
    this.k = this.before = 0;
    this.wanted = this.told = this.lent = false;
    this.left = this.wait = 0;
    this.goal = SHRINK_SCALE;
  }

  tick(input: ShrinkInput): ShrinkEvent {
    const pressed = input.held && !this.held;
    this.held = input.held;
    this.before = this.k;
    const event = this.wanted
      ? this.small(input, pressed)
      : this.big(input, pressed);
    const step = 1 / SHRINK_EASE;
    this.k = this.wanted
      ? Math.min(1, this.k + step)
      : Math.max(0, this.k - step);
    return event;
  }

  private big(input: ShrinkInput, pressed: boolean): ShrinkEvent {
    if (this.wait > 0) {
      this.wait--;
    }
    // (posé là à sa taille, ou rentré pendant qu'il regrandissait)
    if (input.narrow) {
      this.goal = SHRINK_SCALE;
      this.wanted = true;
      this.told = true;
      this.left = 0;
      return "shrink";
    }
    if (!pressed || !input.may) {
      return null;
    }
    if (this.wait > 0) {
      return "refused";
    }
    this.goal = SHRINK_SCALE;
    this.wanted = true;
    this.told = false;
    this.left = SHRINK_TIME;
    return "shrink";
  }

  private small(input: ShrinkInput, pressed: boolean): ShrinkEvent {
    if (this.lent) {
      return null;
    }
    this.left--;
    // (la touche de nouveau : il regrandit quand il veut ; la capacité reprise aussi)
    if (pressed || !input.may) {
      this.left = 0;
    }
    if (this.left > 0) {
      return null;
    }
    this.left = 0;
    if (input.room && !input.narrow) {
      this.wanted = false;
      this.wait = SHRINK_WAIT;
      return "grow";
    }
    if (this.told) {
      return null;
    }
    this.told = true;
    return "waits";
  }
}

/**
 * Ses pédales et ses seuils de vitesse à cette taille (part des siens) : minuscule, tout
 * se passe sur quelques px, comme dans un monde agrandi d'autant
 */
export const shrunkPedals = (scale: number): number =>
  Math.min(1, scale / LENT_SCALE);

/** Sa vitesse de pointe à cette taille (part de la sienne) */
export function shrunkPace(scale: number): number {
  const [from, to, a, b] =
    scale >= LENT_SCALE
      ? [LENT_SCALE, 1, LENT_PACE, 1]
      : [SHRINK_SCALE, LENT_SCALE, SHRINK_PACE, LENT_PACE];
  return a + ((b - a) * (scale - from)) / (to - from);
}
