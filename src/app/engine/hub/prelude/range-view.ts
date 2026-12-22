import {
  BoxGeometry,
  CircleGeometry,
  CylinderGeometry,
  DataTexture,
  DoubleSide,
  Group,
  Mesh,
  MeshBasicMaterial,
  MeshToonMaterial,
  NearestFilter,
  Scene,
  SphereGeometry,
} from "three";
import {
  BALL_FLIGHT,
  BALL_RADIUS,
  TARGET_HEIGHT,
  TARGET_RADIUS,
  TargetRange,
} from "./target-range";

/**
 * Le stand de tir du prélude dessiné (target-range.ts) : ses cibles (un poteau, un
 * disque rouge et blanc qui bascule quand un missile le touche), son canon au fond
 * (un fût sur un socle, tourné vers le kart), le boulet en l'air et son ombre orange
 * au sol. Le style toon de l'île (deux paliers de lumière), tout fait au début du
 * combat, rien ensuite. Environ 400 triangles, une quinzaine d'appels.
 */

const POST = "#7a5232";
const RED = "#e8402a";
const WHITE = "#f4f1e8";
const IRON = "#3b3f47";
const STONE = "#a8916e";
const SHADOW = "#ff8a3d";
/** Le boulet monte si haut (px) au milieu de son vol */
const ARC = 160;

let RAMP: DataTexture | null = null;

function ramp(): DataTexture {
  if (!RAMP) {
    const levels = [120, 255];
    RAMP = new DataTexture(
      new Uint8Array(levels.flatMap((value) => [value, value, value, 255])),
      levels.length,
      1
    );
    RAMP.minFilter = RAMP.magFilter = NearestFilter;
    RAMP.needsUpdate = true;
  }
  return RAMP;
}

function toon(color: string): MeshToonMaterial {
  return new MeshToonMaterial({ color, gradientMap: ramp() });
}

export class RangeView {
  private readonly root = new Group();
  /** Chaque cible : son disque (il bascule) */
  private readonly faces: Group[] = [];
  private readonly barrel = new Group();
  private readonly ball: Mesh;
  private readonly shadow: Mesh;
  private readonly disposables: { dispose(): void }[] = [];

  constructor(
    scene: Scene,
    private readonly foe: TargetRange,
    private readonly heightAt: (x: number, y: number) => number
  ) {
    const post = this.keep(toon(POST));
    const red = this.keep(toon(RED));
    const white = this.keep(toon(WHITE));
    const iron = this.keep(toon(IRON));
    const stone = this.keep(toon(STONE));
    const pole = this.keep(new CylinderGeometry(1.6, 1.6, 1, 6));
    const disc = this.keep(new CylinderGeometry(1, 1, 2, 16));
    const block = this.keep(new BoxGeometry(1, 1, 1));
    for (const target of foe.targets) {
      const group = new Group();
      group.position.set(
        target.x,
        -target.y,
        this.heightAt(target.x, target.y)
      );
      const stick = new Mesh(pole, post);
      stick.scale.y = TARGET_HEIGHT * 0.6;
      stick.rotation.x = Math.PI / 2;
      stick.position.z = TARGET_HEIGHT * 0.3;
      group.add(stick);
      // (le disque, debout face au départ : il bascule en arrière autour de son pied)
      const face = new Group();
      face.position.z = TARGET_HEIGHT * 0.45;
      for (const [k, material] of [red, white, red].entries()) {
        const ring = new Mesh(disc, material);
        const r = TARGET_RADIUS * (1 - k * 0.3);
        ring.scale.set(r, 1 + k * 0.2, r);
        ring.position.z = TARGET_HEIGHT * 0.35;
        face.add(ring);
      }
      // (tourné vers le milieu de l'arène)
      group.rotation.z = Math.atan2(
        -(foe.arena.x - target.x),
        target.y - foe.arena.y
      );
      group.add(face);
      this.root.add(group);
      this.faces.push(face);
    }
    // Le canon : un socle de pierre, un fût de fer qui tourne vers le kart
    const base = new Mesh(block, stone);
    base.scale.set(26, 26, 10);
    base.position.set(
      foe.cannon.x,
      -foe.cannon.y,
      this.heightAt(foe.cannon.x, foe.cannon.y) + 5
    );
    this.root.add(base);
    this.barrel.position.set(
      foe.cannon.x,
      -foe.cannon.y,
      this.heightAt(foe.cannon.x, foe.cannon.y) + 14
    );
    const tube = new Mesh(
      this.keep(new CylinderGeometry(5, 6.5, 26, 10)),
      iron
    );
    // (le fût vers +y local, levé vers le ciel)
    tube.position.set(0, 6, 6);
    tube.rotation.x = -0.6;
    this.barrel.add(tube);
    this.root.add(this.barrel);
    this.ball = new Mesh(this.keep(new SphereGeometry(6, 10, 8)), iron);
    this.ball.visible = false;
    this.root.add(this.ball);
    this.shadow = new Mesh(
      this.keep(new CircleGeometry(BALL_RADIUS, 20)),
      this.keep(
        new MeshBasicMaterial({
          color: SHADOW,
          transparent: true,
          opacity: 0.5,
          depthWrite: false,
          side: DoubleSide,
        })
      )
    );
    this.shadow.renderOrder = 2;
    this.shadow.visible = false;
    this.root.add(this.shadow);
    scene.add(this.root);
  }

  private keep<T extends { dispose(): void }>(thing: T): T {
    this.disposables.push(thing);
    return thing;
  }

  render(now: number) {
    const foe = this.foe;
    for (const [k, target] of foe.targets.entries()) {
      const down =
        target.downAt < 0 ? 0 : Math.min(1, (now - target.downAt) / 350);
      this.faces[k].rotation.x = (Math.PI / 2) * down;
    }
    this.barrel.rotation.z = foe.aim + Math.PI;
    const ball = foe.balls[0];
    this.ball.visible = this.shadow.visible = !!ball;
    if (ball) {
      const t = Math.min(1, Math.max(0, (now - ball.firedAt) / BALL_FLIGHT));
      const ground = this.heightAt(ball.x, ball.y);
      const x = foe.cannon.x + (ball.x - foe.cannon.x) * t;
      const y = foe.cannon.y + (ball.y - foe.cannon.y) * t;
      this.ball.position.set(x, -y, ground + 20 + ARC * 4 * t * (1 - t));
      this.shadow.position.set(ball.x, -ball.y, ground + 1);
      this.shadow.scale.setScalar(0.35 + 0.65 * t);
    }
  }

  dispose() {
    this.root.removeFromParent();
    for (const thing of this.disposables) {
      thing.dispose();
    }
  }
}
