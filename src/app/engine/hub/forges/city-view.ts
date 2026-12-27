import {
  type BufferGeometry,
  Color,
  Group,
  Mesh,
  type MeshBasicMaterial,
  type Scene,
} from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import { tinyMaterial } from "../tiny/tiny-village-view";
import { SHOPS, SQUARE } from "./city.data";
import { CITY, groundModel } from "./city-ground";
import {
  CHIMNEY,
  chimneyOf,
  CITY_WORKERS,
  mapToShop,
  SHOP_IDS,
  STATUE,
  STATUE_AT,
} from "./city-layout";
import { ShopGears } from "./city-gears";
import { Forewoman } from "./forewoman";
import { roomsModel, shopsModel } from "./city-shops";
import { BRIDGE, NORTH_BRIDGE, type Worker } from "./foundry-layout";
import { plain } from "./foundry-view";
import { bridgeModel, bridgeOrigin } from "./lava-bridge";
import { armsModel, MoleCrew, moleModel, SHOULDER } from "./moles";
import { Smoke, type Stack } from "./smoke";

/** La cité des forges, dessinée : ses rues, ses ateliers, ses deux ponts, ses taupes */

/** La moitié de la cité (px) ; d'où l'on voit dans les ateliers, d'où elle s'anime */
const SIZE = 520;
const ROOMS_SEEN = 900;
const ALIVE = 900;
const SMOKE_SEEN = 1500;

const local = (x: number, y: number) => [x - CITY[0], y - CITY[1]] as const;

/** Le Marteau : une taupe de bronze, grande comme un atelier */
export function statueModel(): BufferGeometry {
  const body = moleModel(false);
  const arms = armsModel("anvil", false);
  arms.rotateY(-1.1).translate(0, 0, SHOULDER);
  const all = mergeGeometries([body, arms]);
  body.dispose();
  arms.dispose();
  const color = all.getAttribute("color");
  const [dark, light] = [new Color("#7d4a2c"), new Color("#e0a05e")];
  const tone = new Color();
  for (let k = 0; k < color.count; k++) {
    const lit = Math.min(1, (color.getX(k) + color.getY(k)) * 0.9);
    tone.copy(dark).lerp(light, lit);
    color.setXYZ(k, tone.r, tone.g, tone.b);
  }
  // (tournée vers la rue, au sud)
  const [x, y] = local(...STATUE_AT);
  return all
    .rotateZ(-Math.PI / 2)
    .scale(3.1, 3.1, 3.1)
    .translate(x, -y, SQUARE.z + STATUE.high);
}

export class CityView {
  private readonly stone = tinyMaterial();
  /** Les pavés passent devant le sol, même quand il se simplifie au loin */
  private readonly paving = tinyMaterial();
  private readonly room = plain("forges-ateliers");
  private readonly geometries: BufferGeometry[] = [];
  private readonly near = new Group();
  private readonly far = new Group();
  private readonly rooms: Mesh;
  private readonly smoke: Smoke;
  private readonly gears: ShopGears;
  private readonly boss: Forewoman;
  private readonly crews: readonly MoleCrew[];
  private time = 0;

  constructor(
    scene: Scene,
    farScene: Scene,
    private readonly reach: number
  ) {
    const { stone, room, paving } = this;
    paving.polygonOffset = true;
    paving.polygonOffsetFactor = -2;
    paving.polygonOffsetUnits = -4;
    this.rooms = this.mesh(roomsModel(), room, "ateliers-dedans");
    this.smoke = new Smoke(
      SHOP_IDS.map((id): Stack => {
        const [x, y] = local(...chimneyOf(id));
        return [x, y, SHOPS[id].z + CHIMNEY + 4, 6];
      }),
      stone
    );
    // (sous un toit, elles prennent la lumière du foyer ; dehors, celle de l'île)
    const under = ({ u, v }: Worker) =>
      SHOP_IDS.some((id) => {
        const [su, sv] = mapToShop(id, u, v);
        return su > 0 && su < SHOPS[id].deep && Math.abs(sv) < SHOPS[id].half;
      });
    const crew = (inside: boolean) =>
      new MoleCrew(
        CITY_WORKERS.filter((one) => under(one) === inside).map((one) => {
          const [u, v] = local(one.u, one.v);
          return { ...one, u, v };
        }),
        inside ? room : stone,
        inside,
        local
      );
    this.crews = [crew(true), crew(false)];
    this.gears = new ShopGears(stone, room);
    this.boss = new Forewoman(stone, CITY[0], CITY[1]);
    this.near.add(
      this.gears.group,
      this.mesh(groundModel(), paving, "rues"),
      this.mesh(shopsModel(false), stone, "ateliers"),
      this.mesh(statueModel(), stone, "marteau-statue"),
      this.rooms,
      this.smoke.mesh,
      this.boss.mesh,
      ...this.boss.spares,
      ...this.crews.flatMap(({ meshes }) => meshes)
    );
    this.far.add(this.mesh(shopsModel(true), stone, "ateliers-loin"));
    for (const [group, far] of [
      [this.near, false],
      [this.far, true],
    ] as const) {
      for (const span of [BRIDGE, NORTH_BRIDGE]) {
        const mesh = this.mesh(bridgeModel(span, far), stone, "pont");
        const [x, y] = local(...bridgeOrigin(span));
        mesh.position.set(x, -y, 0);
        group.add(mesh);
      }
      group.position.set(CITY[0], -CITY[1], 0);
    }
    scene.add(this.near);
    farScene.add(this.far);
  }

  private mesh(
    geometry: BufferGeometry,
    material: MeshBasicMaterial,
    name: string
  ): Mesh {
    this.geometries.push(geometry);
    const mesh = new Mesh(geometry, material);
    mesh.name = `forges-${name}`;
    return mesh;
  }

  render(
    dt: number,
    cameraX: number,
    cameraY: number,
    kartX: number,
    kartY: number
  ) {
    const away = Math.hypot(cameraX - CITY[0], cameraY - CITY[1]);
    const close = away < this.reach - SIZE;
    this.near.visible = close;
    this.far.visible = !close;
    if (!close) {
      return;
    }
    this.time += dt;
    this.rooms.visible = away < ROOMS_SEEN + SIZE;
    this.smoke.mesh.visible = away < SMOKE_SEEN;
    if (this.smoke.mesh.visible) {
      this.smoke.render(this.time);
    }
    if (away < ALIVE) {
      this.gears.render(this.time);
      this.boss.render(dt, this.time, kartX, kartY);
      for (const crew of this.crews) {
        crew.render(dt, this.time, kartX, kartY);
      }
    }
  }

  dispose() {
    this.near.removeFromParent();
    this.far.removeFromParent();
    this.smoke.dispose();
    this.gears.dispose();
    this.boss.dispose();
    for (const crew of this.crews) {
      crew.dispose();
    }
    for (const geometry of this.geometries) {
      geometry.dispose();
    }
    this.stone.dispose();
    this.paving.dispose();
    this.room.dispose();
  }
}
