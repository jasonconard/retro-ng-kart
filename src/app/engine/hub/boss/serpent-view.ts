import {
  BufferGeometry,
  CanvasTexture,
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
  Object3D,
  MeshBasicMaterial,
  MeshToonMaterial,
  NearestFilter,
  OctahedronGeometry,
  Quaternion,
  RingGeometry,
  Scene,
  Sprite,
  SpriteMaterial,
  Texture,
  Vector3,
} from "three";
import { Splashes } from "../../world/splash";
import {
  HEAD_SIZE,
  HOLE_RADIUS,
  LEAP_HEIGHT,
  SEGMENTS,
  SandSerpent,
  SerpentPart,
  WARNING_COLORS,
  WarningKind,
  partSize,
  warningVariant,
} from "./sand-serpent";
import { frameStep } from "./frame-step";

/**
 * The Sand Serpent drawn (sand-serpent.ts tells where it is): low poly, in the island's
 * toon style (two light steps, as the karts' and pilots' cel shading), one new model:
 *
 * - its body, SEGMENTS rounded plates (one instanced mesh, their colours banded sand
 *   and rust, tapering to the tail) following its way, a spike on each (another);
 * - its head (a skull, an upper and a lower jaw that opens as it leaps, teeth, two
 *   glowing eyes) turned along its way;
 * - the warning zones on the ground (the Pencil mock-up « 4 · Alerte au sol »): where
 *   it comes out (red, two rings closing in, chevrons up on a standing sign), where it
 *   dives back (violet, rings widening, chevrons down), a dotted arc between them; the
 *   last phase's short ones (one white ring nearly closed, a « ! »);
 * - the rocks it throws (one instanced mesh), their landing spots in the last phase
 *   (orange shadows);
 * - sand bursting where it comes out and dives (the light droplets: world/splash.ts).
 *
 * About 1 100 triangles, 24 draws; everything made at the fight's start (compiled with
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
/** The rocks' landing spots (the last phase) */
const IMPACT_COLOR = "#ff8a3d";
/** The dotted arc's dots */
const ARC_DOTS = 15;
/** The standing sign over a zone: its size, its height (px) */
const SIGN_SIZE = 11;
const SIGN_HEIGHT = 18;
/** The head's size (px) */
const HEAD = HEAD_SIZE;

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

/** A warning zone's parts (all flat on the ground but its sign) */
interface Zone {
  group: Group;
  halo: Mesh;
  fill: Mesh;
  edge: Mesh;
  /** The two moving rings (the full warning's), the short one's white ring */
  rings: [Mesh, Mesh];
  white: Mesh;
  /** The signs over it: chevrons, « ! » */
  chevrons: Sprite;
  alert: Sprite;
}

function flat(geometry: BufferGeometry, color: string, order: number): Mesh {
  const mesh = new Mesh(
    geometry,
    new MeshBasicMaterial({
      color,
      transparent: true,
      opacity: 0,
      depthWrite: false,
      side: DoubleSide,
    })
  );
  mesh.renderOrder = order;
  return mesh;
}

/** A sign's picture: a disc of the zone's colour, a white rim, its glyph */
function signTexture(color: string, glyph: "up" | "down" | "alert"): Texture {
  const size = 64;
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = size;
  const g = canvas.getContext("2d");
  if (g) {
    g.fillStyle = color;
    g.strokeStyle = "#ffffff";
    g.lineWidth = 4.3;
    g.beginPath();
    g.arc(32, 32, 29, 0, Math.PI * 2);
    g.fill();
    g.stroke();
    g.lineWidth = 4.5;
    g.lineCap = "round";
    g.lineJoin = "round";
    if (glyph === "alert") {
      // (lucide's triangle-alert)
      g.beginPath();
      g.moveTo(32, 15);
      g.lineTo(48, 45);
      g.lineTo(16, 45);
      g.closePath();
      g.stroke();
      g.beginPath();
      g.moveTo(32, 25);
      g.lineTo(32, 34);
      g.moveTo(32, 40);
      g.lineTo(32, 40.5);
      g.stroke();
    } else {
      // (lucide's chevrons-up / chevrons-down)
      const turn = glyph === "up" ? 1 : -1;
      for (const at of [-6, 6]) {
        g.beginPath();
        g.moveTo(22, 32 + at + 5 * turn);
        g.lineTo(32, 32 + at - 5 * turn);
        g.lineTo(42, 32 + at + 5 * turn);
        g.stroke();
      }
    }
  }
  const texture = new CanvasTexture(canvas);
  texture.colorSpace = "srgb";
  return texture;
}

function sign(texture: Texture): Sprite {
  const sprite = new Sprite(
    new SpriteMaterial({
      map: texture,
      transparent: true,
      opacity: 0,
      depthTest: false,
      depthWrite: false,
    })
  );
  sprite.scale.setScalar(SIGN_SIZE / HOLE_RADIUS);
  sprite.position.z = SIGN_HEIGHT / HOLE_RADIUS;
  sprite.renderOrder = 6;
  return sprite;
}

