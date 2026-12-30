import type { Mesh, Scene } from "three";
import { folkModel } from "../airport/airport-models";
import { type Glow, ShoreView } from "../eastcoast/shore-view";
import { tinyMaterial } from "../tiny/tiny-village-view";
import { ADULT } from "../village/village-folk";
import type { StadiumShow } from "./stadium-show";
import { STADIUM_FOLK } from "./stadium-folk";
import {
  CRANE,
  HUT,
  LEVEL,
  MASTS,
  MID,
  PORTAL,
  PRESS,
  STANDS,
  STANDS_FROM,
  TIER,
  polar,
} from "./stadium-layout";
import {
  CROWDS,
  crowdModel,
  gatesModel,
  haulModel,
  jibModel,
  mudModel,
  plateModel,
  standsModel,
  truckModel,
  wallModel,
  yardModel,
} from "./stadium-models";

function stadiumGlows(): Glow[] {
  const glow = (
    x: number,
    y: number,
    z: number,
    size: number,
    color: string,
    beacon?: number
  ): Glow => ({ x, y, z: LEVEL + z, size, color, beat: "lave", beacon });
  return [
    ...MASTS.angles.map((a) =>
      glow(...polar(a, MASTS.r - 3), MASTS.high + 5, 92, "#fff3cf", 0.016)
    ),
    ...[-60, -20, 20, 60].map((u) =>
      glow(MID.x + u, PORTAL.y - 4, PORTAL.high + 10, 46, "#ff9a5c")
    ),
    ...STANDS.flatMap(({ from, to, tiers }) =>
      [0.2, 0.5, 0.8].map((t) =>
        glow(
          ...polar(from + (to - from) * t, STANDS_FROM + tiers * TIER.deep - 6),
          14 + tiers * TIER.high + 24,
          42,
          "#ffd89a"
        )
      )
    ),
    glow(HUT.x, HUT.y + 18, 18, 40, "#ffcf7a"),
    glow(PRESS.x, PRESS.y, PRESS.high + 3, 34, "#ff5a48"),
    glow(CRANE.x, CRANE.y, CRANE.high + 4, 34, "#ff5a48"),
  ];
}

/** Le stade et sa casse, dessinés : le public, la presse, la grue, la dépanneuse */
export class StadiumView extends ShoreView {
  private readonly paint = tinyMaterial();
  private readonly crowds: Mesh[];
  private readonly plate: Mesh;
  private readonly jib: Mesh;
  private readonly truck: Mesh;
  private readonly haul: Mesh;
  private readonly folk: Mesh[];

  constructor(
    scene: Scene,
    farScene: Scene,
    reach: number,
    private readonly show: StadiumShow
  ) {
    super(scene, farScene, reach, {
      name: "stade",
      ...MID,
      span: 860,
      detail: 1500,
      near: [standsModel(), wallModel(), gatesModel(), yardModel()],
      small: [],
      far: [
        standsModel(true),
        wallModel(true),
        gatesModel(true),
        yardModel(true),
      ],
      glows: stadiumGlows(),
      plumes: [],
    });
    this.paint.polygonOffset = true;
    this.paint.polygonOffsetFactor = -2;
    this.paint.polygonOffsetUnits = -6;
    const add = (mesh: Mesh, group = this.near) => {
      group.add(mesh);
      return mesh;
    };
    add(this.mesh(mudModel(), this.paint));
    this.crowds = Array.from({ length: CROWDS }, (_, k) =>
      add(this.mesh(crowdModel(k)), this.small)
    );
    this.plate = add(this.mesh(plateModel()));
    this.plate.position.set(PRESS.x - MID.x, MID.y - PRESS.y, 0);
    this.jib = add(this.mesh(jibModel()));
    this.jib.position.set(
      CRANE.x - MID.x,
      MID.y - CRANE.y,
      LEVEL + CRANE.high - 14
    );
    this.truck = add(this.mesh(truckModel()));
    this.haul = add(this.mesh(haulModel()));
    this.folk = STADIUM_FOLK.map((one) => {
      const mesh = add(this.mesh(folkModel(one.look, ADULT, -1)), this.small);
      mesh.position.set(one.x - MID.x, MID.y - one.y, LEVEL);
      return mesh;
    });
    this.live();
  }

  override dispose() {
    super.dispose();
    this.paint.dispose();
  }

  protected override live() {
    const { time, show } = this;
    // Assis, ils se dandinent ; un gros choc, ils bondissent, rang par rang
    for (const [k, mesh] of this.crowds.entries()) {
      const beat = time * (2.1 + show.roar * 7) + k * 1.05;
      const jump = 0.35 + show.roar * 6.5;
      mesh.position.z = Math.abs(Math.sin(beat)) * jump;
    }
    // La presse descend d'un coup, remonte lentement
    const t = (time % 7) / 7;
    const down =
      t < 0.1 ? t / 0.1 : t < 0.35 ? 1 : Math.max(0, 1 - (t - 0.35) / 0.4);
    this.plate.position.z = LEVEL + 21 - 9 * down * down;
    this.jib.rotation.z = 2.4 + 0.9 * Math.sin(time * 0.17);
    const { truck } = show;
    for (const mesh of [this.truck, this.haul]) {
      mesh.position.set(truck.x - MID.x, MID.y - truck.y, truck.h);
      mesh.rotation.set(0, -truck.pitch, truck.turn);
    }
    this.truck.position.z +=
      truck.speed > 5 ? 0.35 * Math.abs(Math.sin(time * 19)) : 0;
    this.haul.visible = truck.loaded;
    for (const [k, mesh] of this.folk.entries()) {
      const beat = time * 1.5 + k * 1.9;
      const glance = Math.max(0, Math.sin(time * 0.23 + k * 2.3) - 0.72) * 2.4;
      mesh.rotation.set(
        0,
        Math.sin(beat * 0.5) * 0.03,
        STADIUM_FOLK[k].turn + glance
      );
      mesh.scale.z = 1 + 0.018 * Math.sin(beat);
    }
  }
}
