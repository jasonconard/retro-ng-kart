import { type Mesh, Scene } from "three";
import { folkModel } from "../airport/airport-models";
import { type Glow, type Plume, ShoreView } from "../eastcoast/shore-view";
import { type LoopRide, loopPose } from "../rides/loop-ride";
import type { BalloonPlay } from "./balloon-rules";
import { RELEASE } from "./balloon-rules";
import { CAMP_FOLK, MAYOR, MAYOR_ID } from "./balloon-folk";
import {
  CHILI,
  CROWN,
  EDGE,
  FLOATING,
  GIANT,
  HOPS,
  LEVEL,
  MID,
  PADS,
  RAMP,
  RAMPS,
  TEAPOT,
  TENTS,
} from "./balloons-layout";
import {
  ROBES,
  campModel,
  chiliModel,
  farFloating,
  flameModel,
  floatingModel,
  giantModel,
  haloModel,
  hopModel,
  lanternModel,
  rideModel,
  ropeModel,
  sulkerModel,
  teapotModel,
} from "./balloons-models";
import type { HotAir } from "./hot-air";
import type { Sulker } from "./sulker";

const TAU = Math.PI * 2;
/** Un brûleur souffle (s) ; un ballon s'écrase sous le kart, puis tremble (s) */
const BLOW = 0.55;
const SQUASH = 0.9;

function glows(): Glow[] {
  const out: Glow[] = FLOATING.map(({ x, y, z, size }, k) => ({
    x,
    y,
    z: z + 26 * size,
    size: 62 * size,
    color: k % 2 ? "#ffb25a" : "#ff9a6a",
    beat: "feu" as const,
    beacon: k % 4 === 0 ? 0.012 : undefined,
  }));
  out.push({
    ...MID,
    z: GIANT.belly - 20,
    size: 190,
    color: "#ffa05a",
    beat: "feu",
    beacon: 0.03,
  });
  for (const { x, y } of TENTS) {
    out.push({ x, y, z: LEVEL + 12, size: 52, color: "#ffd08a", beat: "lave" });
  }
  for (const { x, y, top } of HOPS) {
    out.push({ x, y, z: top - 20, size: 40, color: "#ffc27a", beat: "feu" });
  }
  return out;
}
const PLUMES: readonly Plume[] = [
  {
    x: CHILI.x,
    y: CHILI.y - 16,
    z: LEVEL + 13,
    puffs: 5,
    size: 6,
    high: 26,
    every: 3,
    color: "#ffb08a",
  },
  {
    x: TEAPOT.x + 6,
    y: TEAPOT.y + 16,
    z: LEVEL + 14,
    puffs: 5,
    size: 5,
    high: 22,
    every: 2.6,
    color: "#ffffff",
  },
];

/** Le camp dessiné : ses ballons, Boudu, la promenade, et ce qu'un défi y pose */
export class BalloonsView extends ShoreView {
  play: BalloonPlay | null = null;
  private readonly floating: Mesh[];
  private readonly hops: Mesh[];
  private readonly squashed = new Float32Array(HOPS.length).fill(-9);
  private readonly flames: Mesh[];
  private readonly blownAt = new Float32Array(PADS.length + RAMPS.length).fill(
    -9
  );
  private readonly halo: Mesh;
  private readonly sad: Mesh;
  private readonly glad: Mesh;
  private readonly rope: Mesh;
  private readonly chili: Mesh;
  private readonly teapot: Mesh;
  private readonly folk: Mesh[];
  private readonly lanterns: Mesh[];
  private readonly balloon: Mesh;
  private readonly pose = loopPose();
  private hopped = 0;
  private blows = 0;

