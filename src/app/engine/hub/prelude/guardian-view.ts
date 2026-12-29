import {
  BoxGeometry,
  BufferGeometry,
  CircleGeometry,
  Color,
  DataTexture,
  DodecahedronGeometry,
  DoubleSide,
  Group,
  Mesh,
  Object3D,
  MeshBasicMaterial,
  MeshToonMaterial,
  NearestFilter,
  OctahedronGeometry,
  PlaneGeometry,
  RingGeometry,
  Scene,
} from "three";
import {
  BODY_HEIGHT,
  BOULDER_RADIUS,
  BOULDER_WARN,
  Guardian,
  SHOCK_BAND,
  SHOCK_REACH,
  SLAM_WINDUP,
} from "./guardian";

/**
 * Le Gardien de la cuvette dessiné (guardian.ts dit où il est) : un golem de grès
 * low poly dans le style toon de l'île (deux paliers de lumière, comme le Serpent des
 * sables), des cristaux turquoise sur le dos et les épaules (ses points faibles, qui
 * brillent quand il titube), deux yeux. Au sol : la bande rouge de sa charge, l'onde
 * de sa frappe (un anneau qui clignote à sa portée tant qu'il lève les poings, puis
 * l'onde : un anneau qui s'élargit), les ombres orange de ses rochers et les
 * rochers qui tombent.
 *
 * Tout est fait au début du combat (compilé avec les objets de la course :
 * hub.service.ts raceAdded), rien ensuite : les parties cachées le sont par leur
 * visibilité. Environ 600 triangles, une vingtaine d'appels.
 */

const SAND = "#c99a5e";
const SAND_DARK = "#9a6c3c";
const MOSS = "#6f8a3a";
const CRYSTAL = new Color("#4fe0d2");
const CRYSTAL_BRIGHT = new Color("#c8fff8");
const EYE = "#ffd75a";
const DANGER = "#ff4a2a";
const SHADOW = "#ff8a3d";
/** Les rochers dessinés au plus */
const BOULDERS = 3;
/** Ils tombent de si haut (px) */
const DROP = 220;

let RAMP: DataTexture | null = null;

function ramp(): DataTexture {
  if (!RAMP) {
    const levels = [120, 255];
    RAMP = new DataTexture(
      new Uint8Array(levels.flatMap((value) => [value, value, value, 255])),
      levels.length,
      1
    );
    RAMP.minFilter = RAMP.magFilter = NearestFilter;
    RAMP.needsUpdate = true;
  }
  return RAMP;
}

function toon(color: string): MeshToonMaterial {
  return new MeshToonMaterial({ color, gradientMap: ramp() });
}

function flat(color: string, order: number): MeshBasicMaterial {
  const material = new MeshBasicMaterial({
    color,
    transparent: true,
    opacity: 0.5,
    depthWrite: false,
    side: DoubleSide,
  });
  void order;
  return material;
}

export class GuardianView {
  private readonly root = new Group();
  private readonly body = new Group();
  private readonly crystals: Mesh[] = [];
  private readonly crystalMaterial: MeshBasicMaterial;
  private readonly arms: Group[] = [];
  private readonly band: Mesh;
  private readonly shock: Mesh;
  /** L'alerte de la frappe : un anneau qui clignote à la portée de l'onde */
  private readonly warn: Mesh;
  private readonly shadows: Mesh[] = [];
  private readonly rocks: Mesh[] = [];
  private readonly materials: { dispose(): void }[] = [];
  private readonly geometries: { dispose(): void }[] = [];

