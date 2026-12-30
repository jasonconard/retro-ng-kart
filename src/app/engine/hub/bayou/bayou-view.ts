import { Group, type Mesh, type Scene } from "three";
import { folkModel } from "../airport/airport-models";
import { type Glow, type Plume, ShoreView } from "../eastcoast/shore-view";
import { type LoopRide, loopPose } from "../rides/loop-ride";
import { RACE_FROM } from "./bayou-catalog";
import { BAYOU_FOLK, GEDEON_ID } from "./bayou-folk";
import {
  CHANNEL,
  EDGE,
  HOUSES,
  LANE,
  LEVEL,
  MID,
  ROOTS,
  SURFACE,
  TREE,
  WICKS,
  polar,
} from "./bayou-layout";
import {
  HANGING,
  PROP_AT,
  WICK_AT,
  arrowModel,
  boatModel,
  groveModel,
  jawModel,
  propModel,
  villageModel,
  wakeModel,
  weedsModel,
  wickModel,
} from "./bayou-models";
import type { BayouPlay } from "./bayou-rules";
import { LEAP, type Denture } from "./denture";

const RAD = Math.PI / 180;
/** L'hydroglisseur de Gaspard attend là, contre la berge */
const MOORED = { angle: 8, r: 199 } as const;

/** La flamme d'une lanterne, au bout de son bras */
const wickSpot = (k: number): [number, number, number] => {
  const { x, y, h } = WICKS[k];
  const a = k * 1.3;
  return [
    x + Math.cos(a) * WICK_AT.u,
    y - Math.sin(a) * WICK_AT.u,
    h + WICK_AT.z,
  ];
};

function glows(): Glow[] {
  const out: Glow[] = WICKS.map((_, k) => {
    const [x, y, z] = wickSpot(k);
    return { x, y, z, size: 54, color: "#ffc27a", beat: "feu" };
  });
  for (const { x, y } of HOUSES) {
    out.push({ x, y, z: LEVEL + 20, size: 60, color: "#ffb866", beat: "feu" });
  }
  for (const [u, v, z] of HANGING) {
    out.push({
      x: MID.x + u,
      y: MID.y - v,
      z: z + 2,
      size: 34,
      color: "#ffb84a",
      beat: "lave",
    });
  }
  out.push({
    ...MID,
    z: LEVEL + TREE.high * 0.5,
    size: 150,
    color: "#ffb25a",
    beat: "feu",
    beacon: 0.025,
  });
  // (les lucioles)
  for (let k = 0; k < 34; k++) {
    const [x, y] = polar(k * 137.5, 40 + 290 * Math.sqrt((k * 0.618) % 1));
    out.push({
      x,
      y,
      z: LEVEL + 5 + ((k * 7) % 22),
      size: 9,
      color: "#c8ff8a",
      beat: { every: 1.9 + (k % 5) * 0.4, from: k * 0.37 },
    });
  }
  return out;
}

/** La brume : des bancs bas sur la lagune ; la fumée des cheminées */
const PLUMES: readonly Plume[] = [
  ...Array.from({ length: 9 }, (_, k): Plume => {
    const [x, y] = polar(k * 40 + 14, k % 2 ? 150 : 188);
    return {
      x,
      y,
      z: SURFACE + 1,
      puffs: 3,
      size: 26,
      high: 13,
      every: 11 + k,
      color: "#dff2ea",
    };
  }),
  ...HOUSES.slice(0, 4).map(({ x, y }): Plume => ({
    x,
    y,
    z: LEVEL + 42,
    puffs: 5,
    size: 7,
    high: 40,
    every: 6,
    color: "#cfd6d2",
  })),
];

interface Boat {
  group: Group;
  prop: Mesh;
  wake: Mesh;
  spin: number;
}

export class BayouView extends ShoreView {
  play: BayouPlay | null = null;
  private readonly wicks: Mesh[];
  private readonly folk: Mesh[];
  private readonly jaws: readonly [Mesh, Mesh];
  private readonly teeth = new Group();
  private readonly arrow: Mesh;
  private readonly tour: Boat;
  private readonly rival: Boat;
  private readonly pose = loopPose();
  /** Le chemin de l'hydroglisseur à la dernière image, et depuis quand il court */
  private raced = 0;

