import type { Mesh, Scene } from "three";
import { type Glow, ShoreView } from "../eastcoast/shore-view";
import type { Coaster } from "./coaster";
import {
  ledgeModel,
  railModel,
  stationModel,
  trestleModel,
} from "./coaster-models";
import { RAIL, STATION } from "./coaster-track";
import { CoasterView } from "./coaster-view";
import {
  BAYS,
  COLISEUM,
  DUCKS,
  FLOOR,
  GANTRY,
  GARAGE,
  GATE,
  HUTS,
  KERMESSE,
  LIGHTS,
  LOTTERY,
  POLES,
  POND,
  SIGNS,
  STALLS,
  STATUE,
  TOTEMS,
  WHEEL,
} from "./kermesse-layout";
import {
  coliseumCrowdModel,
  coliseumModel,
  crowdModel,
  duckModel,
  garageModel,
  gateModel,
  greatRopesModel,
  hutsModel,
  lotteryModel,
  lotteryWheel,
  pontoonModel,
  ropesModel,
  signsModel,
  stallsModel,
  tracksModel,
  tyresModel,
  wheelCabin,
  wheelRotor,
  wheelStand,
} from "./kermesse-models";

/**
 * La kermesse dessinée : le gros œuvre de près, les pneus, les fanions et les gens de tout
 * près, une silhouette au loin. Ce qui bouge : la Roue des Pneus (ses nacelles restent
 * droites), la roue de la loterie par à-coups, les canards de l'étang.
 */

const TAU = Math.PI * 2;
const WARM = "#ffc877";

export function kermesseGlows(): Glow[] {
  const glow = (
    x: number,
    y: number,
    z: number,
    size: number,
    color = WARM,
    beacon?: number
  ): Glow => ({ x, y, z: FLOOR + z, size, color, beat: "feu", beacon });
  return [
    glow(WHEEL.x, WHEEL.y, WHEEL.hub - FLOOR, 90, "#ffb05a", 0.012),
    ...Array.from({ length: 10 }, (_, k) => {
      const a = (k / 10) * TAU;
      const [c, s] = [Math.cos(WHEEL.way), Math.sin(WHEEL.way)];
      const u = Math.cos(a) * WHEEL.r;
      const z = WHEEL.hub - FLOOR + Math.sin(a) * WHEEL.r;
      return glow(
        WHEEL.x + u * c,
        WHEEL.y + u * s,
        z,
        34,
        k % 2 ? WARM : "#ff9a7a"
      );
    }),
    glow(GATE.x, GATE.y, GATE.tall + 10, 70, WARM, 0.007),
    glow(GARAGE.x, GARAGE.y + GARAGE.deep + 9, GARAGE.eave + 5, 50),
    glow(GARAGE.x, GARAGE.y, 15, 56),
    glow(LOTTERY.x, LOTTERY.y, 18, 66, "#d9a0ff", 0.007),
    glow(GANTRY.x, GANTRY.y, GANTRY.tall + 6, 52),
    glow(STATUE.x, STATUE.y, 30, 48, "#ff9a7a"),
    ...BAYS.filter((_, k) => k % 3 === 0).map(({ from }) =>
      glow(
        COLISEUM.x + Math.cos(from) * (COLISEUM.inner + 14),
        COLISEUM.y + Math.sin(from) * (COLISEUM.inner + 14),
        30,
        46
      )
    ),
    ...STALLS.map((one) => glow(one.x, one.y, 12, 28)),
    ...SIGNS.map((one) => glow(one.x, one.y, 15, 18)),
    glow(STATION.x, STATION.y, 40, 60, "#ff9a7a", 0.007),
    ...RAIL.filter((_, k) => k % 48 === 24).map((one, k) =>
      glow(one.x, one.y, one.h - FLOOR, 22, k % 2 ? WARM : "#ff9a7a")
    ),
    glow(LIGHTS.x, LIGHTS.y, LIGHTS.tall + 3, 30, "#ff8a6a"),
    ...TOTEMS.map((one) => glow(one.x, one.y, 23, 26, "#ff9a4a")),
    ...POLES.filter((_, k) => k % 2 === 0).map((one) =>
      glow(one.x, one.y, one.tall, 24)
    ),
    ...HUTS.map((one) =>
      glow(
        one.x + 12 * Math.cos(one.way),
        one.y + 12 * Math.sin(one.way),
        one.z - FLOOR + 6,
        24,
        WARM,
        0.004
      )
    ),
  ];
}

/** La roue de la loterie : un élan, puis elle s'arrête sur une case (rad, à ce moment) */
const DRAW_EVERY = 11;
const DRAW_TIME = 6;
export function drawTurn(time: number): number {
  const n = Math.floor(time / DRAW_EVERY);
  const t = Math.min(1, (time % DRAW_EVERY) / DRAW_TIME);
  const step = TAU * 2 + (TAU / 12) * 5;
  return (n + 1 - (1 - t) ** 3) * step;
}

