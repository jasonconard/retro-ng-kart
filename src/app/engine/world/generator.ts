import {
  AdditiveBlending,
  BufferGeometry,
  CircleGeometry,
  CylinderGeometry,
  DoubleSide,
  Float32BufferAttribute,
  Group,
  Mesh,
  MeshBasicMaterial,
  Scene,
} from "three";
import { LowPolyBuilder, Vec } from "./lowpoly";
import { Frame, cylinder, dim, gem, reactorSizes, tube } from "./props/alien";

/**
 * The energy hall's reactor, alive: its glowing core pulsing, bands of energy rising
 * along it, rings turning round it (bobbing), a glow at its foot and now and then an
 * electric arc from the core to a ring or the cage. The static parts (plinth, cage,
 * cap, struts) are the `energy-generator` prop, at the same place and sizes.
 */
export interface CircuitGenerator {
  /** The shaft's middle (map pixels) */
  x: number;
  y: number;
  /** The shaft's radius (default 150): the reactor's sizes follow it */
  radius?: number;
  /** The reactor's foot and top (world units, default -80 and 130) */
  bottom?: number;
  top?: number;
  /** The energy's color (default green) */
  color?: string;
}

const BANDS = 3;
const BAND_CYCLE = 2600;
const ARC_POINTS = 14;
const BRANCH_POINTS = 7;
const ARC_TIME = 380;
const ARC_REDRAW = 55;
const ARC_EVERY: [number, number] = [900, 3200];

interface Ring {
  mesh: Mesh;
  z: number;
  radius: number;
  speed: number;
  bob: number;
  /** Its nodes' angles (an arc may strike them) */
  nodes: number[];
}

export class Generator {
  private readonly group = new Group();
  private readonly geometries: BufferGeometry[] = [];
  private readonly materials: MeshBasicMaterial[] = [];
  private readonly coreMaterial: MeshBasicMaterial;
  private readonly bands: Mesh[] = [];
  private readonly rings: Ring[] = [];
  private readonly glows: MeshBasicMaterial[] = [];
  private readonly arc: Mesh;
  private readonly arcPositions: Float32Array;
  private readonly arcGeometry: BufferGeometry;
  private readonly z0: number;
  private readonly z1: number;
  private readonly sizes: ReturnType<typeof reactorSizes>;
  private nextArc = -1;
  private arcUntil = -1;
  private arcDrawn = 0;
  private arcFrom: Vec = [0, 0, 0];
  private arcTo: () => Vec = () => [0, 0, 0];

