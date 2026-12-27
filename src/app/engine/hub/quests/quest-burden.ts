import { Matrix4, type Mesh, Vector3 } from "three";

/**
 * L'enclume trop lourde, posée à l'arrière du kart : il se cabre dessous, et à chaque bosse
 * elle décolle, retombe (« ding ») et lui relève le nez. Elle a sa propre chute : ce n'est
 * pas une animation, un vrai saut l'envoie plus haut qu'un caniveau. Rien d'alloué par image.
 *
 * Le repère du kart (HubKart3d.frame) : sa gauche en x, le haut en y, son avant en z.
 */

/** Où elle est posée (px) : derrière le milieu du kart, au-dessus de la route */
const BACK = 1.7;
const HIGH = 2.35;
export const BURDEN_SIZE = 0.27;
/** Sa chute (px/s²) : plus molle que celle du kart, elle a le temps de se voir */
const FALL = 62;
/** Ce qu'elle garde de sa vitesse en rebondissant ; en deçà (px/s), elle reste posée */
const BOUNCE = 0.42;
const SOFT = 5;
/** Jamais plus haut (px) ni plus vite (px/s) : les sangles */
const STRAPS = 6;
const TOSS = 26;
/** Lancé, la route seule la fait sauter tous les tant de px parcourus */
const RUTS = 130;
const RUT_PACE = 60;
/** Le nez du kart (rad) : sous son poids ; ce qu'un choc y ajoute au plus */
export const REAR = 0.27;
const KICK = 0.3;
const SETTLE = 5;

export class Burden {
  /** Au-dessus de sa place (px), et sa vitesse dans le monde (px/s) */
  private lift = 0;
  private speed = 0;
  private deck = Number.NaN;
  private deckSpeed = 0;
  private shock = 0;
  private spin = 0;
  private run = 0;
  /** Le nez levé du kart (rad) : à ajouter à sa pente ; 0 : rien à bord */
  rear = 0;
  /** Elle retombe : sa force (0 … 1) */
  onHit: ((force: number) => void) | null = null;
  private readonly local = new Matrix4();
  private readonly part = new Matrix4();
  private readonly spot = new Vector3();
  /** Le modèle (sa longueur en +x, le haut en +z) en travers du kart */
  private readonly stand = new Matrix4().makeBasis(
    new Vector3(-1, 0, 0),
    new Vector3(0, 0, 1),
    new Vector3(0, 1, 0)
  );

  drop() {
    this.rear = this.lift = this.speed = this.shock = this.deckSpeed = 0;
    this.deck = Number.NaN;
    this.run = 0;
  }

  /** Une image ; `pace` : la vitesse du kart (px/s) */
  place(mesh: Mesh, frame: Matrix4, dt: number, pace: number) {
    const { spot, local, part } = this;
    const size = frame.getMaxScaleOnAxis();
    // (la route sous elle, sans le nez levé : le kart ne la lance pas en se cabrant)
    const deck = frame.elements[14] / size;
    this.fall(deck, dt, pace);
    spot.set(0, HIGH + this.lift, -BACK);
    const tip = Math.sin(this.spin) * Math.min(0.35, this.lift * 0.09);
    local
      .makeTranslation(spot.x, spot.y, spot.z)
      .multiply(part.makeRotationZ(tip))
      .multiply(this.stand)
      .multiply(part.makeScale(BURDEN_SIZE, BURDEN_SIZE, BURDEN_SIZE))
      .premultiply(frame)
      .decompose(mesh.position, mesh.quaternion, mesh.scale);
  }

  private fall(deck: number, dt: number, pace: number) {
    if (dt <= 0) {
      return;
    }
    const jump = Math.abs(deck - this.deck);
    if (Number.isNaN(this.deck) || jump > 30) {
      // (posée, ou le kart emmené ailleurs)
      this.deck = deck;
      this.deckSpeed = this.speed = this.lift = 0;
    }
    const moved = (deck - this.deck) / dt;
    this.deckSpeed += (moved - this.deckSpeed) * Math.min(1, dt * 24);
    this.deck = deck;
    this.speed -= FALL * dt;
    this.lift += (this.speed - this.deckSpeed) * dt;
    if (this.lift <= 0) {
      const hit = this.deckSpeed - this.speed;
      this.lift = 0;
      this.speed = this.deckSpeed;
      if (hit > SOFT) {
        this.speed += hit * BOUNCE;
        this.land(Math.min(1, hit / TOSS));
      } else {
        this.rut(pace, dt);
      }
    }
    this.speed = Math.min(this.speed, this.deckSpeed + TOSS);
    if (this.lift > STRAPS) {
      this.lift = STRAPS;
      this.speed = Math.min(this.speed, this.deckSpeed);
    }
    this.shock *= Math.exp(-dt * SETTLE);
    // (l'enclume en l'air, le nez retombe un peu)
    const weight = Math.max(0.35, 1 - this.lift * 0.3);
    const goal = REAR * weight + KICK * this.shock;
    this.rear += (goal - this.rear) * Math.min(1, dt * 10);
  }

  /** Posée et lancée : une ornière de temps en temps */
  private rut(pace: number, dt: number) {
    if (Math.abs(pace) < RUT_PACE) {
      return;
    }
    this.run += Math.abs(pace) * dt;
    if (this.run > RUTS) {
      this.run = 0;
      this.speed = this.deckSpeed + 11 + 5 * Math.sin(this.spin * 3);
    }
  }

  private land(force: number) {
    this.shock = Math.max(this.shock, force);
    this.spin += 2.1;
    this.onHit?.(force);
  }
}
