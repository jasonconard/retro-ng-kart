import {
  type BufferGeometry,
  Mesh,
  type MeshBasicMaterial,
  Object3D,
} from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import { lowPoly } from "../progression/climb-models";
import { QUEST_MODELS } from "../quests/quest-models";
import { model } from "../riviera/riviera-shapes";
import { FOREWOMAN, SPARES } from "./forge-folk";
import { ORE } from "./foundry-shapes";
import { armsModel, moleModel, SHOULDER } from "./moles";

/** Marteline, la contremaîtresse : casque de cuivre, foulard rouge, son marteau en main */

const RED = "#c8322d";
const NOTICE = 90;

function dressed(): BufferGeometry {
  const extra = model([0, 0], false, (kit) => {
    const f = kit.frame(0, 0);
    // (le casque et son bord, une lampe devant)
    kit.b.prism(f(-0.1, 0, 7.4), f(-0.1, 0, 7.8), 2.9, 2.7, 12, ORE.brass);
    kit.b.prism(f(-0.1, 0, 7.7), f(-0.1, 0, 9.1), 2.2, 1.3, 12, ORE.copper);
    kit.b.prism(
      f(1.5, 0, 8.5),
      f(2.3, 0, 8.5),
      0.6,
      0.7,
      8,
      ORE.brass,
      ORE.white,
      true
    );
    // (le foulard et ses deux bouts)
    kit.b.prism(f(0.2, 0, 4.7), f(0.2, 0, 5.4), 2.35, 2.05, 12, RED);
    for (const side of [-1, 1]) {
      kit.bar(f(-1.8, side * 0.4, 5), f(-3.4, side * 1.3, 4), 0.35, RED, 5);
    }
  });
  const parts = [moleModel(false), armsModel("anvil", false), extra];
  parts[1].rotateY(-0.5).translate(0, 0, SHOULDER);
  const all = mergeGeometries(parts);
  for (const part of parts) {
    part.dispose();
  }
  return all;
}

export class Forewoman {
  readonly mesh: Mesh;
  readonly spares: Mesh[];
  private turned: number = FOREWOMAN.way;

  /** `ox`, `oy` : l'origine du groupe (carte) */
  constructor(material: MeshBasicMaterial, ox: number, oy: number) {
    const { x, y, z, scale } = FOREWOMAN;
    const place = (one: Object3D, px: number, py: number) =>
      one.position.set(px - ox, oy - py, z + 0.2);
    this.mesh = new Mesh(dressed(), material);
    this.mesh.name = "forges-marteline";
    this.mesh.scale.setScalar(scale);
    place(this.mesh, x, y);
    const anvil = lowPoly((b) => QUEST_MODELS.anvil(b), 7);
    this.spares = SPARES.map(([dx, dy, way, size]) => {
      const mesh = new Mesh(anvil, material);
      mesh.name = "forges-enclume";
      mesh.rotation.z = way;
      mesh.scale.setScalar(size);
      place(mesh, x + dx, y + dy);
      return mesh;
    });
  }

  render(dt: number, time: number, kartX: number, kartY: number) {
    const { x, y, way, z } = FOREWOMAN;
    const near = Math.hypot(kartX - x, kartY - y) < NOTICE;
    const goal = near ? Math.atan2(kartY - y, kartX - x) : way;
    const gap = Math.atan2(
      Math.sin(goal - this.turned),
      Math.cos(goal - this.turned)
    );
    this.turned += gap * Math.min(1, dt * 5);
    this.mesh.rotation.z = -this.turned + Math.sin(time * 1.4) * 0.06;
    this.mesh.position.z =
      z + 0.2 + (near ? Math.abs(Math.sin(time * 5)) * 0.8 : 0);
  }

  dispose() {
    this.mesh.geometry.dispose();
    this.spares[0].geometry.dispose();
  }
}
