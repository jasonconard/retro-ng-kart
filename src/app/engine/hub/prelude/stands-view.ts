import {
  BoxGeometry,
  CircleGeometry,
  Color,
  CylinderGeometry,
  DataTexture,
  DoubleSide,
  Group,
  InstancedMesh,
  Matrix4,
  Mesh,
  MeshBasicMaterial,
  MeshToonMaterial,
  NearestFilter,
  Quaternion,
  Scene,
  SphereGeometry,
  TorusGeometry,
  Vector3,
} from "three";
import {
  CanAlley,
  type FairStand,
  TOMATO_CHASE,
  TOMATO_FLIGHT,
  TOMATO_RADIUS,
  TomatoCannon,
} from "./fair-stands";

/**
 * Les stands d'objets de la kermesse dessinés (fair-stands.ts) : les piles de conserves
 * (un seul appel pour toutes), qui s'éparpillent quand on les touche ; le canon à
 * tomates, sa tomate et l'ombre où elle tombe. Le style toon de l'île (deux paliers de
 * lumière). Tout est fait au début de la partie, rien ensuite ; la Loterie n'a rien à
 * elle. À l'échelle des habitants : une boîte leur arrive à la taille.
 */

const CAN_R = 2.6;
const CAN_H = 5;
/** Une pile : trois boîtes, deux, une (de côté, étage) */
const PILE: readonly (readonly [number, number])[] = [
  [-1, 0],
  [0, 0],
  [1, 0],
  [-0.5, 1],
  [0.5, 1],
  [0, 2],
];
const LABELS = ["#e8402a", "#f4c63a", "#3a9bd6", "#5cb85c", "#f4f1e8"];
const WOOD = "#8a5f38";
const IRON = "#3b3f47";
const BRASS = "#d9a441";
const TOMATO = "#e23b26";
const LEAF = "#3f8f3a";
const SHADOW = "#ff8a3d";
/** Les boîtes volent (ms), puis restent par terre */
const TUMBLE = 700;
/** La tomate monte si haut (px) ; elle éclate (ms) */
const ARC = 120;
const SPLAT = 900;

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
const toon = (color: string) =>
  new MeshToonMaterial({ color, gradientMap: ramp() });

const SPIN_AXIS = new Vector3();
const UPRIGHT = new Quaternion().setFromAxisAngle(
  new Vector3(1, 0, 0),
  Math.PI / 2
);
const ONE = new Vector3(1, 1, 1);

export class StandsView {
  private readonly root = new Group();
  private readonly disposables: { dispose(): void }[] = [];
  private cans: InstancedMesh | null = null;
  /** Les piles tombées, posées pour de bon (plus rien à y bouger) */
  private readonly settled = new Set<number>();
  private readonly matrix = new Matrix4();
  private readonly at = new Vector3();
  private readonly turn = new Quaternion();

  private readonly barrel = new Group();
  private tomato: Group | null = null;
  private shadow: Mesh | null = null;
  private splat: Mesh | null = null;

  constructor(
    scene: Scene,
    private readonly foe: FairStand,
    private readonly heightAt: (x: number, y: number) => number
  ) {
    if (foe instanceof CanAlley) {
      this.buildCans(foe);
    } else if (foe instanceof TomatoCannon) {
      this.buildCannon(foe);
    }
    scene.add(this.root);
  }

  private keep<T extends { dispose(): void }>(thing: T): T {
    this.disposables.push(thing);
    return thing;
  }

