import type { Mesh, Scene } from "three";
import { type Glow, ShoreView } from "../eastcoast/shore-view";
import {
  EDGE,
  GEODES,
  MID,
  RIDGE,
  RINGS,
  SCOPE,
  SCOPES,
  SUN,
  groundAt,
  ringTurn,
} from "./observatory-layout";
import {
  TINTS,
  dialModel,
  edgeModel,
  geodesModel,
  railsModel,
  rampsModel,
  ridgeModel,
  ringModel,
  scopeBaseModel,
  scopeHeadModel,
  sunModel,
  watchersModel,
} from "./observatory-models";

/**
 * L'observatoire dessiné. Ce qui bouge : les trois anneaux avec leurs planètes (à l'heure
 * d'Observatory, la même que pour les roues), le soleil, les trois télescopes. La nuit, les
 * cristaux ont leur halo, et la crête se voit de loin.
 */
export function observatoryGlows(): Glow[] {
  const glow = (
    x: number,
    y: number,
    z: number,
    size: number,
    color: string,
    beacon?: number
  ): Glow => ({ x, y, z, size, color, beat: "lave", beacon });
  return [
    glow(MID.x, MID.y, SUN.z, 210, "#ffb347", 0.02),
    ...RIDGE.map(({ x, y, tall, tint }, k) =>
      glow(
        x,
        y,
        groundAt(x, y) + tall * 0.55,
        tall * 1.5,
        TINTS[tint][0],
        k % 3 === 0 ? 0.012 : undefined
      )
    ),
    ...EDGE.map(({ x, y, tall, tint }) =>
      glow(x, y, groundAt(x, y) + tall * 0.5, tall * 1.7, TINTS[tint][0])
    ),
    ...GEODES.map(({ x, y, r, way }) =>
      glow(
        x + Math.cos(way) * r * 1.2,
        y + Math.sin(way) * r * 1.2,
        groundAt(x, y) + 8,
        34,
        "#ffd07a"
      )
    ),
  ];
}

export class ObservatoryView extends ShoreView {
  private readonly rings: { mesh: Mesh; k: number }[] = [];
  private readonly heads: { mesh: Mesh; k: number }[] = [];
  private readonly suns: Mesh[] = [];

  constructor(
    scene: Scene,
    farScene: Scene,
    reach: number,
    private readonly clock: { time: number }
  ) {
    super(scene, farScene, reach, {
      name: "observatoire",
      ...MID,
      span: 560,
      detail: 1500,
      near: [
        dialModel(),
        rampsModel(),
        railsModel(),
        scopeBaseModel(),
        geodesModel(),
        ridgeModel(),
      ],
      small: [edgeModel(), watchersModel()],
      far: [
        dialModel(true),
        rampsModel(true),
        railsModel(true),
        scopeBaseModel(true),
        geodesModel(true),
        ridgeModel(true),
      ],
      glows: observatoryGlows(),
      plumes: [],
    });
    for (const [group, far] of [
      [this.near, false],
      [this.far, true],
    ] as const) {
      for (const k of RINGS.keys()) {
        const mesh = this.mesh(ringModel(k, far));
        group.add(mesh);
        this.rings.push({ mesh, k });
      }
      const head = scopeHeadModel(far);
      for (const [k, { x, y }] of SCOPES.entries()) {
        const mesh = this.mesh(head);
        mesh.position.set(x - MID.x, MID.y - y, groundAt(x, y) + SCOPE.pivot);
        group.add(mesh);
        this.heads.push({ mesh, k });
      }
      const sun = this.mesh(sunModel(far));
      sun.position.z = SUN.z;
      group.add(sun);
      this.suns.push(sun);
    }
    this.live();
  }

  protected override live() {
    const { time } = this.clock;
    // (la carte a son y vers le sud : ses angles tournent à l'envers du dessin)
    for (const { mesh, k } of this.rings) {
      mesh.rotation.z = -ringTurn(RINGS[k], time);
    }
    for (const { mesh, k } of this.heads) {
      const { from, lap } = SCOPES[k];
      mesh.rotation.z = -(from + (time / lap) * Math.PI * 2);
    }
    for (const sun of this.suns) {
      sun.rotation.z = time * 0.12;
      sun.position.z = SUN.z + Math.sin(time * 0.6) * 1.2;
    }
  }
}
