import {
  BufferAttribute,
  BufferGeometry,
  CircleGeometry,
  DoubleSide,
  Group,
  InstancedMesh,
  Matrix4,
  Mesh,
  MeshBasicMaterial,
  MeshToonMaterial,
  Object3D,
  Quaternion,
  RingGeometry,
  Scene,
  SphereGeometry,
  Vector3,
} from "three";
import { GLTF, GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";
import {
  DEATH_TIME,
  King,
  KING_WAVE_SPEED,
  KingEvents,
  LAND_RADIUS,
  RoiChampignon,
  STEP_RADIUS,
} from "./roi-champignon";
import { SPORES_MAX } from "./spore-clouds";
import { ramps } from "./wukong-view";
import { frameStep } from "./frame-step";

/**
 * Le Roi champignon dessiné (roi-champignon.ts dit où il est et ce qu'il fait) : son
 * modèle (assets/models/boss-roi-champignon.glb, et -far de loin ;
 * design/boss/blender/roi_champignon_kit.py), sans squelette, articulé ici ; trois rois
 * prêts, les mêmes ; sa ronde de chapeaux ; ses nuages de spores ; ses annonces au sol ;
 * les ondes de ses pas ; l'herbe devenue forêt.
 *
 * L'OMBRE du vrai est dessinée au sol (un disque sombre, décalé comme au soleil) et aucun
 * roi n'en jette de vraie : elle se voit dans tous les réglages, ombres coupées
 * comprises, et la nuit aussi, sur le rond de mycélium clair qu'ils ont tous les trois.
 *
 * Tout est fait au début du combat (compilé avec la course) : ensuite on ne fait que
 * montrer et cacher.
 */

const FAR_DISTANCE = 300;
const KINGS = 3;
const CAPS = 8;
const PUFFS_PER_CLOUD = 9;
const GOBS = 60;
const WAVES = 4;
const WAVE_SPOKES = 60;
/** Ce qui est à plat au sol : dessiné avant le kart, jamais par-dessus */
const FLAT_ORDER = 10;
const DANGER = "#ff4f5e";
const SPORE = "#c9a4ff";
const SPORE_EDGE = "#a86bff";
const WAVE_COLOR = "#ffe9a8";
const MYCELIUM = "#e9f3c8";
const SHADOW = "#0b0a16";
/** Le rond de mycélium sous chaque roi, son ombre, son décalage (px, taille 1) */
const MYCELIUM_RADIUS = 32;
const SHADOW_SIZE = 21;
const SHADOW_ASIDE = { x: 7, y: 5 };
/** Sa couronne, quand il est minuscule : tant de fois trop grande */
const CROWN_LOOSE = 1.75;
const PARTS = [
  "body",
  "cap",
  "crown",
  "eyes",
  "shut",
  "armL",
  "armR",
  "footL",
  "footR",
] as const;

type Parts = Record<(typeof PARTS)[number], Object3D>;

const loader = new GLTFLoader();
let LOADING: Promise<{ near: GLTF; far: GLTF } | null> | null = null;

export interface KingModels {
  near: GLTF;
  far: GLTF;
}

interface Zone {
  group: Group;
  fill: MeshBasicMaterial;
  ring: Mesh;
}

interface Puppet {
  body: Group;
  near: Object3D;
  far: Object3D;
  parts: [Parts, Parts];
  mycelium: Mesh;
  shadow: Mesh;
  zone: Zone;
  /** Son écrasement (1 : au repos) et sa vitesse : un ressort */
  squash: number;
  speed: number;
}

interface Gob {
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  size: number;
  life: number;
}

interface Wave {
  mesh: Mesh;
  spots: BufferAttribute;
  material: MeshBasicMaterial;
}

export class RoiChampignonView {
  readonly root = new Group();
  private readonly puppets: Puppet[] = [];
  private readonly caps: InstancedMesh;
  private readonly puffs: InstancedMesh;
  private readonly gobs: InstancedMesh;
  private readonly flying: Gob[] = [];
  private readonly clouds: Zone[] = [];
  private readonly waves: Wave[] = [];
  private readonly stems: InstancedMesh[] = [];
  private stemsShown = -1;
  private readonly geometries: BufferGeometry[] = [];
  private readonly materials: (MeshBasicMaterial | MeshToonMaterial)[] = [];
  private readonly disc: BufferGeometry;
  private readonly edge: BufferGeometry;
  private readonly cloth: MeshToonMaterial;
  private readonly matrix = new Matrix4();
  private readonly spot = new Vector3();
  private readonly size = new Vector3();
  private readonly turn = new Quaternion();
  private readonly up = new Vector3(0, 0, 1);
  private last = -1;

  static load(): Promise<KingModels | null> {
    LOADING ??= Promise.all([
      loader.loadAsync("assets/models/boss-roi-champignon.glb"),
      loader.loadAsync("assets/models/boss-roi-champignon-far.glb"),
    ])
      .then(([near, far]) => ({ near, far }))
      .catch((error: unknown) => {
        console.error(error);
        LOADING = null;
        return null;
      });
    return LOADING;
  }

  constructor(
    scene: Scene,
    private readonly foe: RoiChampignon,
    models: KingModels,
    private readonly heightAt: (x: number, y: number) => number
  ) {
    this.cloth = new MeshToonMaterial({
      vertexColors: true,
      gradientMap: ramps().cloth,
      side: DoubleSide,
    });
    this.materials.push(this.cloth);
    this.disc = this.keep(new CircleGeometry(1, 36));
    this.edge = this.keep(new RingGeometry(0.9, 1, 40));
    for (let k = 0; k < KINGS; k++) {
      this.puppets.push(this.puppet(models));
    }
    // Sa ronde (le modèle glTF : haut en y ; ici, haut en z)
    this.caps = this.instances(this.model(models.near, "Ronde_cap"), CAPS);
    // Ses nuages : leur annonce, leurs bouffées
    for (let k = 0; k < SPORES_MAX; k++) {
      this.clouds.push(this.zone(SPORE_EDGE));
    }
    const ball = this.keep(new SphereGeometry(1, 9, 6));
    const puff = new MeshToonMaterial({
      color: SPORE,
      emissive: "#4a2f7a",
      transparent: true,
      opacity: 0.78,
      depthWrite: false,
    });
    this.materials.push(puff);
    this.puffs = this.instances(ball, SPORES_MAX * PUFFS_PER_CLOUD, puff);
    this.gobs = this.instances(ball, GOBS, puff);
    for (let k = 0; k < WAVES; k++) {
      this.waves.push(this.wave());
    }
    // L'herbe géante : une sorte, un lot
    for (let kind = 0; kind < 3; kind++) {
      const count = foe.forest.stems.filter((one) => one.kind === kind).length;
      const mesh = this.instances(
        this.model(models.near, `Herbe_${kind}`),
        Math.max(1, count)
      );
      this.stems.push(mesh);
    }
    scene.add(this.root);
    this.render(foe.since, null);
  }

  private keep<T extends BufferGeometry>(geometry: T): T {
    this.geometries.push(geometry);
    return geometry;
  }

  /** La géométrie d'un objet du modèle, debout (haut en z, devant vers -y du monde) */
  private model(gltf: GLTF, name: string): BufferGeometry {
    const mesh = gltf.scene.getObjectByName(name) as Mesh | undefined;
    const geometry = mesh?.geometry.clone() ?? new BufferGeometry();
    geometry.rotateX(Math.PI / 2);
    return this.keep(geometry);
  }

  private instances(
    geometry: BufferGeometry,
    count: number,
    material: MeshToonMaterial = this.cloth
  ): InstancedMesh {
    const mesh = new InstancedMesh(geometry, material, count);
    mesh.frustumCulled = false;
    this.root.add(mesh);
    return mesh;
  }

  private flat(
    geometry: BufferGeometry,
    color: string,
    opacity: number,
    order: number,
    parent: Object3D = this.root
  ): Mesh {
    const material = new MeshBasicMaterial({
      color,
      transparent: true,
      opacity,
      depthWrite: false,
      side: DoubleSide,
    });
    this.materials.push(material);
    const mesh = new Mesh(geometry, material);
    mesh.renderOrder = order - FLAT_ORDER;
    parent.add(mesh);
    return mesh;
  }

  /** Une annonce au sol : son fond, son bord, un anneau qui se resserre */
  private zone(color: string): Zone {
    const group = new Group();
    const fill = this.flat(this.disc, color, 0.3, 4, group);
    this.flat(this.edge, color, 0.95, 5, group);
    const ring = this.flat(this.edge, "#ffffff", 0.8, 5, group);
    group.visible = false;
    this.root.add(group);
    return { group, fill: fill.material as MeshBasicMaterial, ring };
  }

  private puppet(models: KingModels): Puppet {
    const body = new Group();
    const dressed = (gltf: GLTF): [Object3D, Parts] => {
      const model = new Group();
      const king = gltf.scene.getObjectByName("Roi_body")?.clone(true);
      if (king) {
        model.add(king);
      }
      model.traverse((child) => {
        const mesh = child as Mesh;
        if (mesh.isMesh) {
          mesh.material = this.cloth;
          // (aucun roi ne jette d'ombre vraie : seule celle du sol compte)
          mesh.castShadow = false;
          mesh.frustumCulled = false;
        }
      });
      const parts = Object.fromEntries(
        PARTS.map((name) => [
          name,
          model.getObjectByName("Roi_" + name) ?? new Object3D(),
        ])
      ) as Parts;
      for (const part of Object.values(parts)) {
        part.userData["at"] = part.position.clone();
      }
      model.rotation.x = Math.PI / 2;
      return [model, parts];
    };
    const [near, nearParts] = dressed(models.near);
    const [far, farParts] = dressed(models.far);
    body.add(near, far);
    this.root.add(body);
    const mycelium = this.flat(this.disc, MYCELIUM, 0.42, 1);
    const shadow = this.flat(this.disc, SHADOW, 0.66, 2);
    return {
      body,
      near,
      far,
      parts: [nearParts, farParts],
      mycelium,
      shadow,
      zone: this.zone(DANGER),
      squash: 1,
      speed: 0,
    };
  }

  /** Une onde : un bourrelet posé sur le sol, ses points refaits à chaque image */
  private wave(): Wave {
    const geometry = this.keep(new BufferGeometry());
    const spots = new BufferAttribute(
      new Float32Array((WAVE_SPOKES + 1) * 3 * 3),
      3
    );
    geometry.setAttribute("position", spots);
    const index: number[] = [];
    for (let k = 0; k < WAVE_SPOKES; k++) {
      const a = k * 3;
      const b = a + 3;
      index.push(a, b, a + 1, b, b + 1, a + 1);
      index.push(a + 1, b + 1, a + 2, b + 1, b + 2, a + 2);
    }
    geometry.setIndex(index);
    const mesh = this.flat(geometry, WAVE_COLOR, 0.8, 6 + FLAT_ORDER);
    mesh.frustumCulled = false;
    mesh.visible = false;
    return { mesh, spots, material: mesh.material as MeshBasicMaterial };
  }

  /** Ce qui vient d'arriver (un pas) : des bouffées, un sursaut */
  moved(events: KingEvents) {
    const { foe } = this;
    const scale = foe.scale(foe.clock);
    if (events.landed || events.stomped) {
      for (const [k, king] of foe.kings.entries()) {
        if (king.pose === "stand" && Math.abs(king.until - foe.clock) < 40) {
          this.puppets[k].speed -= 7;
          this.splash(king.x, king.y, 12, 3, scale);
        }
      }
    }
    if (events.crowned) {
      this.splash(events.crowned.x, events.crowned.y, 18, 26 * scale, scale);
      const k = foe.kings.findIndex((one) => one.real);
      if (this.puppets[k]) {
        this.puppets[k].speed -= 16;
      }
    }
    if (events.popped) {
      this.splash(events.popped.x, events.popped.y, 34, 14, 1);
    }
    if (events.vanished || events.appeared) {
      for (const king of foe.kings) {
        this.splash(king.x, king.y, 14, 10 * scale, scale);
      }
    }
    if (events.shrinking) {
      const { x, y } = foe.real;
      this.splash(x, y, GOBS, 20, 2);
    }
    if (events.died) {
      this.splash(foe.real.x, foe.real.y, 24, 6, 0.7);
    }
  }

  private splash(
    x: number,
    y: number,
    count: number,
    z: number,
    scale: number
  ) {
    const ground = this.heightAt(x, y);
    const wide = Math.sqrt(Math.max(0.3, scale));
    for (let k = 0; k < count; k++) {
      const a = Math.random() * Math.PI * 2;
      const out = (10 + Math.random() * 34) * wide;
      if (this.flying.length >= GOBS) {
        this.flying.shift();
      }
      this.flying.push({
        x,
        y: -y,
        z: ground + z,
        vx: Math.cos(a) * out,
        vy: Math.sin(a) * out,
        vz: (14 + Math.random() * 34) * wide,
        size: (1 + Math.random() * 2.2) * wide,
        life: 1,
      });
    }
  }

  render(now: number, camera: Vector3 | null) {
    const dt = frameStep(now, this.last);
    this.last = now;
    for (const [k, puppet] of this.puppets.entries()) {
      this.renderKing(puppet, this.foe.kings[k], now, dt, camera);
    }
    this.renderCaps(now);
    this.renderClouds(now);
    this.renderWaves(now);
    this.renderStems(now);
    this.renderGobs(dt);
  }

  // ---- Les rois ----

  private renderKing(
    puppet: Puppet,
    king: King | undefined,
    now: number,
    dt: number,
    camera: Vector3 | null
  ) {
    const { foe } = this;
    const hidden = foe.hidden(now);
    const age = now - foe.since;
    const fled = foe.state === "dead" && age > DEATH_TIME * 3;
    const shown = !!king && king.pose !== "gone" && hidden < 0.98 && !fled;
    puppet.body.visible = shown;
    puppet.zone.group.visible = false;
    puppet.shadow.visible = puppet.mycelium.visible = shown;
    if (!shown) {
      return;
    }
    const scale = foe.scale(now) * (1 - hidden);
    const lift = foe.lift(king, now);
    const ground = this.heightAt(king.x, king.y);
    this.spring(puppet, king, now, dt);
    const wide = scale / Math.sqrt(puppet.squash);
    puppet.body.position.set(king.x, -king.y, ground + lift);
    puppet.body.scale.set(wide, wide, scale * puppet.squash);
    puppet.body.rotation.z = king.facing;
    const away = camera
      ? Math.hypot(camera.x - king.x, camera.y + king.y, camera.z - ground)
      : 0;
    const far = away > FAR_DISTANCE * Math.max(1, scale);
    puppet.near.visible = !far;
    puppet.far.visible = far;
    this.pose(puppet.parts[far ? 1 : 0], king, now);
    // (le mycélium sous chacun ; l'ombre, sous le vrai seulement)
    const patch = foe.kings.length > 1;
    puppet.mycelium.visible = patch;
    if (patch) {
      puppet.mycelium.position.set(king.x, -king.y, ground + 0.55);
      puppet.mycelium.scale.setScalar(MYCELIUM_RADIUS * (1 - hidden));
    }
    puppet.shadow.visible = foe.shaded(king);
    if (puppet.shadow.visible) {
      const low = 1 - Math.min(0.35, lift / 130);
      puppet.shadow.position.set(
        king.x + SHADOW_ASIDE.x * scale + lift * 0.12,
        -king.y - SHADOW_ASIDE.y * scale,
        ground + 0.75
      );
      puppet.shadow.scale.set(
        SHADOW_SIZE * 1.12 * scale * low,
        SHADOW_SIZE * scale * low,
        1
      );
    }
    if (king.pose === "crouch" || king.pose === "hop") {
      const giant = foe.phase === 2;
      const t = (now - king.since) / Math.max(1, king.until - king.since);
      const share = king.pose === "crouch" ? t * 0.6 : 0.6 + t * 0.4;
      this.showZone(
        puppet.zone,
        king.to.x,
        king.to.y,
        giant ? STEP_RADIUS : LAND_RADIUS,
        share,
        now
      );
    }
  }

  private spring(puppet: Puppet, king: King, now: number, dt: number) {
    const t = Math.min(
      1,
      Math.max(0, (now - king.since) / Math.max(1, king.until - king.since))
    );
    let want = 1 + 0.025 * Math.sin(now / 330);
    if (king.pose === "crouch") {
      want = 1 - 0.3 * t;
    } else if (king.pose === "hop") {
      want = 1.04 + 0.14 * Math.abs(1 - 2 * t);
    } else if (this.foe.state === "stunned") {
      want = 0.86 + 0.05 * Math.sin(now / 90);
    } else if (this.foe.state === "flee") {
      want = 1 + 0.12 * Math.sin(now / 55);
    }
    for (let left = dt; left > 0; left -= 0.008) {
      const step = Math.min(left, 0.008);
      puppet.speed += ((want - puppet.squash) * 210 - puppet.speed * 11) * step;
      puppet.squash += puppet.speed * step;
    }
    puppet.squash = Math.min(1.45, Math.max(0.5, puppet.squash));
  }

  /** Ses bras, ses pieds, son chapeau, sa couronne (axes du modèle : haut en y) */
  private pose(parts: Parts, king: King, now: number) {
    const { foe } = this;
    const dazed = foe.state === "stunned" || foe.state === "trip";
    const running = foe.state === "flee" || foe.state === "dead";
    const turning = running ? now / 62 : now / 420;
    const step = Math.sin(turning);
    const calm = running ? 0 : Math.sin(now / 600) * 0.06;
    parts.eyes.visible = !dazed;
    parts.shut.visible = dazed;
    const up = king.pose === "hop" ? 1 : king.pose === "crouch" ? -0.4 : 0;
    parts.armL.rotation.z = up * 1.5 + calm + (running ? 0.9 + step * 0.4 : 0);
    parts.armR.rotation.z = -parts.armL.rotation.z;
    parts.footL.rotation.x = running ? step * 0.8 : 0;
    parts.footR.rotation.x = running ? -step * 0.8 : 0;
    // (il souffle ses spores : le chapeau se soulève)
    const tilt = dazed ? Math.sin(now / 160) * 0.12 : calm * 0.6;
    parts.cap.rotation.z = tilt;
    parts.cap.rotation.x = king.pose === "crouch" ? 0.14 : 0;
    // (minuscule : sa couronne lui tombe sur les yeux, et ballotte)
    const loose = foe.phase === 3 || foe.state === "dead" ? 1 : 0;
    const home = parts.crown.userData["at"] as Vector3;
    parts.crown.scale.setScalar(1 + (CROWN_LOOSE - 1) * loose);
    parts.crown.position.set(
      home.x,
      home.y - 3.4 * loose + (running ? Math.abs(step) * 1.1 : 0),
      home.z + 2.2 * loose
    );
    parts.crown.rotation.set(0.24 * loose, 0, loose * step * 0.12 + tilt);
    parts.body.rotation.x = foe.state === "trip" ? 1.1 : running ? 0.2 : 0;
  }

  // ---- Le sol ----

  private showZone(
    zone: Zone,
    x: number,
    y: number,
    radius: number,
    t: number,
    now: number
  ) {
    zone.group.visible = true;
    zone.group.position.set(x, -y, this.heightAt(x, y) + 0.9);
    zone.group.scale.setScalar(radius);
    zone.ring.visible = t < 1;
    zone.ring.scale.setScalar(Math.max(0.05, 1 - t));
    zone.fill.opacity =
      0.26 + 0.12 * Math.sin(now / (40 + 80 * Math.max(0, 1 - t)));
  }

  private place(
    mesh: InstancedMesh,
    k: number,
    wide: number,
    tall = wide,
    turn = 0
  ) {
    this.size.set(wide, wide, tall);
    this.turn.setFromAxisAngle(this.up, turn);
    mesh.setMatrixAt(k, this.matrix.compose(this.spot, this.turn, this.size));
  }

  private renderCaps(now: number) {
    const { caps } = this.foe;
    const out = caps.out(now);
    this.caps.visible = out > 0;
    if (out <= 0) {
      return;
    }
    // (ils sortent d'un coup, un peu trop haut, puis se posent)
    const pop = out < 1 ? out * (1.7 - 0.7 * out) : 1;
    for (let k = 0; k < CAPS; k++) {
      if (k >= caps.count) {
        this.spot.set(0, 0, 0);
        this.place(this.caps, k, 0);
        continue;
      }
      const cap = caps.cap(k);
      const since = now - caps.pressed.at;
      const pressed =
        caps.pressed.cap === k && since >= 0 && since < 600
          ? Math.exp(-since / 170) * Math.cos(since / 45) * 0.55
          : 0;
      this.spot.set(
        cap.x,
        -cap.y,
        this.heightAt(cap.x, cap.y) + 6 * (pop - 1) + 0.2
      );
      this.place(
        this.caps,
        k,
        (0.4 + 0.6 * pop) * (1 + pressed * 0.25),
        Math.max(0.1, pop * (1 - pressed)),
        k * 1.7
      );
    }
    this.caps.instanceMatrix.needsUpdate = true;
  }

  private renderClouds(now: number) {
    const { list } = this.foe.clouds;
    let any = false;
    for (const [k, zone] of this.clouds.entries()) {
      const cloud = list[k];
      zone.group.visible = false;
      const grown = cloud
        ? Math.min(1, Math.max(0, (now - cloud.at) / 260)) *
          Math.min(1, Math.max(0, (cloud.until - now) / 420))
        : 0;
      if (cloud) {
        any = true;
        const t = (now - cloud.from) / Math.max(1, cloud.at - cloud.from);
        this.showZone(zone, cloud.x, cloud.y, cloud.r, Math.min(1, t), now);
      }
      for (let i = 0; i < PUFFS_PER_CLOUD; i++) {
        const a = i * 2.4 + now / 1600;
        const away = cloud
          ? cloud.r * 0.72 * Math.sqrt(i / PUFFS_PER_CLOUD)
          : 0;
        const bob = Math.sin(now / 320 + i * 1.9);
        const size = cloud ? cloud.r * (0.3 + 0.05 * bob) * grown : 0;
        this.spot.set(
          (cloud?.x ?? 0) + Math.cos(a) * away,
          -(cloud?.y ?? 0) + Math.sin(a) * away,
          (cloud ? this.heightAt(cloud.x, cloud.y) : 0) +
            size * (0.75 + 0.25 * bob)
        );
        this.place(this.puffs, k * PUFFS_PER_CLOUD + i, size, size * 0.85);
      }
    }
    this.puffs.visible = any;
    this.puffs.instanceMatrix.needsUpdate = true;
  }

  private renderWaves(now: number) {
    for (const [k, { mesh, spots, material }] of this.waves.entries()) {
      const wave = this.foe.waves[k];
      mesh.visible = !!wave;
      if (!wave) {
        continue;
      }
      const r = Math.max(1, (now - wave.at) * KING_WAVE_SPEED);
      const fade = Math.max(0, 1 - r / wave.reach);
      const tall = 3 + 3 * fade;
      for (let s = 0; s <= WAVE_SPOKES; s++) {
        const a = (s / WAVE_SPOKES) * Math.PI * 2;
        for (const [i, [out, up]] of (
          [
            [4, 0.4],
            [0, tall],
            [-9, 0.4],
          ] as const
        ).entries()) {
          const x = wave.x + Math.cos(a) * Math.max(0.5, r + out);
          const y = wave.y + Math.sin(a) * Math.max(0.5, r + out);
          spots.setXYZ(s * 3 + i, x, -y, this.heightAt(x, y) + up);
        }
      }
      spots.needsUpdate = true;
      material.opacity = 0.4 + 0.45 * fade;
    }
  }

  /** L'herbe monte autour du kart, puis redescend quand c'est fini */
  private renderStems(now: number) {
    const grown = this.foe.grown(now);
    if (grown === this.stemsShown) {
      return;
    }
    this.stemsShown = grown;
    const next = [0, 0, 0];
    for (const stem of this.foe.forest.stems) {
      this.spot.set(stem.x, -stem.y, this.heightAt(stem.x, stem.y) - 0.3);
      this.place(
        this.stems[stem.kind],
        next[stem.kind]++,
        Math.max(0.001, 0.3 + 0.7 * grown) * (grown > 0 ? 1 : 0.001),
        Math.max(0.001, grown * stem.tall),
        stem.turn
      );
    }
    for (const mesh of this.stems) {
      mesh.visible = grown > 0;
      mesh.instanceMatrix.needsUpdate = true;
    }
  }

  private renderGobs(dt: number) {
    for (let k = this.flying.length - 1; k >= 0; k--) {
      const gob = this.flying[k];
      gob.life -= dt * 0.9;
      gob.vz -= 46 * dt;
      gob.vx *= 1 - 1.6 * dt;
      gob.vy *= 1 - 1.6 * dt;
      gob.x += gob.vx * dt;
      gob.y += gob.vy * dt;
      gob.z += gob.vz * dt;
      if (gob.life <= 0) {
        this.flying.splice(k, 1);
      }
    }
    this.gobs.visible = this.flying.length > 0;
    for (let k = 0; k < GOBS; k++) {
      const gob = this.flying[k];
      if (gob) {
        this.spot.set(gob.x, gob.y, gob.z);
      }
      this.place(this.gobs, k, gob ? gob.size * Math.min(1, gob.life * 2) : 0);
    }
    this.gobs.instanceMatrix.needsUpdate = true;
  }

  dispose() {
    this.root.removeFromParent();
    for (const mesh of [this.caps, this.puffs, this.gobs, ...this.stems]) {
      mesh.dispose();
    }
    for (const one of [...this.geometries, ...this.materials]) {
      one.dispose();
    }
  }
}
