import {
  BufferGeometry,
  DoubleSide,
  Group,
  InstancedMesh,
  Mesh,
  MeshBasicMaterial,
  Object3D,
  Quaternion,
  Scene,
} from "three";
import { HUB_LIGHT, litByHub } from "../hub-light";
import { chestBox, chestLid } from "../islets/islet-models";
import { airMaterial, airMesh } from "../progression/draft-view";
import {
  BRUMEVASE,
  FROG_IDOL,
  HERON_CHEST,
  LAGOON_LEVEL,
  TOWER,
  brumevaseLanterns,
} from "./brumevase-layout";
import {
  FIREFLY,
  GREEN_HALO,
  WARM_HALO,
  farVillageModel,
  flyingHeronModel,
  gatesModel,
  haloDisc,
  housesModel,
  idolModel,
  isletModel,
  mistDisc,
  quayModel,
  towerModel,
} from "./brumevase-models";

/**
 * Les Pilotis de Brumevase, dessinés : chaque morceau de près, ou sa silhouette dans la
 * scène lointaine (les passerelles : hub-decks.ts) ; la nuit, un halo autour de chaque
 * lanterne et des lucioles ; toujours un peu de brume au ras de l'eau, davantage la nuit.
 * La matière des îlots et celle de l'air, tout dans les scènes dès le chargement : rien
 * à compiler en jeu, rien d'alloué par image.
 */

/** Les bêtes, les halos et la brume ne se voient que d'ici là (px) */
const DETAIL = 1500;
const CHEST_SCALE = 0.62;
/** Les halos s'allument à partir de là (la nuit, 0..1) */
const DUSK = 0.05;
const FLIES = 46;
const HERONS = 2;
/** Les nappes de brume : x, y (carte), rayon */
const MISTS: readonly (readonly [number, number, number])[] = [
  [8120, 18_690, 120],
  [8260, 18_800, 105],
  [8430, 18_690, 130],
  [8600, 18_660, 115],
  [8700, 18_760, 120],
  [8790, 18_420, 125],
  [8880, 18_640, 95],
  [8030, 18_560, 95],
];

interface Shown {
  x: number;
  y: number;
  reach: number;
  near: Group;
  far: Mesh | null;
}

export class BrumevaseView {
  private readonly wood: MeshBasicMaterial;
  private readonly glow = airMaterial();
  private readonly fog = airMaterial();
  private readonly shown: Shown[] = [];
  private readonly geometries: BufferGeometry[] = [];
  private readonly lanterns = brumevaseLanterns();
  private readonly halos: InstancedMesh;
  private readonly mists: InstancedMesh;
  private readonly herons: Mesh[] = [];
  private readonly lid: Mesh;
  private readonly spot = new Object3D();
  private time = 0;

  constructor(
    private readonly scene: Scene,
    private readonly farScene: Scene,
    private readonly reach: number,
    private readonly found: () => boolean
  ) {
    this.wood = litByHub(
      new MeshBasicMaterial({ vertexColors: true, side: DoubleSide })
    );
    this.wood.name = "islets";
    const { x, y } = BRUMEVASE;
    // (deux moitiés : la caméra au milieu n'en dessine souvent qu'une)
    this.put(
      "ouest",
      [x, y, 0],
      480,
      [housesModel((house) => house.x < x - 60)],
      farVillageModel()
    );
    this.put(
      "est",
      [x, y, 0],
      480,
      [housesModel((house) => house.x >= x - 60), quayModel(), gatesModel()],
      gatesModel(true)
    );
    this.put(
      "vigie",
      [TOWER.x, TOWER.y, 0],
      60,
      [towerModel()],
      towerModel(true)
    );
    this.put(
      "croa",
      [FROG_IDOL.x, FROG_IDOL.y, FROG_IDOL.top],
      40,
      [idolModel()],
      idolModel(true)
    );
    this.lid = new Mesh(this.keep(chestLid()), this.wood);
    this.put("ilot", [x, y, 0], 520, [isletModel()], null).add(this.chest());
    const heron = this.keep(flyingHeronModel());
    for (let k = 0; k < HERONS; k++) {
      const mesh = new Mesh(heron, this.wood);
      mesh.name = "brumevase-heron";
      mesh.rotation.order = "ZYX";
      scene.add(mesh);
      this.herons.push(mesh);
    }
    this.halos = airMesh(
      haloDisc(),
      this.glow,
      this.lanterns.length + FLIES,
      "brumevase-halos"
    );
    this.mists = airMesh(mistDisc(), this.fog, MISTS.length, "brumevase-brume");
    for (const [k, { green }] of this.lanterns.entries()) {
      this.halos.setColorAt(k, green ? GREEN_HALO : WARM_HALO);
    }
    for (let k = 0; k < FLIES; k++) {
      this.halos.setColorAt(this.lanterns.length + k, FIREFLY);
    }
    this.mists.renderOrder = 4;
    this.halos.renderOrder = 5;
    scene.add(this.mists, this.halos);
  }

  private chest(): Group {
    const { x, y, z, way } = HERON_CHEST;
    const chest = new Group();
    chest.position.set(x - BRUMEVASE.x, BRUMEVASE.y - y, z);
    chest.rotation.z = ((way - 90) * Math.PI) / 180;
    chest.scale.setScalar(CHEST_SCALE);
    this.lid.position.set(6.5, 0, 8);
    chest.add(new Mesh(this.keep(chestBox()), this.wood), this.lid);
    return chest;
  }

