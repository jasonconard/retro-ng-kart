import {
  type BufferGeometry,
  Color,
  Group,
  type InstancedMesh,
  Mesh,
  type MeshBasicMaterial,
  Object3D,
  type Scene,
} from "three";
import { haloDisc } from "../brumevase/brumevase-models";
import { HUB_LIGHT } from "../hub-light";
import { airMaterial, airMesh } from "../progression/draft-view";
import { villagerModel } from "../hub-props";
import { lowPoly } from "../progression/climb-models";
import { tinyMaterial } from "../tiny/tiny-village-view";
import { alongLoop } from "../village/village-folk";
import { STROLLERS } from "./fair-folk";
import {
  CAROUSEL,
  FAIR,
  FIELDS,
  FLOOR,
  HUB_Z,
  RAMP,
  TARGET,
  TENT,
  WHEEL,
} from "./fair-layout";
import {
  WHEEL_HALOS,
  alleyModel,
  barsModel,
  cabinModel,
  carouselBase,
  carouselModel,
  crowdModel,
  pinModel,
  rampModel,
  targetModel,
  tentModel,
  tulipHeads,
  tulipRows,
  wheelModel,
  wheelStand,
} from "./fair-models";
import { type Cabin, type FairRides, barsOpen, cabinAt } from "./fair-rides";
import type { Quilles } from "./quilles";

/**
 * La Foire aux Mille Ampoules, dessinée : chaque pièce de près, ou sa silhouette dans la
 * scène lointaine (la grande roue y tourne aussi, on la voit de très loin). La matière des
 * îlots pour tout ; tout est dans les scènes dès le chargement : rien à compiler en jeu.
 */

/** La foule, les fleurs une à une, les quilles, les barres : d'aussi près (px) */
const FOLK_SEEN = 620;
const HEADS_SEEN = 430;
const BARS_SEEN = 380;
/** Le milieu d'une quille au-dessus de son pied, son rayon à cet endroit (px) */
const PIN_MIDDLE = 4;
const PIN_BELLY = 2;
/** Les barres baissées disparaissent dans le plancher (px) */
const BARS_DOWN = 5;
/** Les halos de la roue s'allument à partir de là (la nuit, 0..1) */
const DUSK = 0.05;

interface Shown {
  x: number;
  y: number;
  reach: number;
  near: Group;
  far: Mesh | null;
}

export class FairView {
  private readonly material: MeshBasicMaterial;
  private readonly geometries: BufferGeometry[] = [];
  private readonly shown: Shown[] = [];
  private readonly wheel: Mesh;
  private readonly wheelFar: Mesh;
  private readonly wheelPlace: Shown;
  private readonly cabins: Mesh[];
  private readonly bars: Mesh[];
  private readonly carousel: Mesh;
  private readonly pins: Mesh[];
  private readonly glow = airMaterial();
  private readonly halos: readonly InstancedMesh[];
  private readonly crowd: Mesh;
  private readonly strollers: Mesh[];
  private readonly heads: Mesh[];
  private readonly cabin: Cabin = { u: 0, z: 0 };
  private readonly step = { x: 0, y: 0, rotation: 0 };
  private time = 0;

