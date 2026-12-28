import {
  type Group,
  type InstancedMesh,
  Matrix4,
  type Mesh,
  type MeshBasicMaterial,
  type Object3D,
  Vector3,
} from "three";
import { airMaterial, airMesh } from "../progression/draft-view";
import { RAIL_TOP } from "./coaster";
import type { Coaster } from "./coaster";
import {
  FALLS,
  dropModel,
  foamModel,
  ringModel,
  sledModel,
} from "./coaster-models";
import {
  LEAN,
  RAIL_RINGS,
  STATION,
  besideRail,
  onRail,
  railPose,
} from "./coaster-track";
import { KERMESSE } from "./kermesse-layout";

/**
 * Ce qui bouge sur le Grand Tour : le chariot (à quai, ou sous le kart), les anneaux qui
 * restent à prendre, le rideau d'eau. Rien d'alloué par image.
 */
/** Les anneaux se voient jusque-là devant (px de voie) */
const AHEAD = 520;
/** Une goutte : le temps de tomber (s) */
const DROP_TIME = 1.7;

export class CoasterView {
  private readonly rings: InstancedMesh;
  private readonly drops: InstancedMesh;
  private readonly foam: InstancedMesh;
  private readonly sled: Mesh;
  readonly air: MeshBasicMaterial = airMaterial();
  private readonly pose = railPose();
  private readonly ax = new Vector3();
  private readonly ay = new Vector3();
  private readonly az = new Vector3();
  private readonly at = new Matrix4();
  private readonly spots = RAIL_RINGS.map((ring) => {
    const pose = onRail(ring.s, railPose());
    return { ...ring, pose, ...besideRail(pose, ring.side * LEAN, 5.5) };
  });

  constructor(
    group: Group,
    small: Object3D,
    mesh: (geometry: Mesh["geometry"]) => Mesh,
    private readonly coaster: Coaster | null
  ) {
    this.sled = mesh(sledModel());
    this.sled.matrixAutoUpdate = false;
    group.add(this.sled);
    this.rings = airMesh(
      ringModel(),
      this.air,
      RAIL_RINGS.length,
      "grand-tour-anneaux"
    );
    this.drops = airMesh(
      dropModel(),
      this.air,
      FALLS.drops.length,
      "grand-tour-rideau"
    );
    this.foam = airMesh(
      foamModel(),
      this.air,
      FALLS.foam.length,
      "grand-tour-ecume"
    );
    this.rings.renderOrder = 6;
    this.drops.renderOrder = 3;
    this.foam.renderOrder = 3;
    group.add(this.rings);
    small.add(this.drops, this.foam);
  }

  dispose() {
    for (const one of [this.rings, this.drops, this.foam]) {
      one.geometry.dispose();
      one.dispose();
    }
    this.air.dispose();
  }

  render(time: number, close: boolean) {
    if (!close) {
      return;
    }
    const { coaster } = this;
    const riding = coaster?.phase === "riding";
    const s = riding ? coaster.s : 0;
    if (riding) {
      onRail(s, this.pose);
    } else {
      Object.assign(this.pose, STATION);
    }
    const off = riding ? coaster.lean * LEAN : 0;
    const roll = this.pose.bank + (riding ? coaster.lean * 0.3 : 0);
    const spot = besideRail(this.pose, off, RAIL_TOP - 0.9);
    this.place(this.sled.matrix, spot, this.pose.way, this.pose.slope, roll, 1);
    this.sled.matrixWorldNeedsUpdate = true;
    this.rings.visible = riding;
    if (riding) {
      const beat = 1 + 0.06 * Math.sin(time * 5);
      for (let k = 0; k < this.spots.length; k++) {
        const one = this.spots[k];
        const gap = one.s - s;
        const shown = gap > -10 && gap < AHEAD && !coaster.taken.has(k);
        const size = shown ? beat * Math.min(1, (AHEAD - gap) / 90) : 0;
        const { pose } = one;
        this.place(this.at, one, pose.way, pose.slope, pose.bank, size);
        this.rings.setMatrixAt(k, this.at);
      }
      this.rings.instanceMatrix.needsUpdate = true;
    }
    this.fall(time);
  }

  private fall(time: number) {
    for (let k = 0; k < FALLS.drops.length; k++) {
      const one = FALLS.drops[k];
      const t = (time / DROP_TIME + one.from) % 1;
      const drop = (FALLS.top - FALLS.foot) * t * (0.35 + 0.65 * t);
      const long = 0.7 + 0.8 * t;
      this.at.makeScale(1, 1, long);
      this.at.setPosition(
        one.x - KERMESSE.x,
        KERMESSE.y - one.y,
        FALLS.top - drop
      );
      this.drops.setMatrixAt(k, this.at);
    }
    this.drops.instanceMatrix.needsUpdate = true;
    for (let k = 0; k < FALLS.foam.length; k++) {
      const one = FALLS.foam[k];
      const t = (time * 0.8 + one.from) % 1;
      const size = one.size * Math.sin(Math.PI * t);
      this.at.makeScale(size, size, size);
      this.at.setPosition(
        one.x - KERMESSE.x,
        KERMESSE.y - one.y,
        FALLS.foot + 1 + 4 * t
      );
      this.foam.setMatrixAt(k, this.at);
    }
    this.foam.instanceMatrix.needsUpdate = true;
  }

  /** Un repère du monde posé sur la voie : x devant, y à gauche, z vers le haut */
  private place(
    out: Matrix4,
    at: { x: number; y: number; h: number },
    way: number,
    slope: number,
    bank: number,
    size: number
  ) {
    const { ax, ay, az } = this;
    const [s, c] = [Math.sin(way), Math.cos(way)];
    const flat = Math.cos(slope);
    ax.set(s * flat, -c * flat, Math.sin(slope));
    // (sa gauche sur la carte : (cos, -sin) ; dans le monde : (cos, sin))
    ay.set(c, s, 0);
    az.crossVectors(ax, ay);
    const [cb, sb] = [Math.cos(bank), Math.sin(bank)];
    const [yx, yy, yz] = [ay.x, ay.y, ay.z];
    ay.set(yx * cb + az.x * sb, yy * cb + az.y * sb, yz * cb + az.z * sb);
    az.set(az.x * cb - yx * sb, az.y * cb - yy * sb, az.z * cb - yz * sb);
    out.makeBasis(
      ax.multiplyScalar(size),
      ay.multiplyScalar(size),
      az.multiplyScalar(size)
    );
    out.setPosition(at.x - KERMESSE.x, KERMESSE.y - at.y, at.h);
  }
}
