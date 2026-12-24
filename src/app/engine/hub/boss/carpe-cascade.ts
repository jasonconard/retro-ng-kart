import {
  BufferAttribute,
  BufferGeometry,
  CircleGeometry,
  DataTexture,
  DoubleSide,
  Group,
  InstancedMesh,
  LinearFilter,
  Matrix4,
  Mesh,
  MeshBasicMaterial,
  MeshToonMaterial,
  PlaneGeometry,
  Quaternion,
  RepeatWrapping,
  SphereGeometry,
  Vector3,
} from "three";
import { CALL_FALL, CALL_TIME, Carpe, CREST_GAP, LANE_HALF } from "./carpe";
import {
  SKY_FALL,
  SKY_FOOT,
  SKY_WIDTH,
  SOURCE_DEEP,
  SOURCE_WIDE,
} from "./carpe-falls";

/**
 * La cascade du ciel dessinée : ses rideaux d'eau des quatre côtés (là où le sol est un mur
 * pour le kart, on voit de l'eau), la bande claire où l'on grimpe, la Source posée sur ses
 * nuages, leur bourrelet qui en ferme les bords, l'écume au pied, les vagues percées et la
 * bande sombre qui annonce sa descente. Tout est fait au début du combat ; caché avant.
 * Repère : depuis le milieu de l'arène, x à l'est, y au nord, z au-dessus de la prairie.
 */

const NORTH = -SKY_FOOT;
const TILE = 96;
const CREST_BITS = 24;
const FOAM_BITS = 34;
const PEARLS = 9;
/** Le bourrelet qui ferme le bord de la Source, une fois le kart en haut */
const LIP = 15;
const LIP_TIME = 450;

/** Des filets d'eau : clairs, sombres, brisés */
function streaks(seed: number, share: number): DataTexture {
  const wide = 64;
  const tall = 128;
  const data = new Uint8Array(wide * tall * 4);
  let s = seed;
  const luck = () => {
    s = (s * 16_807) % 2_147_483_647;
    return s / 2_147_483_647;
  };
  const line = Array.from({ length: wide }, () => luck());
  const start = Array.from({ length: wide }, () => luck() * tall);
  const long = Array.from({ length: wide }, () => 0.3 + luck() * 0.5);
  for (let y = 0; y < tall; y++) {
    for (let x = 0; x < wide; x++) {
      const k = (y * wide + x) * 4;
      const at = ((y + start[x]) % tall) / tall;
      const on = line[x] < share && at < long[x] ? 1 : 0;
      const fade = on * Math.sin((at / long[x]) * Math.PI);
      data[k] = data[k + 1] = data[k + 2] = 255;
      data[k + 3] = Math.round(255 * fade);
    }
  }
  const texture = new DataTexture(data, wide, tall);
  texture.wrapS = texture.wrapT = RepeatWrapping;
  texture.magFilter = texture.minFilter = LinearFilter;
  texture.needsUpdate = true;
  return texture;
}

const share = (t: number) => Math.min(1, Math.max(0, t));

export class CarpeCascade {
  readonly root = new Group();
  private readonly curtain = new Group();
  private readonly top = new Group();
  private readonly slow: DataTexture;
  private readonly fast: DataTexture;
  private readonly clouds: InstancedMesh;
  private readonly foam: InstancedMesh;
  private readonly crest: InstancedMesh;
  private readonly lip: InstancedMesh;
  private lipFrom = Number.NaN;
  private readonly pearls: Mesh[] = [];
  private readonly lane: Mesh;
  private readonly arrow: Mesh;
  private readonly geometries: BufferGeometry[] = [];
  private readonly materials: (MeshBasicMaterial | MeshToonMaterial)[] = [];
  private readonly matrix = new Matrix4();
  private readonly spot = new Vector3();
  private readonly size = new Vector3();
  private readonly still = new Quaternion();