  constructor(
    private readonly scene: Scene,
    private readonly farScene: Scene,
    private readonly reach: number,
    private readonly rides: FairRides,
    private readonly quilles: Quilles
  ) {
    this.material = tinyMaterial();
    this.put("alley", [FAIR.x, FAIR.y, FLOOR], 460, alleyModel);
    this.wheelPlace = this.put(
      "wheel",
      [WHEEL.x, WHEEL.y, FLOOR],
      150,
      wheelStand
    );
    this.wheel = this.mesh(wheelModel(), "wheel");
    this.wheelFar = this.mesh(wheelModel(true), "wheel-far");
    for (const one of [this.wheel, this.wheelFar]) {
      one.position.z = HUB_Z - FLOOR;
    }
    this.wheelPlace.near.add(this.wheel);
    this.wheelPlace.far!.add(this.wheelFar);
    this.halos = this.lightWheel();
    const baskets = Array.from({ length: 6 }, (_, k) =>
      this.keep(cabinModel(k))
    );
    const bars = this.keep(barsModel());
    this.cabins = Array.from(
      { length: WHEEL.cabins },
      (_, k) => new Mesh(baskets[k % baskets.length], this.material)
    );
    this.bars = this.cabins.map(() => new Mesh(bars, this.material));
    this.wheelPlace.near.add(...this.cabins, ...this.bars);

    const turning = this.put(
      "carousel",
      [CAROUSEL.x, CAROUSEL.y, FLOOR],
      60,
      carouselModel
    );
    this.carousel = turning.near.children[0] as Mesh;
    turning.near.add(this.mesh(carouselBase(), "carousel-base"));

    const tent = this.put("tent", [TENT.x, TENT.y, FLOOR], 80, tentModel);
    const pin = this.keep(pinModel());
    this.pins = quilles.pins.map((one) => {
      const mesh = new Mesh(pin, this.material);
      mesh.position.set(one.x - TENT.x, TENT.y - one.y, 0.5);
      mesh.rotation.order = "ZYX";
      tent.near.add(mesh);
      return mesh;
    });

    this.put("ramp", [0, 0, 0], 60, rampModel, RAMP.b);
    this.put("target", [TARGET.x, TARGET.y, TARGET.z], 90, targetModel);
    this.heads = FIELDS.map((field, k) => {
      const place = this.put(
        `tulips-${k}`,
        [field.x, field.y, field.z],
        170,
        (far) => tulipRows(field, far)
      );
      const heads = this.mesh(tulipHeads(field), "tulips");
      place.near.add(heads);
      return heads;
    });

    this.crowd = this.mesh(crowdModel(), "fair-crowd");
    this.crowd.position.set(FAIR.x, -FAIR.y, FLOOR);
    this.strollers = STROLLERS.map(({ look, size }) => {
      const mesh = this.mesh(
        lowPoly((b) => {
          villagerModel(b, look);
          b.resize(0, size);
        }),
        "fair-stroller"
      );
      scene.add(mesh);
      return mesh;
    });
    scene.add(this.crowd);
  }

  /** Un halo par ampoule de la roue, de près comme de loin : ils tournent avec elle */
  private lightWheel(): InstancedMesh[] {
    const disc = this.keep(haloDisc());
    const spot = new Object3D();
    // (le disque debout, dans le plan de la roue)
    spot.rotation.x = Math.PI / 2;
    return [this.wheel, this.wheelFar].map((wheel) => {
      const far = wheel === this.wheelFar;
      const mesh = airMesh(disc, this.glow, WHEEL_HALOS.length, "fair-halos");
      WHEEL_HALOS.forEach(({ x, z, size, color }, k) => {
        spot.position.set(x, 0, z);
        spot.scale.setScalar(far ? size * 2.2 : size);
        spot.updateMatrix();
        mesh.setMatrixAt(k, spot.matrix);
        mesh.setColorAt(k, new Color(color));
      });
      mesh.renderOrder = 5;
      wheel.add(mesh);
      return mesh;
    });
  }

  private keep(geometry: BufferGeometry): BufferGeometry {
    this.geometries.push(geometry);
    return geometry;
  }

  private mesh(geometry: BufferGeometry, name: string): Mesh {
    const mesh = new Mesh(this.keep(geometry), this.material);
    mesh.name = name;
    return mesh;
  }

  /** `seen` : d'où compter la distance, si son origine est ailleurs */
  private put(
    name: string,
    [x, y, z]: readonly [number, number, number],
    reach: number,
    model: (far: boolean) => BufferGeometry,
    seen: readonly number[] = [x, y]
  ): Shown {
    const near = new Group();
    near.name = `fair-${name}`;
    near.add(this.mesh(model(false), `fair-${name}`));
    const far = this.mesh(model(true), `fair-${name}-far`);
    for (const one of [near, far]) {
      one.position.set(x, -y, z);
    }
    this.scene.add(near);
    this.farScene.add(far);
    const shown = { x: seen[0], y: seen[1], reach, near, far };
    this.shown.push(shown);
    return shown;
  }

