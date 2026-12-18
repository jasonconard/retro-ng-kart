import {
  BufferGeometry,
  CircleGeometry,
  Color,
  ConeGeometry,
  DataTexture,
  DodecahedronGeometry,
  DoubleSide,
  Group,
  InstancedMesh,
  Material,
  Matrix4,
  Mesh,
  MeshBasicMaterial,
  MeshToonMaterial,
  NearestFilter,
  OctahedronGeometry,
  Quaternion,
  RingGeometry,
  Scene,
  Vector3,
} from "three";
import {
  BODY_RADIUS,
  HOLE_RADIUS,
  SEGMENTS,
  SandSerpent,
  SerpentPart,
} from "./sand-serpent";

/**
 * The Sand Serpent drawn (sand-serpent.ts tells where it is): low poly, in the island's
 * toon style (two light steps, as the karts' and pilots' cel shading), one new model:
 *
 * - its body, SEGMENTS rounded plates (one instanced mesh, their colours banded sand
 *   and rust, tapering to the tail) following its way, a spike on each (another);
 * - its head (a skull, an upper and a lower jaw that opens as it leaps, teeth, two
 *   glowing eyes) turned along its way;
 * - the warning zones on the ground: where it comes out (red, filling up as it comes),
 *   where it dives back (yellow);
 * - the rocks it throws (one instanced mesh).
 *
 * About 800 triangles, 7 draws; everything made at the fight's start (compiled with
 * the race's objects, hub.service.ts raceAdded), nothing made afterwards: the hidden
 * parts are moved under the ground or made transparent, never added or removed.
 */

/** The rocks drawn at most at once */
const ROCKS_MAX = 24;
const ROCK_SIZE = 2.6;
/** Under the ground: out of sight (px) */
const HIDDEN = -60;
const SAND = new Color("#d9a85b");
const RUST = new Color("#a4552d");
const BELLY = new Color("#f1d39a");
const SPIKE = "#5b2f1c";
const ROCK = "#8a6440";
const EXIT_COLOR = "#ff4a1f";
const DIVE_COLOR = "#ffd23d";
/** The head's size (px) */
const HEAD = 9;

let RAMP: DataTexture | null = null;

/** The toon ramp: two light steps (the karts' cloth ramp, kart3d.ts) */
function ramp(): DataTexture {
  if (!RAMP) {
    const levels = [120, 255];
    RAMP = new DataTexture(
      new Uint8Array(levels.flatMap((v) => [v, v, v, 255])),
      levels.length,
      1
    );
    RAMP.minFilter = RAMP.magFilter = NearestFilter;
    RAMP.needsUpdate = true;
  }
  return RAMP;
}

function toon(color: string | Color): MeshToonMaterial {
  return new MeshToonMaterial({ color, gradientMap: ramp() });
}

/** A warning zone: a ring and its fill, flat on the ground */
function zone(color: string): { group: Group; fill: Mesh; ring: Mesh } {
  const group = new Group();
  const fill = new Mesh(
    new CircleGeometry(1, 28),
    new MeshBasicMaterial({
      color,
      transparent: true,
      opacity: 0,
      depthWrite: false,
      side: DoubleSide,
    })
  );
  const ring = new Mesh(
    new RingGeometry(0.86, 1, 28),
    new MeshBasicMaterial({
      color,
      transparent: true,
      opacity: 0,
      depthWrite: false,
      side: DoubleSide,
    })
  );
  group.add(fill, ring);
  group.scale.setScalar(HOLE_RADIUS);
  group.renderOrder = 2;
  return { group, fill, ring };
}

export class SerpentView {
  readonly root = new Group();
  private readonly body: InstancedMesh;
  private readonly spikes: InstancedMesh;
  private readonly rocks: InstancedMesh;
  private readonly head = new Group();
  private readonly jaw = new Group();
  private readonly exit = zone(EXIT_COLOR);
  private readonly dive = zone(DIVE_COLOR);
  private readonly parts: SerpentPart[] = Array.from(
    { length: SEGMENTS },
    () => ({ x: 0, y: 0, z: HIDDEN, out: false })
  );
  private readonly matrix = new Matrix4();
  private readonly quaternion = new Quaternion();
  private readonly position = new Vector3();
  private readonly scale = new Vector3();
  private readonly way = new Vector3();
  private static readonly FORWARD = new Vector3(1, 0, 0);
  private static readonly UP = new Vector3(0, 0, 1);
  private readonly geometries: BufferGeometry[] = [];
  private readonly materials: Material[] = [];

