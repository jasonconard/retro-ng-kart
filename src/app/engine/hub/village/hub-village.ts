import { CUP_HOSTS, CUP_ORGANISER } from "../cup/cup-hosts";
import { Mesh, MeshBasicMaterial, Object3D } from "three";
import type { FixedCaster } from "../hub-shadows";
import { LowPolyBuilder } from "../../world/lowpoly";
import { VILLAGER, villagerModel } from "../hub-props";
import type { IslandNpc } from "../island";
import { forwardOf } from "../challenges/challenge-courses";
import { VILLAGE_FOLK, VillageFolk, alongLoop } from "./village-folk";
import { HAMLET_FOLK } from "./hamlet-folk";
import { speciesOf } from "./folk-species";
import { ZONE_FOLK } from "./zone-folk";
import { ZONE_MERCHANTS } from "./zone-merchants";

/**
 * Tous les habitants : ceux du village de départ, ceux du hameau de la corniche, puis
 * ceux des zones (indices et garages), leurs marchands
 */
export const ISLAND_FOLK: readonly VillageFolk[] = [
  ...VILLAGE_FOLK,
  ...HAMLET_FOLK,
  ...ZONE_FOLK,
  ...ZONE_MERCHANTS,
  ...CUP_HOSTS,
  CUP_ORGANISER,
];

/**
 * Les habitants du village de départ et du hameau de la corniche dessinés sur l'île
 * (village-folk.ts, hamlet-folk.ts) et ceux des zones (zone-folk.ts) : le modèle
 * de Vieux Brumaire à leurs couleurs, avec le matériau des parcours des défis (aucun
 * matériau nouveau, aucun pipeline nouveau : faits au chargement avec le reste,
 * cachés, montrés près du kart). Les fixes : posés sur le relief une fois chargé,
 * leur petit geste ; les promeneurs : leur boucle à pied sur la place, un pas qui
 * sautille. Leurs bulles : `villageNpcs` (hub-talk.ts), suivies par les promeneurs.
 */

type HeightAt = (x: number, y: number) => number;

/** Montrés en deçà de (px du kart) */
const SEEN = 1800;
/** Au-delà : leur modèle de loin (la silhouette) */
export const FOLK_FAR = 380;

interface Folk {
  folk: VillageFolk;
  mesh: Mesh;
  /** Sa silhouette, à sa place, quand il est loin */
  far: Mesh;
  /** Son cap de départ (rad, le devant +y du modèle tourné) */
  turn: number;
  /** Le sol sous lui lu (un fixe : une fois chargé) */
  placed: boolean;
  /** Son décalage dans le temps (ms : pas tous en même temps) */
  phase: number;
  npc: IslandNpc;
}

/** Le cap du kart (degrés) en rotation du modèle (son devant +y) */
function turnOf(rotation: number): number {
  return Math.PI + (rotation * Math.PI) / 180;
}

let npcs: IslandNpc[] | null = null;

/**
 * Les habitants comme personnages qui parlent (hub-talk.ts) : les mêmes objets d'une
 * image à l'autre (un promeneur : sa position suivie par `HubVillage.update`)
 */
export function villageNpcs(): IslandNpc[] {
  npcs ??= ISLAND_FOLK.map((folk) => {
    const [fx, fy] = forwardOf(folk.rotation);
    return {
      id: folk.id,
      name: folk.name,
      nameEn: folk.nameEn,
      x: folk.x,
      y: folk.y,
      h: folk.h,
      head: VILLAGER.top * folk.scale,
      view: [folk.x + fx * 30, folk.y + fy * 30],
      lines: [...folk.lines],
      linesEn: folk.linesEn && [...folk.linesEn],
    };
  });
  return npcs;
}

export class HubVillage {
  readonly root = new Object3D();
  private readonly folks: Folk[];
  private readonly at = { x: 0, y: 0, rotation: 0 };
  private frame = 0;

  constructor(
    parent: Object3D,
    private readonly material: MeshBasicMaterial,
    private readonly heightAt: HeightAt,
    private readonly loaded: (x: number, y: number) => boolean
  ) {
    const talkers = villageNpcs();
    this.folks = ISLAND_FOLK.map((folk, i) => {
      const look = { ...folk.look, species: speciesOf(folk.id) };
      const mesh = this.mesh((b) => villagerModel(b, look));
      const far = this.mesh((b) => villagerModel(b, look, true));
      const turn = turnOf(folk.rotation);
      mesh.scale.setScalar(folk.scale);
      // (le cap, puis le corps penché dans son propre sens : la jardinière)
      mesh.rotation.order = "ZXY";
      mesh.rotation.z = turn;
      mesh.position.set(folk.x, -folk.y, 0);
      return {
        folk,
        mesh,
        far,
        turn,
        placed: false,
        phase: i * 731,
        npc: talkers[i],
      };
    });
    parent.add(this.root);
  }