export class KermesseView extends ShoreView {
  private readonly rotors: Mesh[] = [];
  private readonly cabins: Mesh[] = [];
  private readonly ducks: Mesh[] = [];
  private readonly drum: Mesh;
  private readonly tour: CoasterView;

  constructor(
    scene: Scene,
    farScene: Scene,
    reach: number,
    coaster: Coaster | null = null
  ) {
    super(scene, farScene, reach, {
      name: "kermesse",
      ...KERMESSE,
      span: 1500,
      detail: 1700,
      near: [
        gateModel(),
        garageModel(),
        wheelStand(),
        stallsModel(),
        lotteryModel(),
        hutsModel(),
        tracksModel(),
        coliseumModel(),
        greatRopesModel(),
        railModel(),
        trestleModel(),
        stationModel(),
        ledgeModel(),
      ],
      small: [
        tyresModel(),
        ropesModel(),
        signsModel(),
        crowdModel(),
        coliseumCrowdModel(),
        pontoonModel(),
      ],
      far: [
        gateModel(true),
        garageModel(true),
        wheelStand(true),
        stallsModel(true),
        lotteryModel(true),
        hutsModel(true),
        tracksModel(true),
        coliseumModel(true),
        greatRopesModel(true),
        railModel(true),
        trestleModel(true),
        stationModel(true),
      ],
      glows: kermesseGlows(),
      plumes: [
        {
          x: GARAGE.x - 38,
          y: GARAGE.y - 15,
          z: FLOOR + GARAGE.ridge,
          puffs: 5,
          size: 15,
          high: 70,
          every: 9,
          color: "#d8d2c8",
        },
      ],
    });
    // (le plan des nacelles : x vers u ; la carte a son y vers le sud)
    for (const [group, far] of [
      [this.near, false],
      [this.far, true],
    ] as const) {
      const rotor = this.mesh(wheelRotor(far));
      rotor.position.set(WHEEL.x - KERMESSE.x, KERMESSE.y - WHEEL.y, WHEEL.hub);
      rotor.rotation.order = "ZYX";
      rotor.rotation.z = -WHEEL.way;
      group.add(rotor);
      this.rotors.push(rotor);
    }
    for (let k = 0; k < WHEEL.cabins; k++) {
      const cabin = this.mesh(wheelCabin(k));
      cabin.rotation.z = -WHEEL.way;
      this.near.add(cabin);
      this.cabins.push(cabin);
    }
    this.drum = this.mesh(lotteryWheel());
    this.drum.position.set(
      LOTTERY.x - KERMESSE.x,
      KERMESSE.y - LOTTERY.y + 12,
      FLOOR + 16
    );
    this.small.add(this.drum);
    const duck = duckModel();
    for (let k = 0; k < DUCKS.length; k++) {
      const mesh = this.mesh(duck);
      this.small.add(mesh);
      this.ducks.push(mesh);
    }
    this.tour = new CoasterView(
      this.near,
      this.small,
      (geometry) => this.mesh(geometry),
      coaster
    );
    this.turn(true);
    this.tour.render(0, true);
  }

  override dispose() {
    this.tour.dispose();
    super.dispose();
  }

  private turn(close: boolean) {
    const a = (this.time / WHEEL.lap) * TAU;
    for (const rotor of this.rotors) {
      // (autour de y, + va de z vers x)
      rotor.rotation.y = -a;
    }
    if (!close) {
      return;
    }
    const [c, s] = [Math.cos(WHEEL.way), Math.sin(WHEEL.way)];
    for (let k = 0; k < this.cabins.length; k++) {
      const at = a + (k / WHEEL.cabins) * TAU;
      const u = Math.cos(at) * WHEEL.r;
      this.cabins[k].position.set(
        WHEEL.x + u * c - KERMESSE.x,
        KERMESSE.y - WHEEL.y - u * s,
        WHEEL.hub + Math.sin(at) * WHEEL.r
      );
    }
    if (!this.small.visible) {
      return;
    }
    this.drum.rotation.y = drawTurn(this.time);
    for (let k = 0; k < this.ducks.length; k++) {
      const { r, from, lap } = DUCKS[k];
      const at = from + (this.time / lap) * TAU;
      const duck = this.ducks[k];
      duck.position.set(
        POND.x + Math.cos(at) * r - KERMESSE.x,
        KERMESSE.y - POND.y + Math.sin(at) * r,
        POND.level + 0.35 * Math.sin(this.time * 2.1 + k)
      );
      duck.rotation.z = at + (lap > 0 ? Math.PI / 2 : -Math.PI / 2);
    }
  }

  protected override live(_dt: number, close: boolean) {
    this.turn(close);
    this.tour.render(this.time, close);
  }
}