  /** `alpha` : où l'on en est entre les deux derniers pas de la physique */
  render(dt: number, alpha: number, cameraX: number, cameraY: number) {
    this.time += dt;
    for (const { x, y, reach, near, far } of this.shown) {
      near.visible = Math.hypot(cameraX - x, cameraY - y) < this.reach - reach;
      if (far) {
        far.visible = !near.visible;
      }
    }
    const { rides } = this;
    const angle = rides.wheelBefore + (rides.wheel - rides.wheelBefore) * alpha;
    // (l'angle va de bas en est : dans le monde, autour de l'axe nord-sud)
    this.wheel.rotation.y = -angle;
    this.wheelFar.rotation.y = -angle;
    if (this.wheelPlace.near.visible) {
      const close =
        Math.hypot(cameraX - WHEEL.x, cameraY - WHEEL.y) < BARS_SEEN;
      this.cabins.forEach((mesh, k) => {
        const { u, z } = cabinAt(angle, k, this.cabin);
        mesh.position.set(u, 0, z - FLOOR);
        const bars = this.bars[k];
        bars.visible = close;
        const down = barsOpen(z) ? BARS_DOWN : 0;
        const from = bars.userData["down"] ?? down;
        const now = from + (down - from) * (1 - Math.exp(-dt * 9));
        bars.userData["down"] = now;
        bars.position.set(u, 0, z - FLOOR - now);
      });
    }
    this.carousel.rotation.z =
      rides.turnBefore + (rides.turn - rides.turnBefore) * alpha;
    const night = Math.min(1, Math.max(0, HUB_LIGHT.uNight.value));
    this.glow.opacity = night;
    for (const mesh of this.halos) {
      mesh.visible = night > DUSK;
    }
    this.renderLife(cameraX, cameraY);
  }

  private renderLife(cameraX: number, cameraY: number) {
    const folk =
      Math.hypot(cameraX - FAIR.x, cameraY - FAIR.y) <
      Math.min(this.reach, FOLK_SEEN);
    this.crowd.visible = folk;
    STROLLERS.forEach(({ path, speed, from }, k) => {
      const mesh = this.strollers[k];
      mesh.visible = folk;
      if (folk) {
        const walked = from + this.time * speed;
        const { x, y, rotation } = alongLoop(path, walked, this.step);
        const sway = walked * 0.9;
        mesh.position.set(x, -y, FLOOR + Math.abs(Math.sin(sway)) * 0.35);
        mesh.rotation.z = Math.PI + (rotation * Math.PI) / 180;
      }
    });
    this.heads.forEach((mesh, k) => {
      const { x, y } = FIELDS[k];
      mesh.visible = Math.hypot(cameraX - x, cameraY - y) < HEADS_SEEN;
    });
    const { quilles } = this;
    quilles.pins.forEach((pin, k) => {
      const mesh = this.pins[k];
      mesh.visible = folk;
      // (elle tourne autour de son milieu, pas de son pied ; couchée, elle repose sur
      // son ventre)
      const [lean, high] = [Math.sin(pin.tilt), Math.cos(pin.tilt)];
      const lead =
        PIN_MIDDLE * (Math.sin(Math.min(pin.tilt, Math.PI / 2)) - lean);
      mesh.rotation.set(0, pin.tilt, Math.atan2(-pin.dy, pin.dx));
      mesh.position.set(
        pin.x - TENT.x + pin.ox + pin.dx * lead,
        TENT.y - pin.y - pin.oy - pin.dy * lead,
        0.5 +
          pin.up +
          Math.max(PIN_MIDDLE * Math.abs(high), PIN_BELLY * Math.abs(lean)) -
          PIN_MIDDLE * high
      );
    });
  }

  dispose() {
    for (const { near, far } of this.shown) {
      near.removeFromParent();
      far?.removeFromParent();
    }
    for (const mesh of [this.crowd, ...this.strollers]) {
      mesh.removeFromParent();
    }
    for (const geometry of this.geometries) {
      geometry.dispose();
    }
    for (const mesh of this.halos) {
      mesh.dispose();
    }
    this.glow.dispose();
    this.material.dispose();
  }
}
