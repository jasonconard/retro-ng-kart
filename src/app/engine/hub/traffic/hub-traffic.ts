import {
  Color,
  DoubleSide,
  DynamicDrawUsage,
  InstancedBufferAttribute,
  InstancedMesh,
  LinearSRGBColorSpace,
  Matrix4,
  MeshBasicMaterial,
  Object3D,
  Vector3,
} from "three";
import { litByHub } from "../hub-light";
import { hubNodes } from "../hub-node-materials";
import { SIGNAL_HALF } from "../hub-props";
import type { TrafficNet } from "./traffic-net";
import { TRAFFIC_SHAPES, TrafficShape, trafficModel } from "./traffic-models";
import {
  Obstacle,
  TrafficKart,
  TrafficSim,
  TrafficView,
  Vehicle,
} from "./traffic-sim";

/**
 * La circulation de la ville dessinée (traffic-sim.ts) : un lot instancié par forme (la
 * citadine, la berline et le taxi, la camionnette, le bus : quatre dessins au plus,
 * aucun loin de la ville), un seul matériau (l'éclairage de l'île, les feux et la
 * peinture par exemplaire), préparé au chargement avec le reste. Aucune lumière de plus.
 */

/** Un pas de la conduite au plus (s) : une image longue en fait plusieurs */
const STEP = 1 / 30;
/** Au plus tant d'exemplaires d'une forme (le bus : un seul à la fois) */
const FEW = 2;

export type HeightAt = (x: number, y: number) => number;

export class HubTraffic {
  readonly root = new Object3D();
  readonly sim: TrafficSim;
  private readonly material: MeshBasicMaterial;
  private readonly meshes = new Map<TrafficShape, InstancedMesh>();
  private readonly matrix = new Matrix4();
  private readonly ahead = new Vector3();
  private readonly side = new Vector3();
  private readonly up = new Vector3();
  private readonly color = new Color();
  /** Le temps dessiné en trop, à rattraper (s) */
  private rest = 0;

  constructor(
    scene: Object3D,
    net: TrafficNet,
    most: number,
    reach: number,
    private readonly heightAt: HeightAt
  ) {
    this.sim = new TrafficSim(net, most, reach, SIGNAL_HALF);
    this.material = litByHub(
      new MeshBasicMaterial({ vertexColors: true, side: DoubleSide }),
      hubNodes()?.props.traffic()
    );
    for (const shape of TRAFFIC_SHAPES) {
      const geometry = trafficModel(shape);
      if (!geometry) {
        continue;
      }
      const room = shape === "bus" ? FEW : most;
      for (const [name, size] of [
        ["trafficPaint", 4],
        ["trafficBrake", 1],
      ] as const) {
        const attribute = new InstancedBufferAttribute(
          new Float32Array(room * size),
          size
        );
        attribute.setUsage(DynamicDrawUsage);
        geometry.setAttribute(name, attribute);
      }
      const mesh = new InstancedMesh(geometry, this.material, room);
      mesh.name = `hub-traffic-${shape}`;
      mesh.instanceMatrix.setUsage(DynamicDrawUsage);
      mesh.frustumCulled = false;
      mesh.count = 0;
      mesh.visible = false;
      this.meshes.set(shape, mesh);
      this.root.add(mesh);
    }
    scene.add(this.root);
  }

  /**
   * Une image : `dt` s de circulation (0 : en pause), `time` l'horloge des feux ;
   * `open` : false, la ville se vide (une course, un défi, un combat)
   */
  update(
    dt: number,
    time: number,
    view: TrafficView,
    obstacles: readonly Obstacle[],
    open: boolean
  ) {
    if (dt > 0) {
      this.rest = Math.min(4 * STEP, this.rest + dt);
      while (this.rest > 0) {
        const step = Math.min(STEP, this.rest);
        this.sim.step(step, time, view, obstacles, open);
        this.rest -= step;
        if (this.rest < 1e-4) {
          this.rest = 0;
        }
      }
    }
    this.draw();
  }

  /** Tout retiré à l'instant (le départ d'une course) */
  clear() {
    this.sim.clear();
    this.draw();
  }

  /** Le kart au contact (un pas de la physique) : le véhicule heurté, ou null */
  contact(dt: number, kart: TrafficKart): Vehicle | null {
    return this.sim.vehicles.length > 0 ? this.sim.contact(dt, kart) : null;
  }

  private draw() {
    const counts = new Map<TrafficShape, number>();
    for (const v of this.sim.vehicles) {
      const shape: TrafficShape = v.kind === "taxi" ? "sedan" : v.kind;
      const mesh = this.meshes.get(shape);
      const k = counts.get(shape) ?? 0;
      if (!mesh || k >= mesh.instanceMatrix.count) {
        continue;
      }
      counts.set(shape, k + 1);
      this.pose(v);
      mesh.setMatrixAt(k, this.matrix);
      const paint = mesh.geometry.getAttribute("trafficPaint");
      const c = this.color.setStyle(v.paint, LinearSRGBColorSpace);
      paint.setXYZW(k, c.r, c.g, c.b, v.kind === "sedan" ? 1 : 0);
      mesh.geometry.getAttribute("trafficBrake").setX(k, v.braking ? 1 : 0);
    }
    for (const [shape, mesh] of this.meshes) {
      const count = counts.get(shape) ?? 0;
      mesh.count = count;
      mesh.visible = count > 0;
      if (count > 0) {
        mesh.instanceMatrix.needsUpdate = true;
        mesh.geometry.getAttribute("trafficPaint").needsUpdate = true;
        mesh.geometry.getAttribute("trafficBrake").needsUpdate = true;
      }
    }
  }

  /** Sa matrice : sur ses deux essieux, penchée avec la rue (monde : y vers le nord) */
  private pose(v: Vehicle) {
    const a = v.spec.axle;
    const front = this.heightAt(v.x + v.ux * a, v.y + v.uy * a);
    const back = this.heightAt(v.x - v.ux * a, v.y - v.uy * a);
    this.ahead.set(v.ux * 2 * a, -v.uy * 2 * a, front - back).normalize();
    this.side.set(v.uy, v.ux, 0);
    this.up.crossVectors(this.ahead, this.side).normalize();
    const size = Math.max(0.01, v.size);
    this.matrix
      .makeBasis(
        this.ahead.multiplyScalar(size),
        this.side.multiplyScalar(size),
        this.up.multiplyScalar(size)
      )
      .setPosition(v.x, -v.y, (front + back) / 2);
  }

  /** L'état, en texte (hubDebug.traffic) */
  describe(): string {
    const list = this.sim.vehicles.map(
      (v) =>
        `${v.kind} (${Math.round(v.x)}, ${Math.round(v.y)}) ${Math.round(v.speed)} px/s` +
        `${v.why ? ` [${v.why}]` : ""}${v.stuck > 3 ? ` bloqué ${v.stuck.toFixed(0)} s` : ""}` +
        `${v.leaving ? " part" : ""}`
    );
    return `${list.length} véhicules (au plus ${this.sim.most}, à ${this.sim.reach} px)\n${list.join("\n")}`;
  }

  dispose() {
    this.root.removeFromParent();
    for (const mesh of this.meshes.values()) {
      mesh.geometry.dispose();
      mesh.dispose();
    }
    this.material.dispose();
  }
}