/** A warning zone of that kind (its colour, its sign's glyph) */
function zone(kind: WarningKind, geometries: ZoneGeometries): Zone {
  const color = WARNING_COLORS[kind];
  const group = new Group();
  const halo = flat(geometries.halo, color, 2);
  halo.scale.setScalar(1.07);
  const fill = flat(geometries.disc, color, 2);
  const edge = flat(geometries.edge, color, 3);
  const rings: [Mesh, Mesh] = [
    flat(geometries.thin, color, 3),
    flat(geometries.thin, color, 3),
  ];
  const white = flat(geometries.thin, "#ffffff", 3);
  const chevrons = sign(signTexture(color, kind === "exit" ? "up" : "down"));
  const alert = sign(signTexture(color, "alert"));
  group.add(halo, fill, edge, ...rings, white, chevrons, alert);
  group.scale.setScalar(HOLE_RADIUS);
  return { group, halo, fill, edge, rings, white, chevrons, alert };
}

interface ZoneGeometries {
  halo: BufferGeometry;
  disc: BufferGeometry;
  edge: BufferGeometry;
  thin: BufferGeometry;
}

export class SerpentView {
  readonly root = new Group();
  private readonly body: InstancedMesh;
  private readonly spikes: InstancedMesh;
  private readonly rocks: InstancedMesh;
  private readonly head = new Group();
  private readonly jaw = new Group();
  private readonly zoneGeometries: ZoneGeometries = {
    halo: new CircleGeometry(1, 32),
    disc: new CircleGeometry(1, 32),
    edge: new RingGeometry(0.92, 1, 40),
    thin: new RingGeometry(0.9, 1, 40),
  };
  private readonly exit = zone("exit", this.zoneGeometries);
  private readonly dive = zone("dive", this.zoneGeometries);
  /** The dotted arc from the exit to the dive; the rocks' landing spots */
  private readonly arc: InstancedMesh;
  private readonly impacts: InstancedMesh;
  /** Sand thrown up where it comes out and dives */
  private readonly sand: Splashes;
  private lastRender = -1;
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
  private readonly textures: Texture[] = [];

