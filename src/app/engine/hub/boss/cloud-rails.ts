/**
 * Le kart sur les RAILS DE NUAGES du Dragon azur (azure-dragon.ts) : trois rails côte à
 * côte, il avance tout seul ; gauche et droite changent de rail, le saut passe les trous
 * et les coups bas. Une chute le pose, après un instant, sur un rail sûr. Pur : ni touches
 * lues ici, ni dessin.
 *
 * Temps en ms ; un rail : 0 (à gauche), 1, 2.
 */
export const RAILS = 3;
/** Changer de rail ; à mi-chemin il est déjà sur l'autre */
export const SWITCH_TIME = 200;
/** La touche gardée : au rail d'après au bout de ce temps */
const REPEAT = 340;
/** Un saut, sa part vraiment en l'air (de… à…), sa hauteur (px) */
export const HOP_TIME = 640;
export const HOP_CLEAR = [0.08, 0.92] as const;
export const HOP_HIGH = 7;
/** Un appui un peu trop tôt compte encore */
const BUFFER = 170;
/** Tombé : le temps de la chute, puis celui où rien ne le touche */
export const FALL_TIME = 1000;
export const SAFE_TIME = 1700;

export interface RideInput {
  left: boolean;
  right: boolean;
  jump: boolean;
  fire: boolean;
}

export class CloudRider {
  /** Le rail où il va (où il est, une fois arrivé) */
  rail = 1;
  /** Rien ne le touche avant */
  safeUntil = -Infinity;
  /** Quand il est tombé (-Infinity : sur ses roues) */
  fellAt = -Infinity;
  private from = 1;
  private movedAt = -Infinity;
  private hopAt = -Infinity;
  private pressedAt = 0;
  private wasLeft = false;
  private wasRight = false;
  private wasJump = false;
  private wish = 0;
  private wishUntil = -Infinity;
  private jumpUntil = -Infinity;

  /** Un tick : ses touches ; ce qu'il vient de faire (pour les sons) */
  tick(now: number, input: RideInput): { switched: boolean; hopped: boolean } {
    const way = (input.right ? 1 : 0) - (input.left ? 1 : 0);
    const fresh =
      (input.left && !this.wasLeft) || (input.right && !this.wasRight);
    if (way !== 0 && (fresh || now - this.pressedAt > REPEAT)) {
      this.wish = way;
      this.wishUntil = now + BUFFER;
      this.pressedAt = now;
    }
    if (input.jump && !this.wasJump) {
      this.jumpUntil = now + BUFFER;
    }
    this.wasLeft = input.left;
    this.wasRight = input.right;
    this.wasJump = input.jump;
    const done = { switched: false, hopped: false };
    if (this.falling(now)) {
      this.wish = 0;
      return done;
    }
    if (
      this.wish !== 0 &&
      now <= this.wishUntil &&
      now - this.movedAt >= SWITCH_TIME
    ) {
      const to = Math.max(0, Math.min(RAILS - 1, this.rail + this.wish));
      this.wish = 0;
      if (to !== this.rail) {
        this.from = this.rail;
        this.rail = to;
        this.movedAt = now;
        done.switched = true;
      }
    }
    if (now <= this.jumpUntil && now - this.hopAt >= HOP_TIME) {
      this.jumpUntil = -Infinity;
      this.hopAt = now;
      done.hopped = true;
    }
    return done;
  }

  /** Où il est entre les rails (0..2, adouci), pour le dessin */
  lane(now: number): number {
    const t = Math.min(1, Math.max(0, (now - this.movedAt) / SWITCH_TIME));
    const ease = t * t * (3 - 2 * t);
    return this.from + (this.rail - this.from) * ease;
  }

  /** Le rail sous ses roues : celui d'où il vient jusqu'à mi-chemin */
  over(now: number): number {
    return now - this.movedAt < SWITCH_TIME / 2 ? this.from : this.rail;
  }

  /** Il change de rail : -1 vers la gauche, 1 vers la droite, 0 non */
  leaning(now: number): number {
    return now - this.movedAt < SWITCH_TIME
      ? Math.sign(this.rail - this.from)
      : 0;
  }

  /** Sa hauteur au-dessus du rail (px) */
  lift(now: number): number {
    const t = (now - this.hopAt) / HOP_TIME;
    return t > 0 && t < 1 ? 4 * t * (1 - t) * HOP_HIGH : 0;
  }

  /** Assez haut pour qu'un trou ou un coup bas passe dessous */
  high(now: number): boolean {
    const t = (now - this.hopAt) / HOP_TIME;
    return t >= HOP_CLEAR[0] && t <= HOP_CLEAR[1];
  }

  falling(now: number): boolean {
    return now - this.fellAt < FALL_TIME;
  }

  safe(now: number): boolean {
    return now < this.safeUntil;
  }

  /** Touché : rien ne le retouche un moment */
  hit(now: number) {
    this.safeUntil = now + SAFE_TIME;
  }

  /** Tombé dans un trou : il réapparaît sur `rail` */
  fall(now: number, rail: number) {
    this.fellAt = now;
    this.safeUntil = now + FALL_TIME + SAFE_TIME;
    this.rail = this.from = rail;
    this.movedAt = this.hopAt = -Infinity;
    this.wish = 0;
  }
}