  private put(
    name: string,
    [x, y, z]: readonly [number, number, number],
    reach: number,
    models: readonly BufferGeometry[],
    away: BufferGeometry | null
  ): Group {
    const near = new Group();
    for (const model of models) {
      near.add(new Mesh(this.keep(model), this.wood));
    }
    const far = away ? new Mesh(this.keep(away), this.wood) : null;
    for (const one of [near, far]) {
      if (one) {
        one.name = `brumevase-${name}`;
        one.position.set(x, -y, z);
      }
    }
    this.scene.add(near);
    if (far) {
      this.farScene.add(far);
    }
    this.shown.push({ x, y, reach, near, far });
    return near;
  }

  /** Une image : la caméra (sa place sur la carte, son orientation : les halos lui font face) */
  render(
    dt: number,
    cameraX: number,
    cameraY: number,
    facing: Quaternion | null = null
  ) {
    this.time += dt;
    for (const { x, y, reach, near, far } of this.shown) {
      near.visible = Math.hypot(cameraX - x, cameraY - y) < this.reach - reach;
      if (far) {
        far.visible = !near.visible;
      }
    }
    const open = this.found() ? 1.9 : 0;
    this.lid.rotation.y +=
      (open - this.lid.rotation.y) * (1 - Math.exp(-dt * 5));
    const away = Math.hypot(cameraX - BRUMEVASE.x, cameraY - BRUMEVASE.y);
    const close = away < Math.min(DETAIL, this.reach);
    const night = Math.min(1, Math.max(0, HUB_LIGHT.uNight.value));
    for (const [k, mesh] of this.herons.entries()) {
      mesh.visible = close;
      if (close) {
        this.soar(mesh, k);
      }
    }
    this.mists.visible = close;
    if (close) {
      this.drift(night);
    }
    this.halos.visible = close && night > DUSK;
    if (this.halos.visible) {
      this.shine(night, facing);
    }
  }

  /** Un héron fait le tour de la lagune, sans se presser */
  private soar(mesh: Mesh, k: number) {
    const a = this.time * (0.16 + 0.03 * k) + k * 2.7;
    const [rx, ry] = [330 - 90 * k, 150 + 40 * k];
    mesh.position.set(
      8440 + Math.cos(a) * rx,
      -18_620 + Math.sin(a) * ry,
      112 + 26 * k + 14 * Math.sin(this.time * 0.31 + k)
    );
    // (le bec dans le sens du tour, penché vers le milieu, ses ailes qui battent un peu)
    mesh.rotation.set(
      0,
      -0.22 + 0.1 * Math.sin(this.time * 2.2 + k),
      Math.atan2(Math.cos(a) * ry, -Math.sin(a) * rx) - Math.PI / 2
    );
  }

  /** La brume glisse au ras de l'eau : de gris clair le jour à bleu sombre la nuit */
  private drift(night: number) {
    const { spot, time } = this;
    this.fog.color.setRGB(
      0.9 - 0.62 * night,
      0.95 - 0.6 * night,
      0.93 - 0.5 * night
    );
    this.fog.opacity = 0.5 + 0.5 * night;
    for (const [k, [x, y, r]] of MISTS.entries()) {
      const own = k * 1.9;
      spot.position.set(
        x + 34 * Math.sin(time * 0.05 + own),
        -y + 22 * Math.cos(time * 0.043 + own),
        LAGOON_LEVEL + 2.6 + (k % 3) * 1.7
      );
      spot.quaternion.identity();
      spot.scale.set(r * (1 + 0.1 * Math.sin(time * 0.11 + own)), r * 0.7, 1);
      spot.updateMatrix();
      this.mists.setMatrixAt(k, spot.matrix);
    }
    this.mists.instanceMatrix.needsUpdate = true;
  }

  /** Les halos des lanternes, un souffle de flamme ; les lucioles, qui s'éteignent */
  private shine(night: number, facing: Quaternion | null) {
    const { spot, time, lanterns } = this;
    this.glow.opacity = Math.min(1, night * 1.15);
    if (facing) {
      spot.quaternion.copy(facing);
    } else {
      spot.quaternion.identity();
    }
    for (const [k, { x, y, z, size }] of lanterns.entries()) {
      spot.position.set(x, -y, z);
      spot.scale.setScalar(
        size *
          (1 +
            0.06 * Math.sin(time * 3.1 + k * 1.7) +
            0.03 * Math.sin(time * 7.3 + k))
      );
      spot.updateMatrix();
      this.halos.setMatrixAt(k, spot.matrix);
    }
    for (let k = 0; k < FLIES; k++) {
      const own = (k * 0.618_034) % 1;
      const side = (k * 0.754_878) % 1;
      const t = time * (0.22 + 0.2 * own) + k * 5;
      spot.position.set(
        7960 + 900 * own + 26 * Math.sin(t) + 9 * Math.sin(t * 2.7),
        -(18_470 + 370 * side) + 22 * Math.cos(t * 0.8),
        LAGOON_LEVEL + 9 + 26 * side * own + 6 * Math.sin(t * 1.6)
      );
      const blink = Math.sin(time * (0.9 + own) + k * 2.1);
      spot.scale.setScalar(3.4 * Math.max(0.001, Math.min(1, blink * 2.2)));
      spot.updateMatrix();
      this.halos.setMatrixAt(lanterns.length + k, spot.matrix);
    }
    this.halos.instanceMatrix.needsUpdate = true;
  }

  private keep(geometry: BufferGeometry): BufferGeometry {
    this.geometries.push(geometry);
    return geometry;
  }

  dispose() {
    for (const { near, far } of this.shown) {
      near.removeFromParent();
      far?.removeFromParent();
    }
    for (const mesh of [...this.herons, this.halos, this.mists]) {
      mesh.removeFromParent();
    }
    for (const mesh of [this.halos, this.mists]) {
      mesh.geometry.dispose();
      mesh.dispose();
    }
    for (const geometry of this.geometries) {
      geometry.dispose();
    }
    this.glow.dispose();
    this.fog.dispose();
    this.wood.dispose();
  }
}