  constructor(
    private readonly world: Scene,
    farScene: Scene,
    reach: number,
    private readonly hot: HotAir,
    private readonly sulker: Sulker,
    private readonly ride: LoopRide
  ) {
    super(world, farScene, reach, {
      name: "montgolfieres",
      ...MID,
      span: EDGE + 260,
      detail: 1300,
      near: [giantModel(), campModel()],
      small: [],
      far: [giantModel(true), campModel(true), farFloating()],
      glows: glows(),
      plumes: PLUMES,
    });
    const add = (mesh: Mesh, group = this.near) => {
      group.add(mesh);
      return mesh;
    };
    this.floating = ROBES.map((_, k) => add(this.mesh(floatingModel(k))));
    this.hops = HOPS.map(({ x, y, top }, k) => {
      const mesh = add(this.mesh(hopModel(k)));
      mesh.position.set(x - MID.x, MID.y - y, top);
      return mesh;
    });
    const flame = flameModel();
    this.flames = [
      ...PADS.map(({ x, y }) => [x, y, LEVEL + 3] as const),
      ...RAMPS.map(
        ({ lip }) => [lip[0], lip[1], LEVEL + RAMP.high - 2] as const
      ),
    ].map(([x, y, z]) => {
      const mesh = add(this.mesh(flame), this.small);
      mesh.position.set(x - MID.x, MID.y - y, z);
      return mesh;
    });
    this.halo = add(this.mesh(haloModel()));
    this.sad = add(this.mesh(sulkerModel(false)));
    this.glad = add(this.mesh(sulkerModel(true)));
    this.rope = add(this.mesh(ropeModel()));
    this.chili = add(this.mesh(chiliModel()), this.small);
    this.teapot = add(this.mesh(teapotModel()), this.small);
    this.folk = CAMP_FOLK.map((one) =>
      add(this.mesh(folkModel(one.look, one.size, -1)))
    );
    const papers = [lanternModel(false), lanternModel(true)];
    this.lanterns = Array.from({ length: RELEASE.lanterns }, (_, k) =>
      add(
        this.mesh(
          papers[k % RELEASE.goldEvery === RELEASE.goldEvery - 1 ? 1 : 0]
        )
      )
    );
    // (la promenade va loin du camp : hors de lui, toujours là)
    this.balloon = this.mesh(rideModel());
    this.balloon.name = "montgolfiere-promenade";
    this.world.add(this.balloon);
    this.live();
    this.voyage(1, true);
  }

  override dispose() {
    this.world.remove(this.balloon);
    super.dispose();
  }

  /** La nacelle, entre deux pas */
  voyage(alpha: number, near: boolean) {
    const { balloon, ride } = this;
    balloon.visible = near || ride.aboard;
    if (balloon.visible) {
      const pose = ride.drawn(alpha, this.pose);
      balloon.position.set(pose.x, -pose.y, pose.z);
      balloon.rotation.set(pose.pitch, pose.roll, pose.turn, "ZXY");
    }
  }

  protected override live() {
    const { time } = this;
    for (const [k, mesh] of this.floating.entries()) {
      mesh.position.set(
        5 * Math.sin(time * 0.21 + k * 1.3),
        5 * Math.cos(time * 0.17 + k),
        7 * Math.sin(time * 0.33 + k * 2.1)
      );
    }
    this.bounce(time);
    this.boudu(time);
    this.people(time);
    this.release(time);
  }

  private bounce(time: number) {
    const { hot: air, play } = this;
    if (air.hops !== this.hopped) {
      this.hopped = air.hops;
      if (air.last >= 0 && air.last < HOPS.length) {
        this.squashed[air.last] = time;
      }
    }
    for (const [k, mesh] of this.hops.entries()) {
      const t = (time - this.squashed[k]) / SQUASH;
      const flat = t < 1 ? 0.34 * Math.cos(t * TAU * 1.6) * (1 - t) ** 2 : 0;
      mesh.scale.set(1 + flat * 0.45, 1 + flat * 0.45, 1 - flat);
    }
    if (air.blows !== this.blows) {
      this.blows = air.blows;
      this.blownAt[air.blown] = time;
    }
    for (const [k, mesh] of this.flames.entries()) {
      const t = (time - this.blownAt[k]) / BLOW;
      // (une veilleuse, puis le grand souffle)
      const high = t < 1 ? 0.3 + 2.2 * Math.sin(Math.PI * Math.sqrt(t)) : 0.28;
      const wide = t < 1 ? 1.3 : 0.45;
      mesh.scale.set(wide, wide, high * (1 + 0.14 * Math.sin(time * 23 + k)));
    }
    const goal = play && play.hop >= 0 ? (HOPS[play.hop] ?? CROWN) : null;
    this.halo.visible = goal !== null;
    if (goal) {
      const beat = 1 + 0.09 * Math.sin(time * 5);
      this.halo.position.set(goal.x - MID.x, MID.y - goal.y, goal.top + 3);
      this.halo.scale.set(
        (beat * goal.r) / 21,
        (beat * goal.r) / 21,
        1 + 2 * beat
      );
      this.halo.rotation.z = time * 0.6;
    }
  }

  private boudu(time: number) {
    const { sulker, sad, glad, rope } = this;
    const { at, full } = sulker;
    const up = sulker.hanging || full > 0.5;
    sad.visible = !up;
    glad.visible = up;
    const one = up ? glad : sad;
    one.position.set(at.x - MID.x, MID.y - at.y, at.h);
    // (tout plat, il s'étale ; regonflé, il tressaute)
    const swell = 0.2 + 0.8 * full;
    const wide = 1.22 - 0.22 * full;
    const jolt = sulker.show >= 0 && full < 1 ? 0.05 * Math.sin(time * 26) : 0;
    one.scale.set(wide + jolt, wide - jolt, swell);
    one.rotation.set(
      0,
      up ? 0.05 * Math.sin(time * 0.9) : 0,
      Math.PI + 0.45 + at.turn + (up ? 0.3 * Math.sin(time * 0.4) : 0)
    );
    rope.visible = sulker.hanging && at.h > LEVEL + 30;
    rope.position.set(at.x - MID.x, MID.y - at.y, at.h + 1);
    this.ware(this.chili, CHILI.x - 5, CHILI.y - 16, LEVEL + 7, 0, 3.4);
    this.ware(this.teapot, TEAPOT.x, TEAPOT.y + 16, LEVEL + 8.2, 1, -3.4);
  }

