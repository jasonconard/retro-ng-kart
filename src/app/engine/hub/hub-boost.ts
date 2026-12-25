import {
  CanvasTexture,
  ClampToEdgeWrapping,
  InstancedMesh,
  Matrix4,
  MeshBasicMaterial,
  NearestFilter,
  PlaneGeometry,
  Quaternion,
  Scene,
  Vector3,
} from "three";

/**
 * The boost pads on the island's long empty roads (tools/hub/boost_pads.py,
 * island.json's boostPads): small square-ish pads laid flat in the road's axis, no
 * arrow (driven over either way), their rings pulsing. Driving onto one puts the kart
 * at once at its top speed, boosted (the races' bonus, whatever the engine class).
 * All of them one instanced mesh, drawn from afar (their heights from the island's
 * file: over every point of the ground under them), after the road.
 */

/** A pad: x, y (map px), its way (degrees, atan2(dy, dx)), the ground at its back and front ends (px) */
export type BoostPad = [number, number, number, number, number];

/** The pad's size (map px): along the road, across it (boost_pads.py) */
export const PAD_LENGTH = 40;
export const PAD_WIDTH = 28;
/** Its boost: the speed factor, its duration (ms): a trick's, shorter */
export const PAD_BOOST = { boost: 1.5, time: 700 };
/** Over the ground (world units): over the road's ribbon */
const LIFT = 2;
/** A perched pad: a kart within this of its height is on its roadway (px) */
const PAD_LEVEL = 14;
/** Drawn after the ground and the roads (their order), never hidden by them */
const RENDER_ORDER = 3;
/** Its pulse (a second's turns) and its depth (a share of its brightness) */
const PULSE = 2.5;
const PULSE_DEPTH = 0.2;
/** Its paint: the rim, the ground, the rings (pixel art, TEX px square) */
const RIM = "#ffd23a";
const BACKGROUND = "#c8401c";
const RING = "#ffe9a0";
const TEX = 16;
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
  /** Its height (px) */
  h?: number;
}

export class HubBoostPads {
  private readonly texture: CanvasTexture;
  private readonly material: MeshBasicMaterial;
  private readonly mesh: InstancedMesh | null = null;
  private pads: readonly BoostPad[] = [];
  /** The pad each kart is on (boosted once as it drives onto it), -1: none */
  private readonly on = new WeakMap<BoostKart, number>();

  constructor(
    private readonly scene: Scene,
    pads: readonly BoostPad[],
    /** Pads on roadways in the air (le Vaisseau alien): only the karts at their height */
    private readonly perched = false,
    /** The most pads it may ever hold (`lay`: the archipelago's track, built live) */
    room = pads.length
  ) {
    this.texture = HubBoostPads.padTexture();
    this.material = new MeshBasicMaterial({
      map: this.texture,
      polygonOffset: true,
      polygonOffsetFactor: -4,
      polygonOffsetUnits: -4,
    });
    if (room === 0) {
      return;
    }
    const geometry = new PlaneGeometry(PAD_WIDTH, PAD_LENGTH);
    const mesh = new InstancedMesh(geometry, this.material, room);
    mesh.renderOrder = RENDER_ORDER;
    this.mesh = mesh;
    this.lay(pads);
    scene.add(mesh);
  }

  /** Its pads laid anew (as many as it has room for) */
  lay(pads: readonly BoostPad[]) {
    const { mesh } = this;
    if (!mesh) {
      return;
    }
    this.pads = pads;
    mesh.count = Math.min(pads.length, mesh.instanceMatrix.count);
    const matrix = new Matrix4();
    const turn = new Quaternion();
    const tilt = new Quaternion();
    const zAxis = new Vector3(0, 0, 1);
    const xAxis = new Vector3(1, 0, 0);
    const one = new Vector3(1, 1, 1);
    const at = new Vector3();
    pads.slice(0, mesh.count).forEach(([x, y, deg, back, front], n) => {
      const way = (deg * Math.PI) / 180;
      // (the plane's +y turned to the pad's way: (dx, -dy))
      turn.setFromAxisAngle(zAxis, Math.atan2(-Math.cos(way), -Math.sin(way)));
      tilt.setFromAxisAngle(xAxis, Math.atan2(front - back, PAD_LENGTH));
      turn.multiply(tilt);
      at.set(x, -y, (back + front) / 2 + LIFT);
      mesh.setMatrixAt(n, matrix.compose(at, turn, one));
    });
    mesh.instanceMatrix.needsUpdate = true;
    mesh.computeBoundingSphere();
  }

  /** Drawn or not (la Station orbitale's: only with the station) */
  set shown(shown: boolean) {
    if (this.mesh) {
      this.mesh.visible = shown;
    }
  }

  /** A physics step: the pad the kart drives onto (null: none, or still the same one) */
  tick(kart: BoostKart): BoostPad | null {
    if (kart.airborne) {
      return null;
    }
    const n = this.pads.findIndex(
      (pad) =>
        onBoostPad(pad, kart.x, kart.y) &&
        (!this.perched || Math.abs((kart.h ?? 0) - pad[3]) <= PAD_LEVEL)
    );
    const entered = n >= 0 && n !== (this.on.get(kart) ?? -1);
    this.on.set(kart, n);
    return entered ? this.pads[n] : null;
  }

  /** Every frame: the pads pulse, dimmed by the hour (a share of their brightness) */
  render(now: number, light = 1) {
    const pulse =
      1 -
      PULSE_DEPTH * (0.5 + 0.5 * Math.sin((now / 1000) * PULSE * 2 * Math.PI));
    // (never darker than MIN_LIGHT: seen from afar, at night too)
    this.material.color.setScalar(Math.max(MIN_LIGHT, light) * pulse);
  }

  /** The pad's paint: a yellow rim, two rings round a bright centre, no arrow */
  static padTexture(): CanvasTexture {
    const canvas = document.createElement("canvas");
    canvas.width = TEX;
    canvas.height = TEX;
    const ctx = canvas.getContext("2d");
    if (ctx) {
      ctx.fillStyle = RIM;
      ctx.fillRect(0, 0, TEX, TEX);
      ctx.fillStyle = BACKGROUND;
      ctx.fillRect(1, 1, TEX - 2, TEX - 2);
      // (square rings, every other px band from the edge in)
      for (const [inset, color] of [
        [3, RING],
        [4, BACKGROUND],
        [6, RING],
        [7, RIM],
      ] as const) {
        ctx.fillStyle = color;
        ctx.fillRect(inset, inset, TEX - 2 * inset, TEX - 2 * inset);
      }
    }
    const texture = new CanvasTexture(canvas);
    texture.magFilter = NearestFilter;
    texture.minFilter = NearestFilter;
    texture.wrapS = ClampToEdgeWrapping;
    texture.wrapT = ClampToEdgeWrapping;
    return texture;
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