  constructor(private readonly foe: Carpe) {
    this.slow = streaks(11, 0.55);
    this.fast = streaks(29, 0.4);
    // ---- Les rideaux : la base opaque, deux couches de filets ----
    const box = this.keep(this.sheets(SOURCE_WIDE - 6, SOURCE_DEEP - 6, 0));
    const outer = this.keep(this.sheets(SOURCE_WIDE - 4, SOURCE_DEEP - 4, 0.6));
    const outest = this.keep(this.sheets(SOURCE_WIDE - 2, SOURCE_DEEP - 2, 1));
    this.curtain.add(
      new Mesh(box, this.basic("#3f9fce", 1)),
      new Mesh(outer, this.basic("#9fe4f7", 0.8, this.slow)),
      new Mesh(outest, this.basic("#ffffff", 0.75, this.fast))
    );
    // (la bande où l'on grimpe : plus claire, bordée d'or)
    const lane = this.keep(new PlaneGeometry(SKY_WIDTH, SKY_FALL));
    lane.rotateX(Math.PI / 2);
    lane.translate(0, 0, -SKY_FALL / 2);
    const light = new Mesh(lane, this.basic("#c8f6ff", 0.34));
    light.position.set(0, NORTH - 1.7, 0);
    const edge = this.keep(new PlaneGeometry(2.4, SKY_FALL));
    edge.rotateX(Math.PI / 2);
    edge.translate(0, 0, -SKY_FALL / 2);
    const gold = this.basic("#ffd86b", 0.85);
    for (const side of [-1, 1]) {
      const rim = new Mesh(edge, gold);
      rim.position.set((side * SKY_WIDTH) / 2, NORTH - 1.9, 0);
      this.curtain.add(rim);
    }
    this.curtain.add(light);
    this.curtain.position.z = SKY_FALL;

    // ---- La Source ----
    const pool = this.keep(new PlaneGeometry(SOURCE_WIDE, SOURCE_DEEP));
    const water = new Mesh(pool, this.basic("#69c9e2", 1));
    water.position.set(0, NORTH + SOURCE_DEEP / 2, SKY_FALL - 0.4);
    const ripple = this.keep(new CircleGeometry(1, 40));
    this.top.add(water);
    for (const [r, tint] of [
      [78, "#8adcec"],
      [46, "#b4eef5"],
    ] as const) {
      const ring = new Mesh(ripple, this.basic(tint, 0.6));
      ring.scale.set(r, r * 0.8, 1);
      ring.position.set(0, NORTH + SOURCE_DEEP / 2 + 6, SKY_FALL + r / 400);
      ring.renderOrder = -4;
      this.top.add(ring);
    }
    const ball = this.keep(new SphereGeometry(1, 9, 6));
    const soft = new MeshToonMaterial({
      color: "#ffffff",
      emissive: "#6f8fb0",
      emissiveIntensity: 0.55,
    });
    this.materials.push(soft);
    const puffs = this.bank();
    this.clouds = this.instances(ball, soft, puffs.length, this.top);
    for (const [k, [x, y, z, r]] of puffs.entries()) {
      this.put(this.clouds, k, x, y, z, r, r * 0.68);
    }
    this.root.add(this.curtain, this.top);

    // ---- Ce qui bouge ----
    this.foam = this.instances(ball, soft, FOAM_BITS, this.root);
    this.crest = this.instances(ball, soft, CREST_BITS, this.root);
    this.lip = this.instances(ball, soft, LIP, this.root);
    const pearl = this.basic("#ffd86b", 0.95);
    for (let k = 0; k < PEARLS; k++) {
      const one = new Mesh(ball, pearl);
      this.pearls.push(one);
      this.root.add(one);
    }
    const dark = this.keep(new PlaneGeometry(1, 1));
    dark.rotateX(Math.PI / 2);
    this.lane = new Mesh(dark, this.basic("#ff4f5e", 0.5));
    this.lane.renderOrder = 3;
    const point = this.keep(new BufferGeometry());
    point.setAttribute(
      "position",
      new BufferAttribute(new Float32Array([-11, 0, 0, 11, 0, 0, 0, 0, 15]), 3)
    );
    this.arrow = new Mesh(point, this.basic("#ffd86b", 0.95));
    this.arrow.renderOrder = 4;
    this.root.add(this.lane, this.arrow);
    this.root.visible = false;
  }

  private keep<T extends BufferGeometry>(geometry: T): T {
    this.geometries.push(geometry);
    return geometry;
  }

  private basic(
    color: string,
    opacity: number,
    map: DataTexture | null = null
  ): MeshBasicMaterial {
    const material = new MeshBasicMaterial({
      color,
      map,
      transparent: opacity < 1 || map !== null,
      opacity,
      depthWrite: opacity >= 1 && map === null,
      side: DoubleSide,
    });
    this.materials.push(material);
    return material;
  }

  private instances(
    geometry: BufferGeometry,
    material: MeshToonMaterial,
    count: number,
    parent: Group
  ): InstancedMesh {
    const mesh = new InstancedMesh(geometry, material, count);
    mesh.frustumCulled = false;
    parent.add(mesh);
    return mesh;
  }

