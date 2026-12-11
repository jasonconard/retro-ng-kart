import {
  CanvasTexture,
  InstancedMesh,
  Matrix4,
  MeshBasicMaterial,
  PlaneGeometry,
  Quaternion,
  Scene,
  Vector3,
} from "three";
import { Belts, PERIOD } from "../world/belts";

/**
 * The boost pads on the island's long empty roads (tools/hub/boost_pads.py,
 * island.json's boostPads): the races' boost belt (its chevrons running its way,
 * world/belts.ts) laid flat in the road's axis. Driving onto one gives a short boost
 * (the races' bonus, whatever the engine class), either way. All of them one
 * instanced mesh, drawn from afar (their heights from the island's file).
 */

/** A pad: x, y (map px), its way (degrees, atan2(dy, dx)), the ground at its back and front ends (px) */
export type BoostPad = [number, number, number, number, number];

/** The pad's size (map px): along the road, across it (boost_pads.py) */
export const PAD_LENGTH = 128;
export const PAD_WIDTH = 44;
/** Its boost: the speed factor, its duration (ms): a trick's, shorter */
export const PAD_BOOST = { boost: 1.5, time: 700 };
/** Over the ground (world units): over the road's ribbon */
const LIFT = 1.2;
/** The chevrons' speed (map px per second): faster than a belt's */
const SPEED = 120;
/** The pad's paint under the chevrons */
const BACKGROUND = "#c8401c";
/** Their glow at night: never darker than this share */
const MIN_LIGHT = 0.75;

/** Is (x, y) (map px) on the pad */
export function onBoostPad(pad: BoostPad, x: number, y: number): boolean {
  const way = (pad[2] * Math.PI) / 180;
  const ux = Math.cos(way);
  const uy = Math.sin(way);
  const dx = x - pad[0];
  const dy = y - pad[1];
  return (
    Math.abs(dx * ux + dy * uy) <= PAD_LENGTH / 2 &&
    Math.abs(-dx * uy + dy * ux) <= PAD_WIDTH / 2
  );
}

/** What a pad needs of the kart */
export interface BoostKart {
  x: number;
  y: number;
  airborne: boolean;
}

export class HubBoostPads {
  private readonly texture: CanvasTexture;
  private readonly material: MeshBasicMaterial;
  private readonly mesh: InstancedMesh | null = null;
  /** The pad the kart is on (boosted once as it drives onto it), -1: none */
  private on = -1;

  constructor(
    private readonly scene: Scene,
    private readonly pads: BoostPad[]
  ) {
    this.texture = Belts.arrowTexture(BACKGROUND);
    this.material = new MeshBasicMaterial({
      map: this.texture,
      polygonOffset: true,
      polygonOffsetFactor: -2,
      polygonOffsetUnits: -2,
    });
    if (pads.length === 0) {
      return;
    }
    const geometry = new PlaneGeometry(PAD_WIDTH, PAD_LENGTH);
    // (its chevrons along it: one each PERIOD px)
    const uv = geometry.getAttribute("uv");
    for (let n = 0; n < uv.count; n++) {
      uv.setY(n, (uv.getY(n) * PAD_LENGTH) / PERIOD);
    }
    const mesh = new InstancedMesh(geometry, this.material, pads.length);
    const matrix = new Matrix4();
    const turn = new Quaternion();
    const tilt = new Quaternion();
    const zAxis = new Vector3(0, 0, 1);
    const xAxis = new Vector3(1, 0, 0);
    const one = new Vector3(1, 1, 1);
    const at = new Vector3();
    pads.forEach(([x, y, deg, back, front], n) => {
      const way = (deg * Math.PI) / 180;
      // (the plane's +y, its chevrons' way, turned to the pad's way: (dx, -dy))
      turn.setFromAxisAngle(zAxis, Math.atan2(-Math.cos(way), -Math.sin(way)));
      tilt.setFromAxisAngle(xAxis, Math.atan2(front - back, PAD_LENGTH));
      turn.multiply(tilt);
      at.set(x, -y, (back + front) / 2 + LIFT);
      mesh.setMatrixAt(n, matrix.compose(at, turn, one));
    });
    mesh.instanceMatrix.needsUpdate = true;
    mesh.computeBoundingSphere();
    this.mesh = mesh;
    scene.add(mesh);
  }

  /** A physics step: the pad the kart drives onto (null: none, or still the same one) */
  tick(kart: BoostKart): BoostPad | null {
    if (kart.airborne) {
      return null;
    }
    const n = this.pads.findIndex((pad) => onBoostPad(pad, kart.x, kart.y));
    const entered = n >= 0 && n !== this.on;
    this.on = n;
    return entered ? this.pads[n] : null;
  }

  /** Every frame: the chevrons run, dimmed by the hour (a share of their brightness) */
  render(now: number, light = 1) {
    this.texture.offset.y = -((((now / 1000) * SPEED) / PERIOD) % 1);
    // (never darker than MIN_LIGHT: seen from afar, at night too)
    this.material.color.setScalar(Math.max(MIN_LIGHT, light));
  }

  dispose() {
    if (this.mesh) {
      this.scene.remove(this.mesh);
      this.mesh.geometry.dispose();
      this.mesh.dispose();
    }
    this.material.dispose();
    this.texture.dispose();
  }
}