  constructor(
    private readonly scene: Scene,
    config: CircuitGenerator
  ) {
    const color = config.color ?? "#39ff8a";
    const radius = config.radius ?? 150;
    this.sizes = reactorSizes(radius);
    const { k, core, hub } = this.sizes;
    this.z0 = (config.bottom ?? -80) + this.sizes.housing;
    this.z1 = (config.top ?? 130) - this.sizes.cap;
    const f = new Frame([0, 0, 0], 0);

    // The core: a glowing column, light and dark stripes
    const coreBuilder = new LowPolyBuilder(() => 0, 11);
    cylinder(
      coreBuilder,
      f,
      [0, 0],
      this.z0 - 2,
      this.z1 + 2,
      core,
      core,
      8,
      [color, "#c8ffd8"],
      true,
      true
    );
    const coreMesh = this.add(coreBuilder);
    this.coreMaterial = coreMesh.material as MeshBasicMaterial;

    // A halo round it (additive)
    const halo = new CylinderGeometry(
      core * 1.9,
      core * 1.9,
      this.z1 - this.z0,
      10,
      1,
      true
    );
    halo.rotateX(Math.PI / 2);
    halo.translate(0, 0, (this.z0 + this.z1) / 2);
    this.addGlow(halo, color, 0.18);

    // Bands of energy rising
    const bandBuilder = new LowPolyBuilder(() => 0, 12);
    cylinder(
      bandBuilder,
      f,
      [0, 0],
      -1.2 * k,
      1.2 * k,
      core * 1.35,
      core * 1.35,
      8,
      "#eafff2",
      true
    );
    const bandGeometry = bandBuilder.mesh()?.geometry ?? new BufferGeometry();
    this.geometries.push(bandGeometry);
    const bandMaterial = new MeshBasicMaterial({
      vertexColors: true,
      side: DoubleSide,
    });
    this.materials.push(bandMaterial);
    for (let i = 0; i < BANDS; i++) {
      const band = new Mesh(bandGeometry, bandMaterial);
      this.bands.push(band);
      this.group.add(band);
    }

    // The rings, turning
    const span = this.z1 - this.z0;
    for (const [i, ringRadius] of this.sizes.rings.entries()) {
      const z = this.z0 + span * (0.22 + i * 0.28);
      const builder = new LowPolyBuilder(() => 0, 20 + i);
      const nodes = Generator.ring(builder, ringRadius, hub, k, color);
      const mesh = this.add(builder);
      mesh.position.z = z;
      this.rings.push({
        mesh,
        z,
        radius: ringRadius,
        speed: (i % 2 ? -1 : 1) * (0.35 + i * 0.18),
        bob: 3 * k,
        nodes,
      });
    }

    // Glows at its foot and under the cap (additive discs)
    const foot = new CircleGeometry(60 * k, 16);
    foot.translate(0, 0, this.z0 - 19.5);
    this.addGlow(foot, color, 0.35);
    const cap = new CircleGeometry(30 * k, 12);
    cap.translate(0, 0, this.z1 - 0.5);
    this.addGlow(cap, color, 0.4);

    // The arc: strips rebuilt while it lasts
    const vertices = (ARC_POINTS - 1 + BRANCH_POINTS - 1) * 3 * 6;
    this.arcPositions = new Float32Array(vertices * 3);
    this.arcGeometry = new BufferGeometry();
    this.arcGeometry.setAttribute(
      "position",
      new Float32BufferAttribute(this.arcPositions, 3)
    );
    this.geometries.push(this.arcGeometry);
    const arcMaterial = new MeshBasicMaterial({
      color: "#d8fff4",
      side: DoubleSide,
      transparent: true,
      blending: AdditiveBlending,
      depthWrite: false,
    });
    this.materials.push(arcMaterial);
    this.arc = new Mesh(this.arcGeometry, arcMaterial);
    this.arc.frustumCulled = false;
    this.arc.visible = false;
    this.group.add(this.arc);

    this.group.position.set(config.x, -config.y, 0);
    this.scene.add(this.group);
  }

  /** Every frame: the core pulses, the bands rise, the rings turn, arcs strike */
  render(now: number) {
    const pulse = 0.5 + 0.5 * Math.sin(now / 420);
    const arcing = now < this.arcUntil;
    this.coreMaterial.color.setScalar(arcing ? 1 : 0.72 + 0.28 * pulse);
    for (const [i, glow] of this.glows.entries()) {
      glow.opacity =
        (i === 0 ? 0.12 : 0.25) + 0.15 * pulse + (arcing ? 0.15 : 0);
    }
    const span = this.z1 - this.z0;
    for (const [i, band] of this.bands.entries()) {
      const t = (now / BAND_CYCLE + i / BANDS) % 1;
      band.position.z = this.z0 + span * t;
      const grow = 0.7 + 0.5 * Math.sin(t * Math.PI);
      band.scale.set(grow, grow, 1);
    }
    for (const [i, ring] of this.rings.entries()) {
      ring.mesh.rotation.z = (now / 1000) * ring.speed;
      ring.mesh.position.z = ring.z + Math.sin(now / 900 + i * 2) * ring.bob;
      ring.mesh.rotation.x = Math.sin(now / 1300 + i) * 0.03;
    }
    this.renderArc(now);
  }

  dispose() {
    this.scene.remove(this.group);
    for (const geometry of this.geometries) {
      geometry.dispose();
    }
    for (const material of this.materials) {
      material.dispose();
    }
  }

  // ----

