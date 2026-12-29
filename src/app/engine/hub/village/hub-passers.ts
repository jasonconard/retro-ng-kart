import { BufferGeometry, Mesh, MeshBasicMaterial, Object3D } from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import { LowPolyBuilder } from "../../world/lowpoly";
import { villagerModel } from "../hub-props";
import { CITY_PASSERS, PASSER_GROUPS, PasserGroup } from "./city-folk";
import { alongLoop } from "./village-folk";

/**
 * Les passants de la ville dessinés (city-folk.ts) : le modèle des habitants, avec le
 * matériau des parcours des défis (aucun matériau, aucun pipeline nouveau). Un maillage
 * par silhouette, partagé ; montrés près du kart seulement, un pas qui sautille.
 */

/** Montrés en deçà de (px du kart) */
const SEEN = 650;
/** La taille du modèle au-dessus du sol, pour ne dessiner que ceux dans l'image (px) */
const REACH = 12;

type HeightAt = (x: number, y: number) => number;

export class HubPassers {
  readonly root = new Object3D();
  private readonly geometries: BufferGeometry[];
  private readonly meshes: Mesh[];
  private readonly at = { x: 0, y: 0, rotation: 0 };

  constructor(
    parent: Object3D,
    material: MeshBasicMaterial,
    private readonly heightAt: HeightAt,
    private readonly loaded: (x: number, y: number) => boolean
  ) {
    this.geometries = PASSER_GROUPS.map((group) => geometryOf(group));
    this.meshes = CITY_PASSERS.map((passer) => {
      const mesh = new Mesh(this.geometries[passer.group], material);
      mesh.visible = false;
      this.root.add(mesh);
      return mesh;
    });
    parent.add(this.root);
  }

  /** Une image : ceux près du kart avancent le long de leur boucle */
  update(now: number, kartX: number, kartY: number) {
    CITY_PASSERS.forEach((passer, k) => {
      const mesh = this.meshes[k];
      // (loin de la ville : rien à calculer)
      const [x0, y0] = passer.path[0];
      if (Math.abs(x0 - kartX) > 1400 || Math.abs(y0 - kartY) > 1400) {
        mesh.visible = false;
        return;
      }
      const walked = passer.from + (now / 1000) * passer.speed;
      const at = alongLoop(passer.path, walked, this.at);
      mesh.visible =
        Math.hypot(at.x - kartX, at.y - kartY) < SEEN &&
        this.loaded(at.x, at.y);
      if (!mesh.visible) {
        return;
      }
      const step = walked * 0.9;
      mesh.position.set(
        at.x,
        -at.y,
        this.heightAt(at.x, at.y) + Math.abs(Math.sin(step)) * 0.35
      );
      mesh.rotation.set(
        0,
        Math.sin(step) * 0.06,
        Math.PI + (at.rotation * Math.PI) / 180,
        "ZXY"
      );
    });
  }

  /** Les passants montrés en ce moment (carte), pour les voitures (rayon : px) */
  shown(out: { x: number; y: number; r: number }[]) {
    for (const mesh of this.meshes) {
      if (mesh.visible) {
        out.push({ x: mesh.position.x, y: -mesh.position.y, r: 1.6 });
      }
    }
  }

  dispose() {
    this.root.removeFromParent();
    for (const geometry of this.geometries) {
      geometry.dispose();
    }
  }
}

/** Une silhouette : ses personnes côte à côte, à leur taille, en un seul maillage */
function geometryOf(group: PasserGroup): BufferGeometry {
  const parts = group.people.map(({ aside, scale, look }, k) => {
    const b = new LowPolyBuilder(() => 0, 17);
    b.albedo = true;
    // (des humains, et un robot de service de temps en temps)
    const robot = k === 0 && PASSER_GROUPS.indexOf(group) % 3 === 2;
    villagerModel(b, { ...look, species: robot ? "robot" : "human" });
    const mesh = b.mesh() ?? new Mesh();
    (mesh.material as MeshBasicMaterial).dispose();
    return mesh.geometry.scale(scale, scale, scale).translate(aside, 0, 0);
  });
  const geometry = parts.length > 1 ? mergeGeometries(parts) : parts[0];
  if (parts.length > 1) {
    for (const part of parts) {
      part.dispose();
    }
  }
  geometry.computeBoundingSphere();
  if (geometry.boundingSphere) {
    geometry.boundingSphere.radius = Math.max(
      geometry.boundingSphere.radius,
      REACH
    );
  }
  return geometry;
}