  constructor(
    scene: Scene,
    private readonly foe: Guardian,
    private readonly heightAt: (x: number, y: number) => number
  ) {
    const sand = this.keep(toon(SAND));
    const dark = this.keep(toon(SAND_DARK));
    const moss = this.keep(toon(MOSS));
    this.crystalMaterial = this.keep(
      new MeshBasicMaterial({ color: CRYSTAL.clone() })
    );
    const eye = this.keep(new MeshBasicMaterial({ color: EYE }));
    const rock = this.geom(new DodecahedronGeometry(1, 0));
    const cube = this.geom(new BoxGeometry(1, 1, 1));
    const gem = this.geom(new OctahedronGeometry(1, 0));
    const part = (
      geometry: BufferGeometry,
      material: MeshToonMaterial | MeshBasicMaterial,
      sx: number,
      sy: number,
      sz: number,
      x: number,
      y: number,
      z: number,
      parent: Group
    ): Mesh => {
      const mesh = new Mesh(geometry, material);
      mesh.scale.set(sx, sy, sz);
      mesh.position.set(x, y, z);
      parent.add(mesh);
      return mesh;
    };
    // Le corps : le tronc (un gros rocher), le bassin, la tête, la mousse sur le dos
    // (le modèle regarde vers +y local)
    part(rock, sand, 20, 16, 18, 0, 0, 30, this.body);
    part(rock, dark, 15, 12, 9, 0, 0, 14, this.body);
    part(rock, sand, 9, 8, 8, 0, 6, 47, this.body);
    part(rock, moss, 14, 7, 5, 0, -8, 44, this.body);
    for (const side of [-1, 1]) {
      part(cube, eye, 2.2, 1, 1.6, side * 3.4, 13.4, 48, this.body);
      // (les jambes : deux blocs)
      part(cube, dark, 8, 9, 14, side * 9, 0, 7, this.body);
      // (les bras : épaule, avant-bras, poing ; ils pivotent à l'épaule)
      const arm = new Group();
      arm.position.set(side * 21, 0, 38);
      part(rock, sand, 8, 7, 8, 0, 0, 0, arm);
      part(cube, dark, 7, 7, 18, side * 2, 2, -13, arm);
      part(rock, sand, 9, 9, 8, side * 2, 4, -25, arm);
      this.body.add(arm);
      this.arms.push(arm);
      // (un cristal sur chaque épaule)
      this.crystals.push(
        part(
          gem,
          this.crystalMaterial,
          3.5,
          3.5,
          7,
          side * 19,
          -3,
          47,
          this.body
        )
      );
    }
    // (trois cristaux sur le dos)
    for (const [x, z] of [
      [-6, 38],
      [0, 42],
      [6, 36],
    ]) {
      this.crystals.push(
        part(gem, this.crystalMaterial, 3, 3, 6.5, x, -15, z, this.body)
      );
    }
    this.root.add(this.body);
    // Au sol : la charge, l'onde, les ombres des rochers et les rochers
    const bandMaterial = this.keep(flat(DANGER, 1));
    this.band = new Mesh(this.geom(new PlaneGeometry(1, 1)), bandMaterial);
    this.band.renderOrder = 2;
    this.band.visible = false;
    scene.add(this.band);
    const shockMaterial = this.keep(flat(DANGER, 2));
    shockMaterial.opacity = 0.7;
    this.shock = new Mesh(
      this.geom(new RingGeometry(0.86, 1, 40)),
      shockMaterial
    );
    this.shock.renderOrder = 2;
    this.shock.visible = false;
    scene.add(this.shock);
    const warnMaterial = this.keep(flat(DANGER, 2));
    this.warn = new Mesh(
      this.geom(new RingGeometry(0.93, 1, 56)),
      warnMaterial
    );
    this.warn.renderOrder = 2;
    this.warn.visible = false;
    scene.add(this.warn);
    const shadowMaterial = this.keep(flat(SHADOW, 2));
    const disc = this.geom(new CircleGeometry(BOULDER_RADIUS, 20));
    for (let k = 0; k < BOULDERS; k++) {
      const shadow = new Mesh(disc, shadowMaterial);
      shadow.renderOrder = 2;
      shadow.visible = false;
      scene.add(shadow);
      this.shadows.push(shadow);
      const boulder = new Mesh(rock, dark);
      boulder.scale.setScalar(11);
      boulder.visible = false;
      scene.add(boulder);
      this.rocks.push(boulder);
    }
    scene.add(this.root);
  }

  /** Avant le combat : son corps seul, le devant vers -y du monde (boss-waiting.ts) */
  static waiting(arena: { x: number; y: number; radius: number }): Object3D {
    const view = new GuardianView(new Scene(), new Guardian(arena, 0), () => 0);
    const all = new Group();
    view.body.rotation.z = Math.PI;
    all.add(view.body);
    return all;
  }

  private keep<T extends { dispose(): void }>(material: T): T {
    this.materials.push(material);
    return material;
  }

  private geom<T extends { dispose(): void }>(geometry: T): T {
    this.geometries.push(geometry);
    return geometry;
  }