  private buildCans(foe: CanAlley) {
    const cans = new InstancedMesh(
      this.keep(new CylinderGeometry(CAN_R, CAN_R, CAN_H - 0.3, 10)),
      this.keep(toon("#ffffff")),
      foe.stacks.length * PILE.length
    );
    cans.frustumCulled = false;
    const color = new Color();
    const table = this.keep(new BoxGeometry(20, 8, 1.4));
    const wood = this.keep(toon(WOOD));
    for (const [k, stack] of foe.stacks.entries()) {
      for (let i = 0; i < PILE.length; i++) {
        cans.setColorAt(
          k * PILE.length + i,
          color.set(LABELS[(k + i) % LABELS.length])
        );
      }
      const plank = new Mesh(table, wood);
      plank.position.set(
        stack.x,
        -stack.y,
        this.heightAt(stack.x, stack.y) + 0.7
      );
      plank.rotation.z = -this.facing(foe, k);
      this.root.add(plank);
      this.placePile(foe, cans, k, 0);
    }
    cans.instanceMatrix.needsUpdate = true;
    this.cans = cans;
    this.root.add(cans);
    this.disposables.push(cans);
  }

  /** L'angle d'une pile, face au milieu de l'arène (rad, sens de la carte) */
  private facing(foe: CanAlley, k: number): number {
    const { x, y } = foe.stacks[k];
    return Math.atan2(foe.arena.y - y, foe.arena.x - x) + Math.PI / 2;
  }

  /** Les boîtes d'une pile, `t` de leur chute (0 : debout, 1 : par terre) */
  private placePile(foe: CanAlley, cans: InstancedMesh, k: number, t: number) {
    const stack = foe.stacks[k];
    const a = this.facing(foe, k);
    const ground = this.heightAt(stack.x, stack.y);
    const [ax, ay] = [Math.cos(a), Math.sin(a)];
    for (const [i, [side, floor]] of PILE.entries()) {
      const across = side * CAN_R * 2.1;
      const stood = 1.4 + CAN_H * (floor + 0.5);
      // (chacune part de son côté, tourne, retombe couchée)
      const away = (i * 2.4 + k) % (Math.PI * 2);
      const far = (9 + ((i * 7) % 5) * 3) * t;
      const h = stood * (1 - t) + CAN_R * t + 26 * t * (1 - t) * (1 + floor);
      this.at.set(
        stack.x + ax * across + Math.cos(away) * far,
        -(stack.y + ay * across + Math.sin(away) * far),
        ground + h
      );
      SPIN_AXIS.set(-Math.sin(away), Math.cos(away), 0);
      this.turn.setFromAxisAngle(SPIN_AXIS, t * Math.PI * (i % 2 ? 2.5 : 1.5));
      this.turn.multiply(UPRIGHT);
      this.matrix.compose(this.at, this.turn, ONE);
      cans.setMatrixAt(k * PILE.length + i, this.matrix);
    }
  }

  private buildCannon(foe: TomatoCannon) {
    const wood = this.keep(toon(WOOD));
    const iron = this.keep(toon(IRON));
    const brass = this.keep(toon(BRASS));
    const red = this.keep(toon(TOMATO));
    const { x, y } = foe.cannon;
    this.barrel.position.set(x, -y, this.heightAt(x, y));
    // (un fût de fer cerclé de laiton, sur deux roues de charrette)
    const tube = new Mesh(
      this.keep(new CylinderGeometry(3.4, 4.4, 17, 12)),
      iron
    );
    tube.position.set(0, 4, 8);
    tube.rotation.x = 0.5;
    const ring = new Mesh(this.keep(new TorusGeometry(3.6, 0.8, 6, 14)), brass);
    ring.position.set(0, 11.2, 11.9);
    ring.rotation.x = 0.5 + Math.PI / 2;
    const wheel = this.keep(new CylinderGeometry(4.6, 4.6, 1.4, 14));
    for (const side of [-1, 1]) {
      const one = new Mesh(wheel, wood);
      one.position.set(side * 5.4, 0, 4.6);
      one.rotation.z = Math.PI / 2;
      this.barrel.add(one);
    }
    this.barrel.add(tube, ring);
    this.root.add(this.barrel);

    const tomato = new Group();
    const body = new Mesh(this.keep(new SphereGeometry(5, 12, 9)), red);
    body.scale.z = 0.86;
    const leaf = new Mesh(
      this.keep(new CylinderGeometry(0.4, 2.6, 1.6, 5)),
      this.keep(toon(LEAF))
    );
    leaf.position.z = 4.4;
    leaf.rotation.x = Math.PI / 2;
    tomato.add(body, leaf);
    tomato.visible = false;
    this.tomato = tomato;
    const disc = this.keep(new CircleGeometry(1, 22));
    const flat = (color: string, opacity: number) => {
      const mesh = new Mesh(
        disc,
        this.keep(
          new MeshBasicMaterial({
            color,
            transparent: true,
            opacity,
            depthWrite: false,
            side: DoubleSide,
          })
        )
      );
      mesh.renderOrder = 2;
      mesh.visible = false;
      this.root.add(mesh);
      return mesh;
    };
    this.shadow = flat(SHADOW, 0.5);
    this.splat = flat(TOMATO, 0.8);
    this.root.add(tomato);
  }

