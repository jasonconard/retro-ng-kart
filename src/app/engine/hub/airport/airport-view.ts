import { Group, type Mesh, type Scene } from "three";
import { type Glow, ShoreView } from "../eastcoast/shore-view";
import { tinyMaterial } from "../tiny/tiny-village-view";
import { TALKERS, TRAVELLERS } from "./airport-folk";
import {
  CLOCK,
  HALL,
  HANGAR,
  LEVEL,
  MID,
  PLANES,
  type ParkedPlane,
  TOWER,
  WINDSOCK,
  hallAt,
} from "./airport-layout";
import {
  RUNWAY_LAMPS,
  detailModel,
  folkModel,
  hallModel,
  handModel,
  hangarModel,
  marksModel,
  radarModel,
  rimSpots,
  sockModel,
  towerModel,
  vehiclesModel,
} from "./airport-models";
import { planeModel, propModel, propSpots } from "./plane-models";

/** La nuit : les néons, les balises de la piste et des voies, le feu de la tour */
export function airportGlows(): Glow[] {
  const glow = (
    x: number,
    y: number,
    z: number,
    size: number,
    color: string,
    beat: Glow["beat"] = "lave",
    beacon?: number
  ): Glow => ({ x, y, z: LEVEL + z, size, color, beat, beacon });
  const hall = [-330, -250, -170, -90, 90, 170, 250, 330].flatMap((v) => {
    const { x, half } = hallAt(v);
    return [
      glow(x + half + 3, HALL.y - v, 24, 60, "#ff6fa8"),
      glow(x - half - 3, HALL.y - v, 24, 60, "#5fe6ea"),
    ];
  });
  return [
    ...hall,
    glow(CLOCK.x + 9, CLOCK.y, CLOCK.z, 74, "#ffe6ad", "lave", 0.014),
    glow(CLOCK.x - 9, CLOCK.y, CLOCK.z, 74, "#ffe6ad"),
    glow(TOWER.x, TOWER.y, 130, 90, "#8fe9ee", "lave", 0.012),
    glow(TOWER.x, TOWER.y, 173, 34, "#ff4338", { every: 1.6, from: 0 }, 0.014),
    ...RUNWAY_LAMPS.map(([x, y]) => glow(x, y, 4, 15, "#fff3cf")),
    ...rimSpots(176, 9).map(([x, y]) => glow(x, y, 6, 14, "#ff9a5c")),
    glow(HANGAR.x1, HANGAR.y, 44, 70, "#ffc678"),
    glow(HANGAR.x0, HANGAR.y, 44, 70, "#ffc678"),
  ];
}

export class AirportView extends ShoreView {
  /** L'heure du jeu (0..24), avant `render` */
  hour = 12;
  private readonly hands: { mesh: Mesh; turns: number; side: number }[] = [];
  private readonly paint = tinyMaterial();
  private readonly radar: Mesh;
  private readonly sock: Mesh;
  private readonly folk: { mesh: Mesh; turn: number }[] = [];

  constructor(scene: Scene, farScene: Scene, reach: number) {
    super(scene, farScene, reach, {
      name: "aeroport",
      ...MID,
      span: 1120,
      detail: 1700,
      near: [hallModel(), towerModel(), hangarModel()],
      small: [detailModel(), vehiclesModel()],
      far: [hallModel(true), towerModel(true), hangarModel(true)],
      glows: airportGlows(),
      plumes: [],
    });
    // (la route passe devant ce qui la touche presque : la peinture, devant elle)
    this.paint.polygonOffset = true;
    this.paint.polygonOffsetFactor = -3;
    this.paint.polygonOffsetUnits = -8;
    this.near.add(this.mesh(marksModel(), this.paint));
    const hands = [
      { model: handModel(CLOCK.r * 0.56, 1.5), turns: 1 / 12 },
      { model: handModel(CLOCK.r * 0.84, 1), turns: 1 },
    ];
    for (const side of [-1, 1]) {
      for (const [k, { model, turns }] of hands.entries()) {
        const mesh = this.mesh(model);
        mesh.position.set(
          CLOCK.x - MID.x + side * (CLOCK.deep + 1.1 + k * 0.5),
          MID.y - CLOCK.y,
          LEVEL + CLOCK.z
        );
        this.near.add(mesh);
        this.hands.push({ mesh, turns, side });
      }
    }
    this.radar = this.mesh(radarModel());
    this.radar.position.set(TOWER.x - MID.x, MID.y - TOWER.y, LEVEL + 145);
    this.near.add(this.radar);
    this.sock = this.mesh(sockModel());
    this.sock.position.set(WINDSOCK.x - MID.x, MID.y - WINDSOCK.y, LEVEL + 29);
    this.near.add(this.sock);
    for (const plane of PLANES) {
      this.near.add(this.plane(plane, false));
      this.far.add(this.plane(plane, true));
    }
    for (const [k, one] of [...TALKERS, ...TRAVELLERS].entries()) {
      const bag = k < TALKERS.length || k % 3 === 2 ? -1 : k;
      const mesh = this.mesh(folkModel(one.look, one.size, bag));
      mesh.position.set(one.x - MID.x, MID.y - one.y, LEVEL);
      this.small.add(mesh);
      this.folk.push({ mesh, turn: one.turn });
    }
    this.live();
  }

  private plane(plane: ParkedPlane, far: boolean): Group {
    const group = new Group();
    group.position.set(plane.x - MID.x, MID.y - plane.y, LEVEL);
    group.rotation.z = plane.turn;
    group.add(this.mesh(planeModel(plane, far)));
    const spots = far ? [] : propSpots(plane.kind);
    if (spots.length > 0) {
      const model = propModel(plane.kind);
      for (const [k, spot] of spots.entries()) {
        const prop = this.mesh(model);
        prop.position.set(...spot);
        prop.rotation.y = k * 0.7;
        group.add(prop);
      }
    }
    return group;
  }

  override dispose() {
    super.dispose();
    this.paint.dispose();
  }

  protected override live() {
    const { time } = this;
    for (const { mesh, turns, side } of this.hands) {
      // (chaque cadran se lit de son côté : l'aiguille y tourne dans le bon sens)
      mesh.rotation.x = -side * this.hour * turns * Math.PI * 2;
    }
    this.radar.rotation.z = time * 0.9;
    this.sock.rotation.set(
      0,
      0.22 + 0.1 * Math.sin(time * 1.7),
      -0.4 + 0.16 * Math.sin(time * 0.6)
    );
    // Ils attendent : un poids d'une jambe sur l'autre, un regard vers l'horloge
    for (const [k, { mesh, turn }] of this.folk.entries()) {
      const beat = time * 1.5 + k * 1.9;
      const glance = Math.max(0, Math.sin(time * 0.23 + k * 2.3) - 0.72) * 2.4;
      mesh.rotation.set(0, Math.sin(beat * 0.5) * 0.03, turn + glance);
      mesh.scale.z = 1 + 0.018 * Math.sin(beat);
    }
  }
}