  private add(builder: LowPolyBuilder): Mesh {
    const mesh = builder.mesh() ?? new Mesh();
    this.geometries.push(mesh.geometry);
    this.materials.push(mesh.material as MeshBasicMaterial);
    this.group.add(mesh);
    return mesh;
  }

  private addGlow(geometry: BufferGeometry, color: string, opacity: number) {
    const material = new MeshBasicMaterial({
      color,
      side: DoubleSide,
      transparent: true,
      opacity,
      blending: AdditiveBlending,
      depthWrite: false,
    });
    this.geometries.push(geometry);
    this.materials.push(material);
    this.glows.push(material);
    this.group.add(new Mesh(geometry, material));
  }

  /**
   * A ring round the core (local, around z = 0): dark metal, its inner face glowing,
   * four glowing nodes, spokes to a hub; returns the nodes' angles
   */
  private static ring(
    b: LowPolyBuilder,
    radius: number,
    hub: number,
    k: number,
    color: string
  ): number[] {
    const f = new Frame([0, 0, 0], 0);
    const n = 16;
    const width = 5 * k;
    const h = 1.8 * k;
    const p = (i: number, r: number, z: number): Vec => {
      const a = (i / n) * Math.PI * 2;
      return [Math.cos(a) * r, Math.sin(a) * r, z];
    };
    const ri = radius - width;
    for (let i = 0; i < n; i++) {
      const j = i + 1;
      const metal = i % 4 === 0 ? "#2e403d" : "#1e2c2a";
      b.tri(p(i, ri, h), p(j, ri, h), p(j, radius, h), metal);
      b.tri(p(i, ri, h), p(j, radius, h), p(i, radius, h), metal);
      b.tri(p(i, ri, -h), p(j, radius, -h), p(j, ri, -h), "#121c1b");
      b.tri(p(i, ri, -h), p(i, radius, -h), p(j, radius, -h), "#121c1b");
      b.tri(
        p(i, radius, -h),
        p(j, radius, -h),
        p(j, radius, h),
        "#182422",
        true
      );
      b.tri(
        p(i, radius, -h),
        p(j, radius, h),
        p(i, radius, h),
        "#182422",
        true
      );
      b.tri(p(i, ri, -h), p(j, ri, -h), p(j, ri, h), color, true, true);
      b.tri(p(i, ri, -h), p(j, ri, h), p(i, ri, h), color, true, true);
    }
    const nodes = [0, 1, 2, 3].map((i) => ((i + 0.5) / 4) * Math.PI * 2);
    for (const a of nodes) {
      gem(
        b,
        [Math.cos(a) * (radius + 0.6 * k), Math.sin(a) * (radius + 0.6 * k), 0],
        2.2 * k,
        "#d8fff0"
      );
      b.prism(
        [Math.cos(a) * hub, Math.sin(a) * hub, 0],
        [Math.cos(a) * ri, Math.sin(a) * ri, 0],
        0.9 * k,
        0.9 * k,
        4,
        "#24332f"
      );
      tube(
        b,
        [Math.cos(a) * hub, Math.sin(a) * hub, 0.95 * k],
        [Math.cos(a) * ri, Math.sin(a) * ri, 0.95 * k],
        0.2 * k,
        dim(color, 0.8)
      );
    }
    cylinder(
      b,
      f,
      [0, 0],
      -1.5 * k,
      1.5 * k,
      hub,
      hub,
      8,
      "#24332f",
      false,
      true
    );
    return nodes;
  }

