import {
  BufferAttribute,
  BufferGeometry,
  DoubleSide,
  Group,
  Mesh,
  MeshBasicMaterial,
  Vector3,
} from "three";

/** The weather's wind (0..1) from which the wisps show */
export const WISP_WIND = 0.3;
/** Points along a wisp's trail */
const POINTS = 22;
/** A wisp's life (s), the time between two of its trail's points (s) */
const LIFE = 4.2;
const TRAIL_STEP = 0.045;
/** Its speed along the wind (px/s), its loop's radius (px), half its width (px) */
const SPEED = 70;
const LOOP_RADIUS = 14;
const HALF_WIDTH = 1.6;
/** Its loop: when in its life (s), how long (s) */
const LOOP_START = 1.3;
const LOOP_TIME = 1.1;
/** Where it starts around the camera (px): how far, how high over its ground */
const NEAR = 60;
const FAR = 220;
const LOW = 25;
const HIGH = 90;
/** The time between two wisps (s) at the least wind, at the most */
const GAP_CALM = 4.5;
const GAP_WINDY = 1.4;

/** How many wisps at most for a profile's particles share (0: none) */
export function wispCount(particles: number): number {
  return particles > 0 ? Math.round(1 + particles * 4) : 0;
}

interface Wisp {
  mesh: Mesh;
  material: MeshBasicMaterial;
  positions: Float32Array;
  /** Age (s; < 0: free) */
  age: number;
  x: number;
  y: number;
  z: number;
  /** Its way (the wind's, unit) */
  dx: number;
  dy: number;
  /** Its sway's phase, its loop's way (1: up and over, -1: down and under) */
  phase: number;
  turn: number;
}

/**
 * The wind's white wisps in the sky, Wind Waker-like: now and then, when the weather
 * is windy, a few thin ribbons around the camera ride the wind, curl into a loop,
 * then fade. Each a small strip (POINTS × 2 vertices) moved on the CPU from its age
 * alone (no history): a handful of draws, no shader of its own.
 */
export class HubWindWisps {
  readonly group = new Group();
  private readonly wisps: Wisp[] = [];
  private wait = 1;
  private readonly head = new Vector3();
  private readonly prev = new Vector3();
  private readonly next = new Vector3();

  constructor(count: number) {
    this.group.name = "wind-wisps";
    for (let i = 0; i < count; i++) {
      const positions = new Float32Array(POINTS * 2 * 3);
      const geometry = new BufferGeometry();
      geometry.setAttribute("position", new BufferAttribute(positions, 3));
      const index: number[] = [];
      for (let k = 0; k < POINTS - 1; k++) {
        const a = k * 2;
        index.push(a, a + 1, a + 2, a + 1, a + 3, a + 2);
      }
      geometry.setIndex(index);
      const material = new MeshBasicMaterial({
        color: 0xff_ff_ff,
        transparent: true,
        opacity: 0,
        depthWrite: false,
        side: DoubleSide,
        fog: true,
      });
      const mesh = new Mesh(geometry, material);
      mesh.frustumCulled = false;
      // (shown empty on the first frame: compiled at the start, not on the first wisp)
      mesh.visible = true;
      this.group.add(mesh);
      this.wisps.push({
        mesh,
        material,
        positions,
        age: -1,
        x: 0,
        y: 0,
        z: 0,
        dx: 1,
        dy: 0,
        phase: 0,
        turn: 1,
      });
    }
  }

  /** The wisps flying now */
  get active(): number {
    return this.wisps.filter((wisp) => wisp.age >= 0).length;
  }

  /**
   * Each frame: the weather's wind (0..1), the island's wind's way (rad), the camera
   * and the ground under it, where it looks (rad); a new wisp now and then, in
   * sight, while it is windy
   */
  update(
    dt: number,
    weatherWind: number,
    windAngle: number,
    camera: Vector3,
    ground: number,
    view = Math.random() * Math.PI * 2
  ) {
    const windy = weatherWind >= WISP_WIND;
    if (windy) {
      this.wait -= dt;
      if (this.wait <= 0) {
        const t = Math.min(1, (weatherWind - WISP_WIND) / (1 - WISP_WIND));
        this.wait =
          (GAP_CALM + (GAP_WINDY - GAP_CALM) * t) * (0.6 + Math.random() * 0.8);
        this.spawn(windAngle, camera, ground, view);
      }
    }
    for (const wisp of this.wisps) {
      if (wisp.age < 0) {
        wisp.mesh.visible = false;
        continue;
      }
      wisp.age += dt;
      if (wisp.age >= LIFE) {
        wisp.age = -1;
        wisp.mesh.visible = false;
        continue;
      }
      this.shape(wisp, camera);
    }
  }