  constructor(
    private readonly world: Scene,
    farScene: Scene,
    reach: number,
    private readonly denture: Denture,
    private readonly ride: LoopRide
  ) {
    super(world, farScene, reach, {
      name: "bayou",
      ...MID,
      span: EDGE + 60,
      detail: 1000,
      near: [groveModel(), villageModel()],
      small: [weedsModel()],
      far: [groveModel(true), villageModel(true)],
      glows: glows(),
      plumes: PLUMES,
    });
    const add = (mesh: Mesh, group = this.near) => {
      group.add(mesh);
      return mesh;
    };
    const wick = wickModel();
    this.wicks = WICKS.map((_, k) => {
      const mesh = add(this.mesh(wick), this.small);
      const [x, y, z] = wickSpot(k);
      mesh.position.set(x - MID.x, MID.y - y, z);
      return mesh;
    });
    this.folk = BAYOU_FOLK.map((one) =>
      add(this.mesh(folkModel(one.look, one.size, -1)))
    );
    const jaw = jawModel();
    this.jaws = [this.mesh(jaw), this.mesh(jaw)];
    this.teeth.rotation.order = "ZXY";
    this.teeth.add(...this.jaws);
    this.near.add(this.teeth);
    this.arrow = add(this.mesh(arrowModel()));
    this.arrow.visible = false;
    const [prop, wake] = [propModel(), wakeModel()];
    const boat = (hull: string, trim: string, name: string): Boat => {
      const group = new Group();
      group.name = name;
      group.rotation.order = "ZXY";
      const made: Boat = {
        group,
        prop: this.mesh(prop),
        wake: this.mesh(wake),
        spin: 0,
      };
      made.prop.position.set(...PROP_AT);
      group.add(this.mesh(boatModel(hull, trim)), made.prop, made.wake);
      this.world.add(group);
      return made;
    };
    this.tour = boat("#3f8f7a", "#f3b53a", "bateau-promenade");
    this.rival = boat("#d8453a", "#fff1d6", "hydroglisseur");
    this.live();
    this.voyage(1, true, 0);
  }

  override dispose() {
    this.world.remove(this.tour.group, this.rival.group);
    super.dispose();
  }

  /** Les deux bateaux, entre deux pas */
  voyage(alpha: number, near: boolean, dt: number) {
    const { tour, rival, ride, pose } = this;
    tour.group.visible = near || ride.aboard;
    rival.group.visible = near;
    if (tour.group.visible) {
      ride.drawn(alpha, pose);
      const bob = 0.35 * Math.sin(this.time * 1.7);
      tour.group.position.set(pose.x, -pose.y, pose.z + bob);
      tour.group.rotation.set(pose.pitch, pose.roll, pose.turn);
      this.run(tour, ride.pace, pose.z < LEVEL - 1.5, dt);
    }
    if (near) {
      this.race(dt);
    }
  }

  private race(dt: number) {
    const { rival, play } = this;
    const gone = play?.boat ?? -1;
    const racing = gone >= 0;
    // (il quitte la berge en partant, il y revient quand c'est fini)
    const out = racing ? Math.exp(-gone * 2.2) : 1;
    const a = (RACE_FROM + MOORED.angle * out) * RAD + Math.max(0, gone);
    const r = CHANNEL + (MOORED.r - CHANNEL) * out;
    const pace = racing && dt > 0 ? ((gone - this.raced) * CHANNEL) / dt : 0;
    this.raced = Math.max(0, gone);
    rival.group.position.set(
      MID.x + Math.cos(a) * r,
      -(MID.y + Math.sin(a) * r),
      SURFACE + 0.6 + 0.35 * Math.sin(this.time * 1.9)
    );
    // (dans le sens des aiguilles ; l'avant du modèle est au nord)
    rival.group.rotation.set(racing ? 0.05 : 0, racing ? 0.09 : 0, Math.PI - a);
    this.run(rival, Math.min(130, Math.max(0, pace)), true, dt);
  }

  private run(boat: Boat, pace: number, wet: boolean, dt: number) {
    boat.spin += dt * (1.2 + pace * 0.42);
    boat.prop.rotation.y = boat.spin;
    boat.wake.visible = wet && pace > 14;
    const long = Math.min(1.2, pace / 70);
    boat.wake.scale.set(0.8 + 0.2 * Math.sin(this.time * 9), long, 1);
  }

