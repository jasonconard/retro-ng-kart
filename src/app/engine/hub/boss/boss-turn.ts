import {
  AnimationAction,
  AnimationClip,
  AnimationMixer,
  LoopOnce,
  Object3D,
  Quaternion,
  Vector3,
} from "three";

/**
 * UN BOSS QUI SE TOURNE À PETITS PAS (Wukong dans son arène, 2026-12-29) : sa tête suit le
 * kart, puis ses pieds, quand il est trop de côté. Son geste « tourne_… »
 * (design/boss/blender/wukong_moves.py) fait reculer chaque pied posé d'autant que le corps
 * tourne ici : il reste à sa place au sol. À GARDER ÉGAL à TURN_ANGLE, TURN_TIME, TURN_SPAN.
 */
export const TURN_ANGLE = Math.PI / 3;
const TURN_SPAN = [0.04, 0.96] as const;
/** Il bouge les pieds au-delà de cet écart (rad) */
export const TURN_FROM = 0.4;
/** Pressé (le kart passe derrière), il va jusqu'à (fois) plus vite */
const HURRY = 2.2;
/** Le début et la fin fondus dans l'attente (part du geste) */
const BLEND = 0.12;
/** Sa tête : son angle au plus (rad), sa vivacité (1/s) */
const HEAD_MAX = 0.85;
const HEAD_QUICK = 6;

const near = (angle: number) => Math.atan2(Math.sin(angle), Math.cos(angle));

/** Ce que le corps a tourné (0..1), à cette part du geste */
export function turned(t: number): number {
  const [from, to] = TURN_SPAN;
  const k = Math.max(0, Math.min(1, (t - from) / (to - from)));
  return k * k * (3 - 2 * k);
}

const UP = new Vector3(0, 1, 0);
const axis = new Vector3();
const parentTurn = new Quaternion();
const rootTurn = new Quaternion();
const headTurn = new Quaternion();

export class StepTurner {
  /** Le demi-tour en cours : son cap de départ, son angle (rad), où il en est (0..1) */
  private from = 0;
  private angle = 0;
  private t = 1;
  private action: AnimationAction | null = null;
  private look = 0;

  constructor(
    private readonly model: Object3D,
    private readonly mixer: AnimationMixer,
    private readonly idle: AnimationAction,
    private readonly left: AnimationAction,
    private readonly right: AnimationAction,
    private readonly head: Object3D | null
  ) {
    for (const action of [left, right]) {
      action.setLoop(LoopOnce, 1);
      action.clampWhenFinished = true;
      // (son temps est donné ici, au même rythme que le corps)
      action.timeScale = 0;
      action.play();
      action.setEffectiveWeight(0);
    }
  }

  /** null : ce modèle n'a pas ces gestes */
  static of(
    model: Object3D,
    mixer: AnimationMixer,
    clips: readonly AnimationClip[],
    idle: AnimationClip
  ): StepTurner | null {
    const left = clips.find(({ name }) => name === "tourne_gauche");
    const right = clips.find(({ name }) => name === "tourne_droite");
    return left && right
      ? new StepTurner(
          model,
          mixer,
          mixer.clipAction(idle),
          mixer.clipAction(left),
          mixer.clipAction(right),
          model.getObjectByName("head") ?? null
        )
      : null;
  }

  get stepping(): boolean {
    return this.action !== null;
  }

  /** Une image : son cap (rad), de `yaw` vers `want` */
  step(dt: number, yaw: number, want: number): number {
    const gap = near(want - yaw);
    if (!this.action && Math.abs(gap) > TURN_FROM) {
      this.from = yaw;
      this.angle = Math.sign(gap) * Math.min(TURN_ANGLE, Math.abs(gap));
      this.t = 0;
      this.action = gap > 0 ? this.left : this.right;
    }
    let next = yaw;
    const { action } = this;
    if (action) {
      const { duration } = action.getClip();
      const speed = Math.max(1, Math.min(HURRY, Math.abs(gap) / 0.8));
      this.t = Math.min(1, this.t + (dt * speed) / duration);
      next = this.from + this.angle * turned(this.t);
      // (un angle plus petit : le geste plus léger, les pas plus courts)
      const edge = Math.min(1, this.t / BLEND, (1 - this.t) / BLEND);
      const weight = (edge * Math.abs(this.angle)) / TURN_ANGLE;
      action.time = this.t * duration;
      action.setEffectiveWeight(weight);
      this.idle.setEffectiveWeight(1 - weight);
      if (this.t >= 1) {
        action.setEffectiveWeight(0);
        this.idle.setEffectiveWeight(1);
        this.action = null;
      }
    }
    this.mixer.update(dt);
    this.turnHead(near(want - next), dt);
    return next;
  }

  /** Sa tête vers le kart, par-dessus son geste */
  private turnHead(gap: number, dt: number) {
    const aim = Math.max(-HEAD_MAX, Math.min(HEAD_MAX, gap));
    this.look += (aim - this.look) * Math.min(1, dt * HEAD_QUICK);
    const { head, model } = this;
    if (!head?.parent) {
      return;
    }
    // (la verticale du modèle, vue du cou)
    head.parent.getWorldQuaternion(parentTurn).invert();
    axis.copy(UP).applyQuaternion(model.getWorldQuaternion(rootTurn));
    axis.applyQuaternion(parentTurn);
    head.quaternion.premultiply(headTurn.setFromAxisAngle(axis, this.look));
  }
}