  private spawn(
    windAngle: number,
    camera: Vector3,
    ground: number,
    view: number
  ) {
    const wisp = this.wisps.find((one) => one.age < 0);
    if (!wisp) {
      return;
    }
    // (in sight: ahead of the camera, ±60°)
    const around = view + (Math.random() - 0.5) * (Math.PI / 1.5);
    const far = NEAR + Math.random() * (FAR - NEAR);
    // (a little across the wind, so that each wisp keeps its own way)
    const angle = windAngle + (Math.random() - 0.5) * 0.5;
    wisp.dx = Math.cos(angle);
    wisp.dy = Math.sin(angle);
    // (started upwind of its spot: it crosses the view)
    wisp.x = camera.x + Math.cos(around) * far - wisp.dx * SPEED * 1.5;
    wisp.y = camera.y + Math.sin(around) * far - wisp.dy * SPEED * 1.5;
    wisp.z =
      Math.max(ground, camera.z - 30) + LOW + Math.random() * (HIGH - LOW);
    wisp.phase = Math.random() * Math.PI * 2;
    wisp.turn = Math.random() < 0.7 ? 1 : -1;
    wisp.age = 0;
    wisp.mesh.visible = true;
  }

  /** Where a wisp's head is at this age: along the wind, swaying, one loop */
  private at(wisp: Wisp, age: number, out: Vector3): Vector3 {
    const s = Math.max(0, age);
    let along = SPEED * s;
    let up = Math.sin(s * 1.7 + wisp.phase) * 3;
    const side = Math.sin(s * 1.1 + wisp.phase * 1.3) * 6;
    const inLoop = s - LOOP_START;
    if (inLoop > 0) {
      const loop = Math.min(inLoop, LOOP_TIME);
      const theta = (loop / LOOP_TIME) * Math.PI * 2;
      // (a loop-de-loop: back over itself while it goes on)
      along += LOOP_RADIUS * Math.sin(theta) * 2.4 - SPEED * loop * 0.55;
      up += wisp.turn * LOOP_RADIUS * (1 - Math.cos(theta));
    }
    return out.set(
      wisp.x + wisp.dx * along - wisp.dy * side,
      wisp.y + wisp.dy * along + wisp.dx * side,
      wisp.z + up
    );
  }

  /** Lays a wisp's strip: its trail behind its head, facing the camera, tapered */
  private shape(wisp: Wisp, camera: Vector3) {
    const positions = wisp.positions;
    const head = this.head;
    const prev = this.prev;
    const next = this.next;
    for (let k = 0; k < POINTS; k++) {
      const age = wisp.age - k * TRAIL_STEP;
      this.at(wisp, age, head);
      // (its tangent along the trail, its side: across it and the view)
      this.at(wisp, age + TRAIL_STEP, next);
      next.sub(this.at(wisp, age - TRAIL_STEP, prev));
      prev.copy(head).sub(camera);
      next.cross(prev);
      const length = next.length() || 1;
      // (thin at both ends, the tail thinner)
      const u = k / (POINTS - 1);
      const width =
        HALF_WIDTH * Math.sin(Math.PI * Math.sqrt(u)) * (1 - u * 0.4);
      next.multiplyScalar(width / length);
      const index = k * 6;
      positions[index] = head.x + next.x;
      positions[index + 1] = head.y + next.y;
      positions[index + 2] = head.z + next.z;
      positions[index + 3] = head.x - next.x;
      positions[index + 4] = head.y - next.y;
      positions[index + 5] = head.z - next.z;
    }
    (
      wisp.mesh.geometry.getAttribute("position") as BufferAttribute
    ).needsUpdate = true;
    // (in quickly, out slowly: it fades after its loop)
    const life = wisp.age / LIFE;
    wisp.material.opacity =
      0.85 * Math.min(1, wisp.age / 0.3) * Math.min(1, (1 - life) / 0.35);
  }

  dispose() {
    for (const wisp of this.wisps) {
      wisp.mesh.geometry.dispose();
      wisp.material.dispose();
    }
    this.group.removeFromParent();
  }
}