  /** Une source : sur son étal, ou derrière le pilote, à gauche ou à droite */
  private ware(
    mesh: Mesh,
    x: number,
    y: number,
    z: number,
    rank: number,
    side: number
  ) {
    const { sulker, time } = this;
    const aboard = sulker.open && sulker.touched > rank;
    if (!aboard) {
      mesh.position.set(x - MID.x, MID.y - y, z);
      mesh.rotation.set(0, 0, 0.4);
      mesh.scale.setScalar(1);
      return;
    }
    const { kart } = sulker;
    const a = (kart.rotation * Math.PI) / 180;
    const back = 4.5;
    mesh.position.set(
      kart.x - Math.sin(a) * back + Math.cos(a) * side - MID.x,
      MID.y - (kart.y - Math.cos(a) * back - Math.sin(a) * side),
      kart.h + 4.4 + 0.3 * Math.abs(Math.sin(time * 9 + rank))
    );
    mesh.rotation.set(0.06 * Math.sin(time * 11 + rank), 0, a);
    // (petits : on doit voir la route)
    mesh.scale.setScalar(0.26);
  }

  private people(time: number) {
    const { sulker } = this;
    for (const [k, mesh] of this.folk.entries()) {
      const one = CAMP_FOLK[k];
      const beat = time * 1.5 + k * 1.9;
      mesh.scale.set(1, 1, 1 + 0.018 * Math.sin(beat));
      if (one.id === MAYOR_ID && this.mayor(mesh, time)) {
        continue;
      }
      const glad = one.id !== MAYOR_ID && sulker.show >= 0;
      const hop = glad ? 3 * Math.abs(Math.sin(time * 6 + k)) : 0;
      const glance = Math.max(0, Math.sin(time * 0.23 + k * 2.3) - 0.7) * 2.2;
      mesh.position.set(one.x - MID.x, MID.y - one.y, one.h + hop);
      mesh.rotation.set(
        one.id === MAYOR_ID ? 0.05 * Math.sin(time * 5.3) : 0,
        0.03 * Math.sin(beat * 0.5),
        one.turn + glance
      );
    }
  }

  /** Le maire en voyage : assis à l'arrière du kart, puis pendu à la corde */
  private mayor(mesh: Mesh, time: number): boolean {
    const { sulker } = this;
    if (sulker.hanging) {
      const { at } = sulker;
      const low = Math.max(MAYOR.h - 5, at.h - 26 - 9);
      mesh.position.set(at.x - MID.x, MID.y - at.y, low);
      const swing = 0.32 * Math.sin(time * 1.7);
      mesh.scale.setScalar(1);
      mesh.rotation.set(swing, 0.2 * Math.sin(time * 1.1), time * 0.35);
      return true;
    }
    if (!sulker.open || sulker.left > 0) {
      return false;
    }
    const { kart } = sulker;
    const a = (kart.rotation * Math.PI) / 180;
    mesh.position.set(
      kart.x - Math.sin(a) * 7 - MID.x,
      MID.y - (kart.y - Math.cos(a) * 7),
      kart.h + 5
    );
    // (il parle avec tout le corps ; à l'échelle du kart)
    mesh.scale.setScalar(0.42);
    mesh.rotation.set(
      0.14 * Math.sin(time * 6.1),
      0.12 * Math.sin(time * 4.3),
      a + 0.5 * Math.sin(time * 1.3)
    );
    mesh.scale.setScalar(0.62);
    return true;
  }

  private release(time: number) {
    const list = this.play?.lanterns ?? null;
    for (const [k, mesh] of this.lanterns.entries()) {
      const one = list?.[k];
      mesh.visible = !!one;
      if (one) {
        mesh.position.set(
          one.x - MID.x + 1.6 * Math.sin(time * 1.3 + k),
          MID.y - one.y,
          one.h
        );
        const born = Math.min(1, (one.h - LEVEL - 10) / 8);
        const over = Math.min(1, (LEVEL + RELEASE.high - one.h) / 6);
        mesh.scale.setScalar(1.5 * Math.max(0.05, Math.min(born, over)));
        mesh.rotation.z = time * 0.8 + k;
      }
    }
  }
}