  /** Arcs: one now and then, its zigzag redrawn often while it lasts */
  private renderArc(now: number) {
    if (this.nextArc < 0) {
      this.nextArc = now + 1500;
    }
    if (now >= this.nextArc) {
      this.strike(now);
      this.nextArc =
        now + ARC_EVERY[0] + Math.random() * (ARC_EVERY[1] - ARC_EVERY[0]);
    }
    if (now >= this.arcUntil) {
      this.arc.visible = false;
      return;
    }
    if (now - this.arcDrawn < ARC_REDRAW) {
      return;
    }
    this.arcDrawn = now;
    this.arc.visible = true;
    const to = this.arcTo();
    let offset = this.zigzag(this.arcFrom, to, ARC_POINTS, 0);
    const t = 0.3 + Math.random() * 0.3;
    const fork: Vec = [
      this.arcFrom[0] + (to[0] - this.arcFrom[0]) * t,
      this.arcFrom[1] + (to[1] - this.arcFrom[1]) * t,
      this.arcFrom[2] + (to[2] - this.arcFrom[2]) * t,
    ];
    const end: Vec = [
      fork[0] + (Math.random() - 0.5) * 30 * this.sizes.k,
      fork[1] + (Math.random() - 0.5) * 30 * this.sizes.k,
      fork[2] + (Math.random() - 0.5) * 30 * this.sizes.k,
    ];
    offset = this.zigzag(fork, end, BRANCH_POINTS, offset);
    this.arcGeometry.setDrawRange(0, offset / 3);
    this.arcGeometry.attributes["position"].needsUpdate = true;
    this.arcGeometry.computeBoundingSphere();
  }

  /** A new arc: from the core to a ring's node (it follows it) or a cage's post */
  private strike(now: number) {
    this.arcUntil = now + ARC_TIME;
    this.arcDrawn = 0;
    const { core, cage } = this.sizes;
    if (Math.random() < 0.7) {
      const ring = this.rings[Math.floor(Math.random() * this.rings.length)];
      const node = ring.nodes[Math.floor(Math.random() * ring.nodes.length)];
      const at = (): number => node + ring.mesh.rotation.z;
      const a = at();
      this.arcFrom = [
        Math.cos(a) * core,
        Math.sin(a) * core,
        ring.mesh.position.z + (Math.random() - 0.5) * 20,
      ];
      this.arcTo = () => {
        const b = at();
        return [
          Math.cos(b) * ring.radius,
          Math.sin(b) * ring.radius,
          ring.mesh.position.z,
        ];
      };
    } else {
      const a = (Math.floor(Math.random() * 6) / 6) * Math.PI * 2;
      const z = this.z0 + Math.random() * (this.z1 - this.z0);
      this.arcFrom = [
        Math.cos(a + 0.4) * core,
        Math.sin(a + 0.4) * core,
        z + 8,
      ];
      const to: Vec = [Math.cos(a) * cage, Math.sin(a) * cage, z];
      this.arcTo = () => to;
    }
  }

  /** A zigzag line from a to e as crossed strips, written from `offset`: the end */
  private zigzag(a: Vec, e: Vec, points: number, offset: number): number {
    const d: Vec = [e[0] - a[0], e[1] - a[1], e[2] - a[2]];
    const length = Math.hypot(...d) || 1;
    const jitter = length * 0.12;
    const path: Vec[] = [];
    for (let i = 0; i < points; i++) {
      const t = i / (points - 1);
      const free = i > 0 && i < points - 1 ? jitter : 0;
      path.push([
        a[0] + d[0] * t + (Math.random() - 0.5) * free,
        a[1] + d[1] * t + (Math.random() - 0.5) * free,
        a[2] + d[2] * t + (Math.random() - 0.5) * free,
      ]);
    }
    const width = 0.7 * this.sizes.k;
    const out = this.arcPositions;
    let o = offset;
    const put = (p: Vec, n: Vec, sign: number) => {
      out[o++] = p[0] + n[0] * sign;
      out[o++] = p[1] + n[1] * sign;
      out[o++] = p[2] + n[2] * sign;
    };
    for (let i = 0; i + 1 < path.length; i++) {
      const p = path[i];
      const q = path[i + 1];
      for (const n of [
        [width, 0, 0],
        [0, width, 0],
        [0, 0, width],
      ] as Vec[]) {
        put(p, n, 1);
        put(q, n, 1);
        put(q, n, -1);
        put(p, n, 1);
        put(q, n, -1);
        put(p, n, -1);
      }
    }
    return o;
  }
}