  /** Avant le combat : sa tête dressée hors du sable, le devant vers -y du monde */
  static waiting(arena: { x: number; y: number; radius: number }): Object3D {
    const view = new SerpentView(
      new Scene(),
      new SandSerpent(arena, 0),
      () => 0
    );
    const { head, jaw } = view;
    const all = new Group();
    const body = new Group();
    // (son modèle regarde vers +x)
    body.rotation.z = -Math.PI / 2;
    const plate = new DodecahedronGeometry(1, 0);
    const [sand, rust] = [toon(SAND), toon(RUST)];
    for (let k = 0; k < 6; k++) {
      const ring = new Mesh(plate, k % 2 ? rust : sand);
      const size = HEAD * (0.72 + 0.07 * k);
      ring.scale.set(size, size, size * 0.85);
      ring.position.set(-1.1 * k - 3, 0, 30 - k * 6.4);
      body.add(ring);
    }
    head.position.set(0, 0, 35);
    head.quaternion.identity();
    head.scale.setScalar(1);
    head.visible = true;
    // (la gueule entrouverte)
    jaw.rotation.set(0, 0.35, 0);
    body.add(head);
    all.add(body);
    return all;
  }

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
    const dot = new OctahedronGeometry(1.8, 1);
    const dotMaterial = new MeshBasicMaterial({
      color: "#ffffff",
      transparent: true,
      opacity: 0.8,
      depthWrite: false,
    });
    this.arc = new InstancedMesh(dot, dotMaterial, ARC_DOTS);
    const shadow = new CircleGeometry(3.2, 12);
    const shadowMaterial = new MeshBasicMaterial({
      color: IMPACT_COLOR,
      transparent: true,
      opacity: 0.5,
      depthWrite: false,
      side: DoubleSide,
    });
    this.impacts = new InstancedMesh(shadow, shadowMaterial, ROCKS_MAX);
    this.impacts.renderOrder = 2;
    for (const mesh of [this.arc, this.impacts]) {
      mesh.frustumCulled = false;
    }
    this.geometries.push(dot, shadow);
    this.materials.push(dotMaterial, shadowMaterial);
    this.sand = new Splashes(scene, 4, {
      color: 0xe3_b8_6a,
      size: 0.6,
      opacity: 1,
      life: 1,
      gravity: 42,
      drag: 1.1,
    });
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
      this.dive.group,
      this.arc,
      this.impacts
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
    this.geometries.push(...Object.values(this.zoneGeometries));
    for (const z of [this.exit, this.dive]) {
      z.group.traverse((child) => {
        if (child instanceof Mesh || child instanceof Sprite) {
          const material = child.material as MeshBasicMaterial;
          this.materials.push(material);
          if (material.map) {
            this.textures.push(material.map);
          }
        }
      });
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
      const size = partSize(i);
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
    // The warning zones, the arc between them (the mock-up's « Alerte au sol »)
    const variant = warningVariant(serpent.phase);
    const exitWarning = serpent.exitWarning(now);
    const diveWarning = serpent.diveWarning(now);
    this.showZone(this.exit, "exit", serpent.exit, exitWarning, variant, now);
    this.showZone(this.dive, "dive", serpent.dive, diveWarning, variant, now);
    this.showArc(diveWarning !== null);
    // The sand thrown up as it comes out, dives
    const dt = frameStep(now, this.lastRender, 0.1);
    this.lastRender = now;
    this.sand.update(dt);
    // The rocks in flight (the last phase: where they land, in orange)
    const impacts = variant === "short";
    let n = 0;
    for (const rock of serpent.rocks) {
      if (n >= ROCKS_MAX) {
        break;
      }
      if (impacts) {
        const lx = rock.x0 + rock.dx * rock.reach;
        const ly = rock.y0 + rock.dy * rock.reach;
        this.position.set(lx, -ly, this.heightAt(lx, ly) + 0.5);
        this.quaternion.identity();
        this.scale.setScalar(1);
        this.matrix.compose(this.position, this.quaternion, this.scale);
        this.impacts.setMatrixAt(n, this.matrix);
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
    for (let k = impacts ? n : 0; k < ROCKS_MAX; k++) {
      this.impacts.setMatrixAt(k, this.matrix);
    }
    this.rocks.instanceMatrix.needsUpdate = true;
    this.impacts.instanceMatrix.needsUpdate = true;
  }

  /** Sand bursting out of the ground at (x, y) (map px): it came out, dived */
  burst(x: number, y: number, big: boolean) {
    const z = this.heightAt(x, y) + 1;
    this.sand.splash(x, -y, z, big ? 28 : 18, big ? 2.4 : 1.6);
  }

  /** The dotted arc of its leap, from the exit to the dive (shown with the dive's zone) */
  private showArc(shown: boolean) {
    const serpent = this.serpent;
    for (let i = 0; i < ARC_DOTS; i++) {
      const u = (i + 1) / (ARC_DOTS + 1);
      const x = serpent.exit.x + (serpent.dive.x - serpent.exit.x) * u;
      const y = serpent.exit.y + (serpent.dive.y - serpent.exit.y) * u;
      const z = shown
        ? this.heightAt(x, y) + 2 + 4 * LEAP_HEIGHT * u * (1 - u)
        : HIDDEN;
      this.position.set(x, -y, z);
      this.quaternion.identity();
      this.scale.setScalar(1);
      this.matrix.compose(this.position, this.quaternion, this.scale);
      this.arc.setMatrixAt(i, this.matrix);
    }
    this.arc.instanceMatrix.needsUpdate = true;
  }

  /**
   * A zone now: `progress` 0..1 to its moment (null: hidden). The full one: its fill,
   * its edge, two rings closing in (exit) or widening (dive), chevrons; the short
   * one: a stronger fill, a thicker edge, one white ring nearly closed, a « ! »
   */
  private showZone(
    view: Zone,
    kind: WarningKind,
    at: { x: number; y: number },
    progress: number | null,
    variant: "full" | "short",
    now: number
  ) {
    const opacity = (mesh: Mesh | Sprite, value: number) => {
      (mesh.material as MeshBasicMaterial).opacity = value;
    };
    if (progress === null) {
      for (const mesh of [
        view.halo,
        view.fill,
        view.edge,
        ...view.rings,
        view.white,
        view.chevrons,
        view.alert,
      ]) {
        opacity(mesh, 0);
      }
      return;
    }
    const short = variant === "short";
    const pulse = 0.5 + 0.5 * Math.sin(now / (60 + 100 * (1 - progress)));
    view.group.position.set(at.x, -at.y, this.heightAt(at.x, at.y) + 0.8);
    opacity(view.halo, short ? 0.27 : 0.13);
    opacity(view.fill, (short ? 0.4 : 0.22) + 0.1 * pulse);
    opacity(view.edge, 0.85 + 0.15 * pulse);
    if (short) {
      opacity(view.white, 1);
      view.white.scale.setScalar(0.9 - 0.2 * progress);
      for (const ring of view.rings) {
        opacity(ring, 0);
      }
      opacity(view.chevrons, 0);
      opacity(view.alert, 1);
      return;
    }
    opacity(view.white, 0);
    opacity(view.alert, 0);
    opacity(view.chevrons, 1);
    for (const [k, ring] of view.rings.entries()) {
      let scale: number;
      if (kind === "exit") {
        // (closing in: they reach the middle as it comes out)
        scale = (1 - progress) * (k === 0 ? 0.62 : 0.3) + 0.02;
      } else {
        // (widening from the middle, over and over)
        scale = ((now / 900 + k * 0.5) % 1) * 0.9 + 0.05;
      }
      ring.scale.setScalar(scale);
      opacity(ring, k === 0 ? 0.67 : 1);
    }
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
    for (const texture of this.textures) {
      texture.dispose();
    }
    this.sand.dispose();
  }
}
