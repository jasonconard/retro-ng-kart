import {
  BufferGeometry,
  DoubleSide,
  Group,
  Mesh,
  MeshBasicMaterial,
  Scene,
} from "three";
import { litByHub } from "../hub-light";
import { chestBox, chestLid } from "../islets/islet-models";
import { ClimbWall, wallSpot, wallTop } from "./climber";
import { wallRock } from "./climb-models";

/** Le coffre d'une paroi : au-delà de l'arête (part de la profondeur), à portée du kart */
const CHEST_AT = 0.64;
export const CHEST_REACH = 13;
const CHEST_SCALE = 0.62;

/** Le coffre dans le repère de sa paroi : `u` à gauche, `d` au-delà du pied */
const chestPlace = (wall: ClimbWall): readonly [number, number] =>
  wall.treasure?.at ?? [0, wall.depth * CHEST_AT];

/** Où est le trésor d'une paroi sur la carte */
export function chestSpot(wall: ClimbWall): { x: number; y: number } {
  const [u, d] = chestPlace(wall);
  return wallSpot(wall, u, d);
}

interface Shown {
  wall: ClimbWall;
  near: Group;
  far: Mesh;
  lid: Mesh | null;
}

/**
 * Les parois marquées dessinées (climber.ts), présentes dès le chargement (leur matière
 * est celle des îlots : rien de plus à préparer) ; plus loin que la caméra de près, le
 * même rocher dans la scène lointaine : ses griffures se voient de l'autre versant.
 */
export class ClimbView {
  private readonly rock: MeshBasicMaterial;
  private readonly shown: Shown[] = [];
  private readonly geometries: BufferGeometry[] = [];

  constructor(
    scene: Scene,
    farScene: Scene,
    private readonly reach: number,
    walls: readonly ClimbWall[],
    private readonly found: (id: string) => boolean
  ) {
    this.rock = litByHub(
      new MeshBasicMaterial({ vertexColors: true, side: DoubleSide })
    );
    this.rock.name = "islets";
    const box = this.keep(chestBox());
    const cover = this.keep(chestLid());
    for (const [k, wall] of walls.entries()) {
      const geometry = this.keep(wallRock(wall, k + 1));
      const near = new Group();
      const far = new Mesh(geometry, this.rock);
      // (son repère : x vers la droite de qui la regarde, y vers l'intérieur)
      const turn = ((wall.way + 180) * Math.PI) / 180;
      for (const one of [near, far]) {
        one.name = "climb-" + wall.id;
        one.position.set(wall.x, -wall.y, wall.base);
        one.rotation.z = turn;
      }
      near.add(new Mesh(geometry, this.rock));
      let lid: Mesh | null = null;
      if (wall.treasure) {
        const chest = new Group();
        const [u, d] = chestPlace(wall);
        chest.position.set(-u, d, wall.height);
        chest.rotation.z = Math.PI / 2;
        chest.scale.setScalar(CHEST_SCALE);
        lid = new Mesh(cover, this.rock);
        lid.position.set(6.5, 0, 8);
        chest.add(new Mesh(box, this.rock), lid);
        near.add(chest);
      }
      scene.add(near);
      farScene.add(far);
      this.shown.push({ wall, near, far, lid });
    }
  }

  render(dt: number, cameraX: number, cameraY: number) {
    for (const { wall, near, far, lid } of this.shown) {
      // (celle d'un lieu : avec lui, de près comme de loin)
      const { x, y } = wall.hold ?? wall;
      const reach = wall.hold?.reach ?? wall.rock;
      near.visible = Math.hypot(cameraX - x, cameraY - y) < this.reach - reach;
      far.visible = !near.visible;
      if (lid && near.visible) {
        const open = this.found(wall.id) ? 1.9 : 0;
        lid.rotation.y += (open - lid.rotation.y) * (1 - Math.exp(-dt * 5));
      }
    }
  }

  /** Le trésor à portée du kart (null : aucun) */
  static treasureAt(
    walls: readonly ClimbWall[],
    x: number,
    y: number,
    h: number
  ): ClimbWall | null {
    // (à chaque pas : sa hauteur d'abord, rien d'alloué ailleurs qu'en haut)
    for (const wall of walls) {
      if (wall.treasure && Math.abs(h - wallTop(wall)) < 6) {
        const at = chestSpot(wall);
        if (Math.hypot(x - at.x, y - at.y) < CHEST_REACH) {
          return wall;
        }
      }
    }
    return null;
  }

  private keep(geometry: BufferGeometry): BufferGeometry {
    this.geometries.push(geometry);
    return geometry;
  }

  dispose() {
    for (const { near, far } of this.shown) {
      near.removeFromParent();
      far.removeFromParent();
    }
    for (const geometry of this.geometries) {
      geometry.dispose();
    }
    this.rock.dispose();
  }
}