  render(now: number) {
    const foe = this.foe;
    const ground = this.heightAt(foe.x, foe.y);
    const share = foe.windupShare(now);
    const weak = foe.weak() && foe.hp > 0;
    // Le corps : penché en avant quand il se ramasse, de travers quand il titube,
    // couché à terre une fois battu
    this.root.position.set(foe.x, -foe.y, ground);
    this.root.rotation.z = foe.facing + Math.PI;
    let tilt = 0;
    let roll = 0;
    if (foe.hp <= 0) {
      tilt = 1.35;
    } else if (foe.state === "windup") {
      tilt = -0.35 * share;
    } else if (foe.state === "charge") {
      tilt = -0.45;
    } else if (weak) {
      roll = Math.sin(now / 160) * 0.18;
      tilt = 0.2;
    } else if (foe.state === "wake") {
      tilt = 0.6 * (1 - Math.min(1, (now - foe.since) / 1600));
    }
    this.body.rotation.set(tilt, roll, 0);
    this.body.position.z =
      foe.state === "charge" ? Math.abs(Math.sin(now / 60)) * 3 : 0;
    // (les bras : levés pour frapper, en arrière pour charger, ballants sonné)
    const raise =
      foe.state === "slam"
        ? share > 0
          ? share * 2.4
          : 0
        : foe.state === "windup"
          ? -0.6 * share
          : 0;
    for (const [k, arm] of this.arms.entries()) {
      arm.rotation.x = weak ? Math.sin(now / 200 + k) * 0.4 : raise;
    }
    // (les cristaux : ils brillent quand il est sonné)
    const pulse = weak ? 0.5 + 0.5 * Math.sin(now / 90) : 0;
    this.crystalMaterial.color.copy(CRYSTAL).lerp(CRYSTAL_BRIGHT, pulse);
    for (const crystal of this.crystals) {
      crystal.scale.z = (weak ? 8 : 6.5) * (1 + pulse * 0.15);
    }
    // La bande de la charge : du golem au bout de sa course
    if (foe.state === "windup" && foe.hp > 0) {
      const dx = foe.goal.x - foe.x;
      const dy = foe.goal.y - foe.y;
      const length = Math.hypot(dx, dy);
      this.band.visible = length > 1;
      this.band.position.set(
        (foe.x + foe.goal.x) / 2,
        -(foe.y + foe.goal.y) / 2,
        ground + 1.2
      );
      this.band.scale.set(BODY_HEIGHT * 0.9, length, 1);
      this.band.rotation.set(0, 0, Math.atan2(-dx, -dy));
      (this.band.material as MeshBasicMaterial).opacity = 0.25 + 0.35 * share;
    } else {
      this.band.visible = false;
    }
    // L'alerte de la frappe : tant qu'il lève les poings, l'anneau de la portée de
    // l'onde clignote autour de lui, de plus en plus vite
    const lifting =
      foe.state === "slam" && foe.hp > 0 && now - foe.since < SLAM_WINDUP;
    this.warn.visible = lifting;
    if (lifting) {
      const age = (now - foe.since) / SLAM_WINDUP;
      this.warn.position.set(foe.x, -foe.y, ground + 1.3);
      const outer = SHOCK_REACH + SHOCK_BAND;
      this.warn.scale.set(outer, outer, 1);
      const blink = 0.5 + 0.5 * Math.sin(now / (130 - 70 * age));
      (this.warn.material as MeshBasicMaterial).opacity = 0.25 + 0.5 * blink;
    }
    // L'onde de la frappe
    const r = foe.shockRadius(now);
    this.shock.visible = r > 0;
    if (r > 0) {
      this.shock.position.set(
        foe.shock.x,
        -foe.shock.y,
        this.heightAt(foe.shock.x, foe.shock.y) + 1.5
      );
      const outer = r + SHOCK_BAND;
      this.shock.scale.set(outer, outer, 1);
    }
    // Les rochers : leur ombre, eux qui tombent
    for (let k = 0; k < BOULDERS; k++) {
      const boulder = foe.boulders[k];
      const shadow = this.shadows[k];
      const rock = this.rocks[k];
      shadow.visible = rock.visible = !!boulder;
      if (!boulder) {
        continue;
      }
      const z = this.heightAt(boulder.x, boulder.y);
      shadow.position.set(boulder.x, -boulder.y, z + 1);
      const left = Math.max(0, boulder.at - now);
      const t = 1 - Math.min(1, left / BOULDER_WARN);
      shadow.scale.setScalar(0.4 + 0.6 * t);
      rock.position.set(
        boulder.x,
        -boulder.y,
        z + 8 + DROP * (1 - t) * (1 - t)
      );
      rock.rotation.set(now / 300, now / 410, 0);
    }
  }

  dispose() {
    this.root.removeFromParent();
    this.band.removeFromParent();
    this.shock.removeFromParent();
    this.warn.removeFromParent();
    for (const mesh of [...this.shadows, ...this.rocks]) {
      mesh.removeFromParent();
    }
    for (const material of this.materials) {
      material.dispose();
    }
    for (const geometry of this.geometries) {
      geometry.dispose();
    }
  }
}