  protected override dark(k: number): boolean {
    const lit = this.play?.lit;
    return !!lit && k < WICKS.length && !lit[k];
  }

  protected override live() {
    const { time, play } = this;
    for (const [k, mesh] of this.wicks.entries()) {
      mesh.visible = !play?.lit || play.lit[k];
      mesh.scale.setScalar(1 + 0.07 * Math.sin(time * 8 + k * 2));
    }
    const next = play && play.root >= 0 && play.root < ROOTS.length;
    this.arrow.visible = !!next;
    if (play && next) {
      const { angle } = ROOTS[play.root];
      // (posée un peu avant l'arbre, elle montre son côté)
      const [x, y] = polar(angle - 9, LANE);
      const slide = play.side * (12 + 5 * Math.sin(time * 6));
      const out = angle * RAD;
      this.arrow.position.set(
        x - MID.x + Math.cos(out) * slide,
        MID.y - y - Math.sin(out) * slide,
        LEVEL + 0.4
      );
      this.arrow.rotation.z = -out + (play.side > 0 ? 0 : Math.PI);
    }
    this.people(time);
    this.clack(time);
  }

  private people(time: number) {
    const { denture } = this;
    for (const [k, mesh] of this.folk.entries()) {
      const one = BAYOU_FOLK[k];
      const beat = time * 1.4 + k * 1.7;
      const smiling = one.id === GEDEON_ID && denture.show >= LEAP;
      mesh.scale.set(1, 1, 1 + 0.018 * Math.sin(beat));
      const glance = Math.max(0, Math.sin(time * 0.21 + k * 2.1) - 0.7) * 2.2;
      // (son sourire : il le montre à la ronde, un pas de côté chacun)
      const show = smiling ? 0.7 * Math.sin(denture.show * 1.4) : 0;
      const shy = denture.show >= LEAP && !smiling ? 1 : 0;
      mesh.position.set(
        one.x - MID.x,
        MID.y - one.y,
        one.h + shy * 2.4 * Math.abs(Math.sin(time * 13 + k))
      );
      mesh.rotation.set(
        0,
        0.03 * Math.sin(beat * 0.5),
        one.turn + (one.id === GEDEON_ID ? show : glance)
      );
    }
  }

  /** Le dentier : il claque en sautant ; dans la bouche, il s'élargit */
  private clack(time: number) {
    const { denture, teeth } = this;
    const [low, up] = this.jaws;
    const { at, grin, show, beat } = denture;
    teeth.visible = denture.open || denture.home || show >= 0;
    if (!teeth.visible) {
      return;
    }
    let hop = 0;
    let open = 0.1;
    if (grin > 0 || show >= 0) {
      hop =
        show >= 0 && show < LEAP ? 9 * Math.sin((show / LEAP) * Math.PI) : 0;
      open = 0.05 + 0.03 * Math.sin(time * 2);
      const wide = 0.6 + 0.6 * grin;
      teeth.scale.set(wide * 1.15, 0.8, wide * 0.5);
      const turn = show >= LEAP ? 0.7 * Math.sin(show * 1.4) : 0;
      teeth.rotation.set(0, 0, at.turn + turn);
      const [dx, dy] = [at.x - MOUTH.x, MOUTH.y - at.y];
      const [c, s] = [Math.cos(turn), Math.sin(turn)];
      teeth.position.set(
        MOUTH.x - MID.x + dx * c - dy * s,
        MID.y - MOUTH.y + dx * s + dy * c,
        at.h + hop
      );
    } else {
      const jump = Math.abs(Math.sin(beat));
      hop = denture.left > 0 ? jump * (denture.tired ? 2 : 7) : 0;
      open = 0.12 + 0.6 * jump;
      // (porté : petit, on doit voir la route)
      teeth.scale.setScalar(denture.left > 0 ? 1.5 : 0.36);
      teeth.rotation.set(0.12 * Math.cos(beat * 2), 0, at.turn);
      teeth.position.set(at.x - MID.x, MID.y - at.y, at.h + 1 + hop);
    }
    low.rotation.set(-open * 0.25, 0, 0);
    up.rotation.set(open, Math.PI, 0);
    up.position.set(0, 0, 7.4);
  }
}
/** Le milieu de Gédéon : son dentier tourne avec lui */
const MOUTH = BAYOU_FOLK[0];
