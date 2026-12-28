import { Mesh, type Scene } from "three";
import type { Racer } from "../../models/racer";
import type { Glow } from "../eastcoast/shore-view";
import { ShoreView } from "../eastcoast/shore-view";
import {
  DRUMS,
  KIOSK,
  LAMPS,
  LEVEL,
  PIT,
  PLAYERS,
  WATER,
  XYLOPHONE,
  barUnder,
} from "./frogs-layout";
import {
  BATON,
  FROGS_SMALL,
  LANTERNS,
  SHOULDER,
  barHalf,
  batonModel,
  drumModel,
  facing,
  farModels,
  flowerModel,
  frogsModels,
  playerModel,
  toneModel,
} from "./frogs-models";
import type { DrumRound } from "./frogs-round";

/**
 * L'orchestre, dessiné (frogs-models.ts) : le chef bat une mesure à quatre temps, les musiciens
 * se balancent avec lui, un tambour s'écrase sous le kart et fleurit, la lame du xylophone sous
 * ses roues s'éclaire ; la nuit, les lampions, le bout de la baguette, les tambours touchés.
 */

/** Une mesure (s) : lente */
const BAR = 3.2;
/** Où va le bras à chaque temps : le côté, le haut (rad) */
const BEATS = [
  [0, -0.42],
  [0.34, -0.1],
  [-0.4, -0.1],
  [0, 0.16],
] as const;

export function frogsGlows(): Glow[] {
  return [
    // (en tête : un tambour touché, allumé ; `dark`)
    ...DRUMS.map(({ x, y }): Glow => ({
      x,
      y,
      z: WATER + 7,
      size: 62,
      color: "#ff9ccc",
      beat: "lave",
    })),
    ...DRUMS.map(({ x, y }): Glow => ({
      x,
      y,
      z: WATER + 4,
      size: 26,
      color: "#a5ffb0",
      beat: "lave",
    })),
    // Le bout de la baguette, le repère
    {
      x: SHOULDER.x + BATON[0],
      y: SHOULDER.y - BATON[1],
      z: SHOULDER.z + BATON[2],
      size: 84,
      color: "#fff0a8",
      beat: "lave",
      beacon: 0.022,
    },
    ...PLAYERS.map(({ x, y, size }): Glow => ({
      x,
      y,
      z: LEVEL + 66 * size,
      size: 60,
      color: "#ffcf7a",
      beat: "feu",
      beacon: 0.008,
    })),
    {
      x: KIOSK.x,
      y: KIOSK.y,
      z: LEVEL + 24,
      size: 100,
      color: "#ffb964",
      beat: "feu",
      beacon: 0.018,
    },
    ...LAMPS.map(({ x, y }): Glow => ({
      x,
      y,
      z: LEVEL + 39,
      size: 34,
      color: "#ffc268",
      beat: "feu",
    })),
    ...LANTERNS.map(([x, y, z], k): Glow => ({
      x,
      y,
      z: z - 3,
      size: 17,
      color: ["#ffb34d", "#ff7f5c", "#ffd86b", "#8fe0a0"][k % 4],
      beat: "lave",
    })),
  ];
}

export class FrogsView extends ShoreView {
  private readonly arm: Mesh;
  private readonly players: Mesh[];
  private readonly drums: Mesh[];
  private readonly flowers: Mesh[];
  private readonly tone: Mesh;
  /** La lame touchée, son éclat (1 → 0) */
  private bar = -1;
  private ring = 0;