  /** Quatre pans d'eau, du bord de la Source (z = 0) à son pied (z = -SKY_FALL) */
  private sheets(wide: number, deep: number, out: number): BufferGeometry {
    const x = wide / 2 + out;
    const south = NORTH - out;
    const north = NORTH + deep + out;
    const corners: [number, number][] = [
      [-x, south],
      [x, south],
      [x, north],
      [-x, north],
    ];
    const at: number[] = [];
    const uv: number[] = [];
    const index: number[] = [];
    let run = 0;
    for (let k = 0; k < 4; k++) {
      const [ax, ay] = corners[k];
      const [bx, by] = corners[(k + 1) % 4];
      const long = Math.hypot(bx - ax, by - ay);
      const o = at.length / 3;
      at.push(ax, ay, 0, bx, by, 0, bx, by, -SKY_FALL, ax, ay, -SKY_FALL);
      const [u, v] = [run / TILE, (run + long) / TILE];
      const tall = SKY_FALL / (TILE * 2.2);
      uv.push(u, tall, v, tall, v, 0, u, 0);
      index.push(o, o + 1, o + 2, o, o + 2, o + 3);
      run += long;
    }
    const geometry = new BufferGeometry();
    geometry.setAttribute(
      "position",
      new BufferAttribute(new Float32Array(at), 3)
    );
    geometry.setAttribute("uv", new BufferAttribute(new Float32Array(uv), 2));
    geometry.setIndex(index);
    geometry.computeVertexNormals();
    return geometry;
  }

  /** Les nuages : le bourrelet des côtés et du fond, le ventre sous la Source */
  private bank(): [number, number, number, number][] {
    const all: [number, number, number, number][] = [];
    const wide = SOURCE_WIDE / 2;
    const noise = (k: number) => (Math.sin(k * 12.9898) * 43_758.5453) % 1;
    for (let k = 0; k < 9; k++) {
      const y = NORTH + 14 + k * 21;
      for (const side of [-1, 1]) {
        const r = 19 + 8 * Math.abs(noise(k * 2 + side));
        all.push([side * (wide + 5), y, SKY_FALL + 3, r]);
      }
    }
    for (let k = 0; k < 11; k++) {
      const r = 21 + 11 * Math.abs(noise(k + 40));
      all.push([(k - 5) * 22, NORTH + SOURCE_DEEP + 6, SKY_FALL + 5, r]);
    }
    for (let k = 0; k < 20; k++) {
      const a = k * 2.4;
      const out = Math.sqrt((k + 0.5) / 20);
      all.push([
        Math.cos(a) * out * (wide + 14),
        NORTH + SOURCE_DEEP / 2 + 10 + Math.sin(a) * out * 92,
        SKY_FALL - 22,
        27 + 8 * Math.abs(noise(k + 70)),
      ]);
    }
    return all;
  }

  private put(
    mesh: InstancedMesh,
    k: number,
    x: number,
    y: number,
    z: number,
    wide: number,
    tall = wide
  ) {
    this.matrix.compose(
      this.spot.set(x, y, z),
      this.still,
      this.size.set(wide, wide, tall)
    );
    mesh.setMatrixAt(k, this.matrix);
  }

  render(now: number, kartZ: number) {
    const { foe } = this;
    const t = foe.time(now) - foe.since;
    const calling = foe.state === "call";
    this.root.visible = calling || foe.pouring;
    if (!this.root.visible) {
      return;
    }
    // (les nuages se rassemblent, puis l'eau tombe)
    const come = calling ? share(t / (CALL_FALL - 300)) : 1;
    const fallen = calling
      ? share((t - CALL_FALL + 500) / (CALL_TIME - CALL_FALL + 200)) ** 2
      : 1;
    const gone = foe.state === "dead" ? 1 - 0.75 * share((t - 1500) / 1300) : 1;
    this.top.scale.setScalar(1);
    this.top.position.z = (1 - come) * 260;
    this.top.visible = come > 0.02;
    this.curtain.visible = fallen > 0.01;
    this.curtain.scale.z = Math.max(0.01, fallen);
    this.curtain.scale.x = gone;
    this.slow.offset.y = (now / 1000) * 0.55;
    this.fast.offset.y = (now / 1000) * 0.95;
    this.foamAt(now, fallen);
    this.renderLip(now);
    this.renderCrest(now);
    this.renderPearls(now, fallen);
    const { lane } = foe;
    this.lane.visible = lane !== null;
    if (lane) {
      this.lane.position.set(lane.x, NORTH - 2.6, kartZ + 60);
      this.lane.scale.set(LANE_HALF * 2, 1, 560);
      const left = lane.at - foe.time(now);
      (this.lane.material as MeshBasicMaterial).opacity =
        left > 0 ? 0.3 + 0.2 * Math.sin(now / (left < 500 ? 45 : 95)) : 0.55;
    }
  }