  constructor(
    scene: Scene,
    private readonly serpent: SandSerpent,
    private readonly heightAt: (x: number, y: number) => number
  ) {
    const plate = new DodecahedronGeometry(1, 0);
    const spike = new ConeGeometry(0.5, 1.6, 4);
    spike.translate(0, 0.8, 0);
    // (up the world's z)
    spike.rotateX(Math.PI / 2);
    const rock = new DodecahedronGeometry(ROCK_SIZE, 0);
    const bodyMaterial = toon("#ffffff");
    this.body = new InstancedMesh(plate, bodyMaterial, SEGMENTS);
    for (let i = 0; i < SEGMENTS; i++) {
      this.body.setColorAt(i, [SAND, RUST, BELLY][i % 3]);
    }
    const spikeMaterial = toon(SPIKE);
    this.spikes = new InstancedMesh(spike, spikeMaterial, SEGMENTS);
    const rockMaterial = toon(ROCK);
    this.rocks = new InstancedMesh(rock, rockMaterial, ROCKS_MAX);
    for (const mesh of [this.body, this.spikes, this.rocks]) {
      mesh.frustumCulled = false;
      mesh.castShadow = true;
    }
    // The head along +x, its top +z: a skull, the upper jaw, the lower one (hinged
    // at its back), teeth, eyes
    const skull = new DodecahedronGeometry(1, 0);
    skull.scale(1.1 * HEAD, 0.85 * HEAD, 0.7 * HEAD);
    const snout = new ConeGeometry(0.62 * HEAD, 1.7 * HEAD, 6);
    snout.rotateZ(-Math.PI / 2);
    snout.translate(1.2 * HEAD, 0, 0.1 * HEAD);
    const lower = new ConeGeometry(0.5 * HEAD, 1.6 * HEAD, 6);
    lower.rotateZ(-Math.PI / 2);
    lower.translate(0.8 * HEAD, 0, -0.15 * HEAD);
    const tooth = new ConeGeometry(0.12 * HEAD, 0.45 * HEAD, 4);
    tooth.rotateX(Math.PI / 2);
    const eye = new OctahedronGeometry(0.2 * HEAD, 0);
    const headMaterial = toon(SAND);
    const darkMaterial = toon(RUST);
    const toothMaterial = toon("#fff6e0");
    const eyeMaterial = new MeshBasicMaterial({ color: "#ff2a10" });
    this.head.add(new Mesh(skull, headMaterial), new Mesh(snout, darkMaterial));
    for (const side of [-1, 1]) {
      const e = new Mesh(eye, eyeMaterial);
      e.position.set(0.6 * HEAD, side * 0.5 * HEAD, 0.45 * HEAD);
      this.head.add(e);
      for (const along of [1.2, 1.7]) {
        const t = new Mesh(tooth, toothMaterial);
        t.position.set(along * HEAD, side * 0.3 * HEAD, -0.2 * HEAD);
        t.rotation.x = Math.PI;
        this.head.add(t);
      }
    }
    this.jaw.add(new Mesh(lower, darkMaterial));
    this.jaw.position.set(-0.2 * HEAD, 0, -0.3 * HEAD);
    this.head.add(this.jaw);
    this.head.traverse((child) => {
      child.castShadow = true;
    });
    this.root.add(
      this.body,
      this.spikes,
      this.rocks,
      this.head,
      this.exit.group,
      this.dive.group
    );
    this.geometries.push(plate, spike, rock, skull, snout, lower, tooth, eye);
    this.materials.push(
      bodyMaterial,
      spikeMaterial,
      rockMaterial,
      headMaterial,
      darkMaterial,
      toothMaterial,
      eyeMaterial
    );
    for (const z of [this.exit, this.dive]) {
      this.geometries.push(z.fill.geometry, z.ring.geometry);
      this.materials.push(
        z.fill.material as Material,
        z.ring.material as Material
      );
    }
    scene.add(this.root);
    this.render(serpent.since);
  }

