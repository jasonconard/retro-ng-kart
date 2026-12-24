import {
  BufferGeometry,
  DoubleSide,
  Group,
  Mesh,
  MeshBasicMaterial,
  Scene,
} from "three";
import { litByHub } from "../hub-light";
import { campFlame, FLAME_AT, siteGeometry } from "./climb-site-models";
import { CLIMB_SITES, ClimbSite, onMap } from "./climb-sites";

interface Shown {
  x: number;
  y: number;
  reach: number;
  near: Group;
  far: Mesh;
}

/**
 * Les lieux qu'on n'atteint qu'en grimpant, dessinés (climb-sites.ts) : présents dès le
 * chargement, une géométrie chacun, la matière des îlots et des parois (son programme
 * est déjà prêt) ; plus loin que la caméra de près, leur silhouette dans la scène
 * lointaine. Leurs parois et leurs coffres : climb-view.ts, qui les montre avec eux.
 */
export class ClimbSitesView {
  private readonly rock: MeshBasicMaterial;
  private readonly shown: Shown[];
  private readonly geometries: BufferGeometry[] = [];
  private readonly flame: Mesh;
  private time = 0;

  constructor(
    scene: Scene,
    farScene: Scene,
    private readonly reach: number
  ) {
    this.rock = litByHub(
      new MeshBasicMaterial({ vertexColors: true, side: DoubleSide })
    );
    this.rock.name = "islets";
    this.flame = new Mesh(this.keep(campFlame()), this.rock);
    this.flame.position.set(FLAME_AT.x, FLAME_AT.y, FLAME_AT.z);
    this.shown = CLIMB_SITES.map((site) => this.build(site, scene, farScene));
  }

  private build(site: ClimbSite, scene: Scene, farScene: Scene): Shown {
    const near = new Group();
    near.add(new Mesh(this.keep(siteGeometry(site.id)), this.rock));
    if (site.id === "ermitage") {
      near.add(this.flame);
    }
    const far = new Mesh(this.keep(siteGeometry(site.id, true)), this.rock);
    for (const one of [near, far]) {
      one.name = "climb-site-" + site.id;
      one.position.set(site.x, -site.y, site.base);
      one.rotation.z = ((site.way + 180) * Math.PI) / 180;
    }
    scene.add(near);
    farScene.add(far);
    return { ...onMap(site, ...site.middle), reach: site.reach, near, far };
  }

  render(dt: number, cameraX: number, cameraY: number) {
    this.time += dt;
    for (const { x, y, reach, near, far } of this.shown) {
      near.visible = Math.hypot(cameraX - x, cameraY - y) < this.reach - reach;
      far.visible = !near.visible;
    }
    const flicker = Math.sin(this.time * 11) + Math.sin(this.time * 17.3);
    this.flame.scale.set(1, 1, 1 + 0.13 * flicker);
    this.flame.rotation.z = this.time * 1.7;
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