  /** L'écume au pied, sur trois côtés */
  private foamAt(now: number, fallen: number) {
    this.foam.visible = fallen > 0.95;
    for (let k = 0; k < FOAM_BITS; k++) {
      const t = (now / 900 + k * 0.37) % 1;
      const along = (((k * 0.618) % 1) - 0.5) * 2;
      const front = k % 3 !== 0;
      const x = front ? along * (SOURCE_WIDE / 2) : (k % 2 ? 1 : -1) * 112;
      const y = front ? NORTH - 3 : NORTH + 8 + Math.abs(along) * 150;
      // (devant la bande où l'on monte, elle reste basse)
      const low = front && Math.abs(x) < SKY_WIDTH / 2 ? 0.5 : 1;
      const size = (4 + 6 * Math.sin(t * Math.PI)) * low;
      this.put(this.foam, k, x, y, 1 + 9 * t * low, size, size * 0.7);
    }
    this.foam.instanceMatrix.needsUpdate = true;
  }

  private renderLip(now: number) {
    const { atSource } = this.foe;
    if (!atSource) {
      this.lipFrom = Number.NaN;
    } else if (Number.isNaN(this.lipFrom)) {
      this.lipFrom = now;
    }
    this.lip.visible = atSource;
    if (!atSource) {
      return;
    }
    const up = share((now - this.lipFrom) / LIP_TIME);
    for (let k = 0; k < LIP; k++) {
      const x = ((k - (LIP - 1) / 2) * (SOURCE_WIDE + 6)) / (LIP - 1);
      const r = (9 + 2.5 * Math.sin(k * 2.3)) * up + 0.01;
      this.put(this.lip, k, x, NORTH - 3, SKY_FALL + 1 + 2 * up, r, r * 0.8);
    }
    this.lip.instanceMatrix.needsUpdate = true;
  }

  /** La vague qui descend : deux bourrelets d'écume, un trou, une flèche d'or dedans */
  private renderCrest(now: number) {
    const { crest } = this.foe;
    this.crest.visible = this.arrow.visible = crest !== null;
    if (!crest) {
      return;
    }
    const half = SOURCE_WIDE / 2;
    let k = 0;
    for (const [from, to] of [
      [-half, crest.gap - CREST_GAP],
      [crest.gap + CREST_GAP, half],
    ]) {
      const n = CREST_BITS / 2;
      for (let i = 0; i < n; i++) {
        const x = from + 6 + ((to - from - 12) * i) / (n - 1);
        const roll = Math.sin(now / 90 + i * 1.7);
        this.put(
          this.crest,
          k++,
          x,
          NORTH - 5,
          crest.z + roll * 1.6,
          9.5,
          8 + roll
        );
      }
    }
    this.crest.instanceMatrix.needsUpdate = true;
    this.arrow.position.set(
      crest.gap,
      NORTH - 4,
      crest.z + 8 + 3 * Math.sin(now / 160)
    );
  }

  /** Des perles d'or qui montent : par où l'on va */
  private renderPearls(now: number, fallen: number) {
    for (const [k, pearl] of this.pearls.entries()) {
      const t = (now / 9000 + k / PEARLS) % 1;
      pearl.visible = fallen >= 1 && this.foe.state === "sky";
      pearl.position.set(
        (k % 2 ? 1 : -1) * (SKY_WIDTH / 2) + 3 * Math.sin(now / 400 + k),
        NORTH - 4,
        t * SKY_FALL
      );
      pearl.scale.setScalar(2.4 + Math.sin(now / 200 + k * 2));
    }
  }

  dispose() {
    this.root.removeFromParent();
    this.clouds.dispose();
    this.foam.dispose();
    this.crest.dispose();
    this.lip.dispose();
    this.slow.dispose();
    this.fast.dispose();
    this.geometries.forEach((geometry) => geometry.dispose());
    this.materials.forEach((material) => material.dispose());
  }
}