  /** Every screen frame: its body, its head, its zones, its rocks */
  render(now: number) {
    const serpent = this.serpent;
    const parts = serpent.partsAt(now, this.parts);
    // The body: each plate on its way (the head's own model over the first one)
    for (let i = 0; i < SEGMENTS; i++) {
      const part = parts[i];
      const ground = this.heightAt(part.x, part.y);
      const size = BODY_RADIUS * (1 - (0.5 * i) / SEGMENTS);
      const visible = part.out || serpent.state === "dead";
      const z = visible ? ground + part.z + size * 0.6 : HIDDEN;
      this.position.set(part.x, -part.y, z);
      this.scale.set(size, size, size * 0.85);
      this.quaternion.identity();
      this.matrix.compose(this.position, this.quaternion, this.scale);
      this.body.setMatrixAt(i, this.matrix);
      this.position.z = z + size * 0.6;
      this.scale.setScalar(i === 0 ? 0.001 : size * 0.7);
      this.matrix.compose(this.position, this.quaternion, this.scale);
      this.spikes.setMatrixAt(i, this.matrix);
    }
    this.body.instanceMatrix.needsUpdate = true;
    this.spikes.instanceMatrix.needsUpdate = true;
    // The head, along its way (from the second plate to the first)
    const head = parts[0];
    const neck = parts[1];
    const headUp = head.out || serpent.state === "dead";
    const ground = this.heightAt(head.x, head.y);
    this.head.position.set(
      head.x,
      -head.y,
      headUp ? ground + head.z + HEAD * 0.6 : HIDDEN
    );
    this.way
      .set(head.x - neck.x, -(head.y - neck.y), head.z - neck.z)
      .normalize();
    if (this.way.lengthSq() > 0) {
      this.head.quaternion.setFromUnitVectors(SerpentView.FORWARD, this.way);
    }
    // (the jaw: open wide out of the sand, snapping; shut, dead)
    this.jaw.rotation.y =
      serpent.state === "leap" ? 0.25 + 0.2 * Math.sin(now / 90) : 0.05;
    // The warning zones (pulsing, filling as the moment comes)
    this.showZone(this.exit, serpent.exit, serpent.exitWarning(now), now);
    this.showZone(this.dive, serpent.dive, serpent.diveWarning(now), now);
    // The rocks in flight
    let n = 0;
    for (const rock of serpent.rocks) {
      if (n >= ROCKS_MAX) {
        break;
      }
      const at = serpent.rockAt(rock, now);
      this.position.set(at.x, -at.y, this.heightAt(at.x, at.y) + at.z);
      this.quaternion.setFromAxisAngle(SerpentView.UP, (now / 200 + n) % 6.3);
      this.scale.setScalar(1);
      this.matrix.compose(this.position, this.quaternion, this.scale);
      this.rocks.setMatrixAt(n++, this.matrix);
    }
    this.scale.setScalar(0.001);
    this.position.set(serpent.arena.x, -serpent.arena.y, HIDDEN);
    this.matrix.compose(this.position, this.quaternion.identity(), this.scale);
    for (let k = n; k < ROCKS_MAX; k++) {
      this.rocks.setMatrixAt(k, this.matrix);
    }
    this.rocks.instanceMatrix.needsUpdate = true;
  }

  private showZone(
    view: { group: Group; fill: Mesh; ring: Mesh },
    at: { x: number; y: number },
    progress: number | null,
    now: number
  ) {
    const fill = view.fill.material as MeshBasicMaterial;
    const ring = view.ring.material as MeshBasicMaterial;
    if (progress === null) {
      fill.opacity = 0;
      ring.opacity = 0;
      return;
    }
    const pulse = 0.5 + 0.5 * Math.sin(now / (70 + 120 * (1 - progress)));
    ring.opacity = 0.55 + 0.4 * pulse;
    fill.opacity = 0.12 + 0.38 * progress;
    view.group.position.set(at.x, -at.y, this.heightAt(at.x, at.y) + 0.8);
    view.fill.scale.setScalar(0.25 + 0.75 * progress);
  }

  dispose() {
    this.root.removeFromParent();
    for (const mesh of [this.body, this.spikes, this.rocks]) {
      mesh.dispose();
    }
    for (const geometry of this.geometries) {
      geometry.dispose();
    }
    for (const material of this.materials) {
      material.dispose();
    }
  }
}
