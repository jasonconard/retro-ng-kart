import {
  Group,
  InstancedMesh,
  Matrix4,
  Mesh,
  MeshBasicMaterial,
  PlaneGeometry,
} from "three";
import { Racer } from "../models/racer";
import { LowPolyBuilder } from "../world/lowpoly";
import {
  Point2,
  SPIKES_CLEAR,
  SPIKES_WARN,
  SpikesTrap,
  firingState,
  inRect,
  rayRect,
  turnedInto,
  wayInto,
} from "./trap";
import {
  Eta,
  Runner,
  TrapCrossing,
  TrapFx,
  crossing,
  disposeTree,
  liftOver,
  onRoadway,
} from "./traps";

/** Un pique : son pied, sa hauteur ; d'un pique à l'autre (px) */
const SPIKE = { foot: 3.4, height: 9, every: 10 };
/** Ce qu'on en voit rentré, et prêt à sortir (part de sa hauteur) */
const REST = 0.06;
const PEEK = 0.28;
/** Ils sortent en ce temps, rentrent en celui-ci (ms) */
const OUT = 90;
const IN = 260;
const PLATE = 0x2a_2b_30;
const RED = "#c23a30";

/**
 * Des piques sous une plaque de la route : ils pointent avant de sortir, puis
 * renversent les karts dessus tant qu'ils sont dehors ; un saut passe au-dessus.
 */
export class Spikes implements Runner {
  private readonly root = new Group();
  private readonly spikes: InstancedMesh | null = null;
  private readonly plateLook = new MeshBasicMaterial({ color: PLATE });
  private readonly floor: number;
  private up = false;

  constructor(
    private readonly trap: SpikesTrap,
    private readonly fx: TrapFx
  ) {
    const { x, y, width, depth } = trap;
    this.floor = trap.level ?? fx.host.heightAt(x, y);
    this.root.position.set(x, -y, this.floor);
    this.root.rotation.z = (-(trap.angle ?? 0) * Math.PI) / 180;
    const plate = new Mesh(new PlaneGeometry(width, depth), this.plateLook);
    plate.position.z = 0.4;
    this.root.add(plate);
    const builder = new LowPolyBuilder(() => 0, 31);
    const half = SPIKE.foot / 2;
    const feet: [number, number][] = [
      [-half, -half],
      [half, -half],
      [half, half],
      [-half, half],
    ];
    for (const [k, [fx0, fy0]] of feet.entries()) {
      const [fx1, fy1] = feet[(k + 1) % 4];
      builder.tri([fx0, fy0, 0], [fx1, fy1, 0], [0, 0, SPIKE.height], RED);
    }
    const one = builder.mesh();
    if (one) {
      const across = Math.max(1, Math.floor(width / SPIKE.every));
      const along = Math.max(1, Math.floor(depth / SPIKE.every));
      this.spikes = new InstancedMesh(
        one.geometry,
        one.material,
        across * along
      );
      const place = new Matrix4();
      for (let i = 0; i < across * along; i++) {
        const row = Math.floor(i / across);
        place.setPosition(
          ((i % across) - (across - 1) / 2) * SPIKE.every,
          (row - (along - 1) / 2) * SPIKE.every,
          0
        );
        this.spikes.setMatrixAt(i, place);
      }
      this.spikes.position.z = 0.5;
      this.root.add(this.spikes);
    }
    fx.scene.add(this.root);
  }

  tick(now: number, t: number, racers: Racer[], player: Racer) {
    const { trap, fx } = this;
    const { firing } = this.state(t);
    if (firing && !this.up) {
      fx.soundAt("clank", trap.x, trap.y, player);
    }
    this.up = firing;
    if (!firing) {
      return;
    }
    for (const racer of racers) {
      if (
        onRoadway(trap.level, racer.h) &&
        inRect(turnedInto([racer.x, racer.y], trap), trap, 1) &&
        liftOver(trap.level, racer, fx.host, now) < SPIKES_CLEAR
      ) {
        fx.host.hit(racer, now);
      }
    }
  }

  render(now: number, t: number) {
    if (this.spikes) {
      this.spikes.scale.z = this.heightAt(now, t);
    }
  }

  threat(
    o: Point2,
    d: Point2,
    eta: Eta,
    t: number,
    h?: number
  ): TrapCrossing | null {
    const { trap } = this;
    if (!onRoadway(trap.level, h)) {
      return null;
    }
    const span = rayRect(turnedInto(o, trap), wayInto(d, trap), trap, 4);
    return span
      ? crossing(span[0], span[1], eta, t, (at) => this.state(at).firing)
      : null;
  }

  dispose() {
    disposeTree(this.fx.scene, this.root);
    this.spikes?.dispose();
  }

  private state(t: number) {
    const { period, on, phase } = this.trap;
    return firingState(t, period, on, phase ?? 0, SPIKES_WARN);
  }

  /** Ce qu'ils dépassent (part de leur hauteur) */
  private heightAt(now: number, t: number): number {
    const { firing, warning } = this.state(t);
    if (firing) {
      const since = this.state(t - OUT).firing ? 1 : 0.7;
      return since;
    }
    if (warning > 0) {
      return PEEK * (Math.sin(now / 28) > 0 ? 1 : 0.7);
    }
    return this.state(t - IN).firing ? 0.5 : REST;
  }
}