  constructor(
    scene: Scene,
    farScene: Scene,
    reach: number,
    private readonly round: DrumRound
  ) {
    const small: readonly string[] = FROGS_SMALL;
    const made = (little: boolean) =>
      Object.entries(frogsModels)
        .filter(([name]) => small.includes(name) === little)
        .map(([, make]) => make());
    super(scene, farScene, reach, {
      name: "grenouilles",
      ...PIT,
      span: 460,
      detail: 1300,
      near: made(false),
      small: made(true),
      far: farModels(),
      glows: frogsGlows(),
      plumes: [],
    });
    this.arm = this.mesh(batonModel());
    this.arm.position.set(SHOULDER.x - PIT.x, PIT.y - SHOULDER.y, SHOULDER.z);
    this.arm.rotation.order = "ZXY";
    this.players = PLAYERS.map((one) => {
      const mesh = this.mesh(playerModel(one.what));
      mesh.position.set(one.x - PIT.x, PIT.y - one.y, LEVEL);
      mesh.scale.setScalar(one.size);
      return mesh;
    });
    const [drum, flower] = [drumModel(), flowerModel()];
    const laid = (geometry: typeof drum) =>
      DRUMS.map(({ x, y }, k) => {
        const mesh = this.mesh(geometry);
        mesh.position.set(x - PIT.x, PIT.y - y, WATER);
        mesh.rotation.z = k * 1.7;
        return mesh;
      });
    this.drums = laid(drum);
    this.flowers = laid(flower);
    this.tone = this.mesh(toneModel());
    this.tone.scale.setScalar(0);
    this.near.add(
      this.arm,
      ...this.players,
      ...this.drums,
      ...this.flowers,
      this.tone
    );
    this.live(0, true);
  }

  /** Le kart, à chaque pas : la lame du xylophone qu'il vient de toucher (-1 : aucune) */
  under(racer: Pick<Racer, "x" | "y" | "h">): number {
    const bar = barUnder(racer);
    if (bar < 0 || bar === this.bar) {
      return -1;
    }
    this.ring = 1;
    this.bar = bar;
    return bar;
  }

  protected override dark(k: number): boolean {
    return k < DRUMS.length && !this.round.hit[k] && this.round.shine === 0;
  }

  protected override live(dt: number, close: boolean) {
    if (!close) {
      return;
    }
    const beat = (this.time / BAR) * BEATS.length;
    const n = Math.floor(beat);
    const t = Math.min(1, (beat - n) * 1.7);
    const ease = t * t * (3 - 2 * t);
    const [a, b] = [BEATS[n % BEATS.length], BEATS[(n + 1) % BEATS.length]];
    this.arm.rotation.z = a[0] + (b[0] - a[0]) * ease;
    this.arm.rotation.x = a[1] + (b[1] - a[1]) * ease;
    for (const [k, mesh] of this.players.entries()) {
      const { size } = PLAYERS[k];
      const sway = beat * Math.PI * 0.5 + k * 0.7;
      mesh.rotation.z = facing(PLAYERS[k]) + 0.07 * Math.sin(sway);
      mesh.scale.z = size * (1 + 0.03 * Math.sin(sway * 2));
    }
    const { round } = this;
    for (const [k, mesh] of this.drums.entries()) {
      const s = k === round.last ? round.since : 1e6;
      mesh.scale.z =
        s < 50 ? 1 - 0.75 * Math.exp(-s / 11) * Math.cos(s * 0.42) : 1;
      const open = round.hit[k] || round.shine > 0 ? 1 : 0;
      const flower = this.flowers[k];
      const now = flower.scale.x;
      const next = now + (open - now) * Math.min(1, dt * 7);
      flower.scale.setScalar(next < 0.02 && !open ? 0 : next);
    }
    this.ring = Math.max(0, this.ring - dt * 3.2);
    if (this.ring > 0 && this.bar >= 0) {
      const { line } = XYLOPHONE;
      const k = this.bar;
      const [x, y, z] = line[k];
      const [ax, ay] = line[Math.max(0, k - 1)];
      const [bx, by] = line[Math.min(line.length - 1, k + 1)];
      this.tone.position.set(x - PIT.x, PIT.y - y, z - 2.7 + this.ring * 0.4);
      this.tone.rotation.z = Math.atan2(ay - by, bx - ax);
      this.tone.scale.set(1, barHalf(k) / 20, 1);
    } else {
      this.tone.scale.setScalar(0);
    }
  }
}