  render(now: number) {
    const { foe } = this;
    if (foe instanceof CanAlley) {
      this.renderCans(foe, now);
    } else if (foe instanceof TomatoCannon) {
      this.renderCannon(foe, now);
    }
  }

  private renderCans(foe: CanAlley, now: number) {
    const { cans } = this;
    if (!cans) {
      return;
    }
    for (let k = 0; k < foe.stacks.length; k++) {
      const { downAt } = foe.stacks[k];
      if (downAt < 0 || this.settled.has(k)) {
        continue;
      }
      const t = Math.min(1, Math.max(0, (now - downAt) / TUMBLE));
      this.placePile(foe, cans, k, t);
      cans.instanceMatrix.needsUpdate = true;
      if (t === 1) {
        this.settled.add(k);
      }
    }
  }

  private renderCannon(foe: TomatoCannon, now: number) {
    const { tomato, shadow, splat } = this;
    if (!tomato || !shadow || !splat) {
      return;
    }
    // (le fût est modelé vers +y du monde : le nord de la carte)
    this.barrel.rotation.z = foe.aim + Math.PI;
    const one = foe.tomato;
    tomato.visible = !!one;
    shadow.visible = !!one && !one.chasing;
    if (one) {
      const flight = one.chasing ? TOMATO_CHASE : TOMATO_FLIGHT;
      const t = Math.min(1, Math.max(0, (now - one.firedAt) / flight));
      const ground = this.heightAt(one.x, one.y);
      if (one.chasing) {
        // (elle roule en rebondissant)
        const hop = Math.abs(Math.sin(now / 110)) * 3;
        tomato.position.set(one.x, -one.y, ground + 4.5 + hop);
        tomato.rotation.set(now / 90, 0, 0);
      } else {
        const { x, y } = foe.cannon;
        tomato.position.set(
          x + (one.x - x) * t,
          -(y + (one.y - y) * t),
          ground + 12 * (1 - t) + 4 + ARC * 4 * t * (1 - t)
        );
        tomato.rotation.set(now / 260, now / 340, 0);
        shadow.position.set(one.x, -one.y, ground + 1);
        shadow.scale.setScalar(TOMATO_RADIUS * (0.35 + 0.65 * t));
      }
    }
    const mark = foe.splat;
    const age = mark ? (now - mark.at) / SPLAT : 1;
    splat.visible = !!mark && age >= 0 && age < 1;
    if (mark && splat.visible) {
      splat.position.set(mark.x, -mark.y, this.heightAt(mark.x, mark.y) + 1.2);
      splat.scale.setScalar(14 * Math.min(1, 0.4 + age * 3));
      (splat.material as MeshBasicMaterial).opacity = 0.8 * (1 - age * age);
    }
  }

  dispose() {
    this.root.removeFromParent();
    for (const thing of this.disposables) {
      thing.dispose();
    }
  }
}
