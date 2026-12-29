import {
  type BufferGeometry,
  Group,
  Mesh,
  type MeshBasicMaterial,
  type Scene,
} from "three";
import { tinyMaterial } from "../tiny/tiny-village-view";
import type { AirTraffic, Mover } from "./air-traffic";
import { MID } from "./airport-layout";
import { planePose } from "./flight-path";
import type { GrandTour } from "./grand-tour";
import { RAMP } from "./ramp";
import { planeModel, propModel, propSpots, rampModel } from "./plane-models";

/**
 * Les avions, où qu'ils soient : entiers de près, leur silhouette dans la scène lointaine.
 * Leurs hélices tournent en vol. Tout est dans les scènes dès le chargement.
 */
interface Drawn {
  mover: Mover;
  near: Group;
  far: Group;
  props: Mesh[];
}

/** Les tours d'hélice par seconde, à pleine allure (rad/s) */
const SPIN = 26;

export class PlanesView {
  private readonly solid: MeshBasicMaterial = tinyMaterial();
  private readonly geometries: BufferGeometry[] = [];
  private readonly planes: Drawn[];
  private readonly ramp: Mesh;
  private readonly pose = planePose();

  constructor(
    scene: Scene,
    farScene: Scene,
    private readonly reach: number,
    traffic: AirTraffic,
    private readonly tour: GrandTour
  ) {
    this.ramp = this.mesh(rampModel());
    this.ramp.position.set(0, RAMP.hinge, RAMP.high);
    this.planes = traffic.all.map((mover) => {
      const { plane } = mover;
      const [near, far] = [new Group(), new Group()];
      near.name = `avion-${plane.id}`;
      far.name = `avion-${plane.id}-loin`;
      near.rotation.order = far.rotation.order = "ZXY";
      near.add(this.mesh(planeModel(plane)));
      far.add(this.mesh(planeModel(plane, true)));
      const spots = propSpots(plane.kind);
      const model = spots.length > 0 ? propModel(plane.kind) : null;
      const props = spots.map((spot, k) => {
        const prop = this.mesh(model!);
        prop.position.set(...spot);
        prop.rotation.y = k * 0.7;
        near.add(prop);
        return prop;
      });
      if (mover === traffic.tour) {
        near.add(this.ramp);
      }
      scene.add(near);
      farScene.add(far);
      return { mover, near, far, props };
    });
  }

  private mesh(geometry: BufferGeometry): Mesh {
    if (!this.geometries.includes(geometry)) {
      this.geometries.push(geometry);
    }
    return new Mesh(geometry, this.solid);
  }

  render(dt: number, alpha: number, cameraX: number, cameraY: number) {
    const { pose, tour } = this;
    this.ramp.rotation.x = -(
      tour.prevRamp +
      (tour.ramp - tour.prevRamp) * alpha
    );
    // (ceux qui sont garés suivent l'aéroport, tout ensemble)
    const site = Math.hypot(cameraX - MID.x, cameraY - MID.y);
    for (const { mover, near, far, props } of this.planes) {
      mover.drawn(alpha, pose);
      const away = mover.route
        ? Math.hypot(cameraX - pose.x, cameraY - pose.y)
        : site;
      near.visible = !mover.gone && away < this.reach;
      far.visible = !mover.gone && !near.visible;
      const group = near.visible ? near : far;
      group.position.set(pose.x, -pose.y, pose.z);
      group.rotation.set(pose.pitch, pose.roll, pose.turn);
      if (near.visible && mover.spin > 0.01) {
        for (const prop of props) {
          prop.rotation.y += dt * SPIN * mover.spin;
        }
      }
    }
  }

  dispose() {
    for (const { near, far } of this.planes) {
      near.removeFromParent();
      far.removeFromParent();
    }
    for (const geometry of this.geometries) {
      geometry.dispose();
    }
    this.solid.dispose();
  }
}