  /** Leurs ombres au sol (hub-shadows.ts : setFixed) : les habitants fixes */
  shadowCasters(): FixedCaster[] {
    return this.folks
      .filter(({ folk }) => !folk.walk && folk.h === undefined)
      .map(({ folk, mesh, turn }) => ({
        geometry: mesh.geometry,
        x: folk.x,
        y: folk.y,
        rotation: turn,
        scale: folk.scale,
      }));
  }

  /** Un maillage du matériau des défis, caché */
  private mesh(draw: (b: LowPolyBuilder) => void): Mesh {
    const b = new LowPolyBuilder(() => 0, 17);
    b.albedo = true;
    draw(b);
    const mesh = b.mesh() ?? new Mesh();
    (mesh.material as MeshBasicMaterial).dispose?.();
    mesh.material = this.material;
    mesh.visible = false;
    mesh.frustumCulled = false;
    this.root.add(mesh);
    return mesh;
  }

  /** Une image : les habitants près du kart montrés, leurs gestes, les promeneurs */
  update(now: number, kartX: number, kartY: number) {
    this.move(now, kartX, kartY);
    // (de loin : la silhouette, à la même place)
    for (const { mesh, far } of this.folks) {
      const away =
        mesh.visible &&
        Math.hypot(mesh.position.x - kartX, mesh.position.y + kartY) > FOLK_FAR;
      far.visible = away;
      if (away) {
        mesh.visible = false;
        far.position.copy(mesh.position);
        far.rotation.copy(mesh.rotation);
        far.scale.copy(mesh.scale);
      }
    }
  }

  private move(now: number, kartX: number, kartY: number) {
    const check = this.frame++ % 20 === 0;
    for (const one of this.folks) {
      const { folk, mesh } = one;
      const t = (now + one.phase) / 1000;
      if (folk.walk) {
        const at = alongLoop(folk.walk.path, t * folk.walk.speed, this.at);
        one.npc.x = at.x;
        one.npc.y = at.y;
        const near = Math.hypot(at.x - kartX, at.y - kartY) < SEEN;
        if (!near || !this.loaded(at.x, at.y)) {
          mesh.visible = false;
          continue;
        }
        // (un pas : le corps qui sautille et se balance)
        const step = t * folk.walk.speed * 0.9;
        mesh.position.set(
          at.x,
          -at.y,
          this.heightAt(at.x, at.y) + Math.abs(Math.sin(step)) * 0.35
        );
        mesh.rotation.z = turnOf(at.rotation);
        mesh.rotation.y = Math.sin(step) * 0.06;
        mesh.rotation.x = 0;
        mesh.visible = true;
        continue;
      }
      const near = Math.hypot(folk.x - kartX, folk.y - kartY) < SEEN;
      if (near && !one.placed && check && this.loaded(folk.x, folk.y)) {
        mesh.position.z = folk.h ?? this.heightAt(folk.x, folk.y);
        one.placed = true;
      }
      mesh.visible = near && one.placed;
      if (!mesh.visible) {
        continue;
      }
      switch (folk.gesture) {
        case "call": {
          // (il se tourne d'un côté de la place à l'autre, se dresse à chaque cri)
          mesh.rotation.z = one.turn + Math.sin(t * 0.6) * 0.5;
          const cry = Math.max(0, Math.sin(t * 2.2));
          mesh.scale.set(folk.scale, folk.scale, folk.scale * (1 + cry * 0.05));
          break;
        }
        case "work":
          // (penché sur son ouvrage, il se relève de temps en temps)
          mesh.rotation.x = -0.35 + Math.max(0, Math.sin(t * 0.5)) * 0.3;
          mesh.rotation.z = one.turn;
          break;
        default:
          mesh.rotation.y = Math.sin(t * 1.3) * 0.04;
          mesh.rotation.z = one.turn + Math.sin(t * 0.37) * 0.12;
      }
    }
  }

  dispose() {
    this.root.removeFromParent();
    this.root.traverse((object) => {
      if (object instanceof Mesh) {
        object.geometry.dispose();
      }
    });
  }
}
