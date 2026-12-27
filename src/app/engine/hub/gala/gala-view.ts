import {
  type BufferGeometry,
  Color,
  DoubleSide,
  DynamicDrawUsage,
  Group,
  InstancedMesh,
  Mesh,
  MeshBasicMaterial,
  Object3D,
  type Scene,
} from "three";
import { HUB_LIGHT } from "../hub-light";
import { airMaterial } from "../progression/draft-view";
import { tinyMaterial } from "../tiny/tiny-village-view";
import { COURT_MIDDLE, courtModel, standCrowd } from "./gala-court";
import { Donuts, GalaCrowd } from "./gala-crowd";
import { EAST_ORIGIN, eastModel, eastPanes } from "./gala-east";
import { EAST_GUESTS, EAST_MIDDLE } from "./gala-east-layout";
import { facadeModel, glassModel } from "./gala-facade";
import {
  balconyModel,
  bandModel,
  coupleModel,
  dinersModel,
  WAITERS,
} from "./gala-folk";
import {
  GARDEN_MIDDLE,
  GARDEN_ORIGIN,
  gardenModel,
  gatesModel,
} from "./gala-garden";
import { jetsModel } from "./gala-green";
import {
  APOLLO,
  BASIN,
  GARDEN_WAITERS,
  STROLLERS,
} from "./gala-grounds-layout";
import { hallModel, panesModel, pyramidModel } from "./gala-hall";
import {
  DOMAIN,
  GUESTS,
  inBallroom,
  MIDDLE,
  PYRAMID,
  type Spot,
  WALTZ,
  waltzAt,
} from "./gala-layout";
import { ORIGIN } from "./gala-room";

/**
 * Le palais de la Soirée de Gala, dessiné : le dehors dans la lumière de l'île, chaque
 * aile dans la sienne (gala-light.ts). Tout est dans les scènes dès le chargement : rien
 * à compiler ni à allouer en jeu.
 */

/** La moitié d'une aile (px) ; d'où l'on voit sa salle, d'où elle s'anime */
const SIZE = 320;
const ROOM_SEEN = 900;
const ALIVE = 560;
/** La moitié du jardin, d'où ses promeneurs et ses jets s'animent */
const GARDEN = 640;
const STROLL = 900;
/** Des couples différents */
const KINDS = 3;
/** Un couple s'écarte d'un kart à moins de ça (px) */
const SHY = 26;
/** La pyramide tremble devant un kart à moins de ça (px) */
const NEAR_GLASS = 60;
/** Une grille rentrée sous le sol, le temps qu'elle met à sortir (s) */
const SUNK = 15;
const RISE = 0.8;

const DAY = new Color(1, 1, 1);
const NIGHT = new Color(0.07, 0.1, 0.24);

/** Une partie du palais : son dehors de près et de loin, ce qu'elle a dedans */
interface Part {
  middle: Spot;
  size: number;
  near: Object3D;
  far: Object3D;
  inside: Group | null;
  away: number;
}

export class GalaView {
  private readonly stone = tinyMaterial();
  /** Les salles : leurs couleurs telles quelles, leur lumière déjà dedans */
  private readonly room = new MeshBasicMaterial({
    vertexColors: true,
    side: DoubleSide,
  });
  private readonly panes = new MeshBasicMaterial({
    vertexColors: true,
    side: DoubleSide,
  });
  private readonly glass = airMaterial();
  private readonly geometries: BufferGeometry[] = [];
  private readonly hall = new Group();
  private readonly east = new Group();
  private readonly garden = new Group();
  private readonly court = new Group();
  private readonly parts: readonly Part[];
  private readonly balcony: readonly Mesh[];
  private readonly band: readonly Mesh[];
  private readonly diners: readonly Mesh[];
  private readonly fans: readonly Mesh[];
  private readonly couples: readonly InstancedMesh[];
  private readonly jets: readonly Mesh[];
  private readonly glasses: Mesh;
  private readonly gates: Mesh;
  private readonly guests: GalaCrowd;
  private readonly diningGuests: GalaCrowd;
  private readonly strollers: GalaCrowd;
  private readonly donuts = new Donuts();
  private readonly spot = new Object3D();
  private readonly at = { u: 0, v: 0, way: 0 };
  private time = 0;
  /** Le temps de la valse : plus vite quand l'orchestre s'emballe */
  private beat = 0;
  private shut = 0;
  private quake = 0;
  private lastX = 1e6;
  private lastY = 1e6;

  constructor(
    scene: Scene,
    farScene: Scene,
    private readonly reach: number
  ) {
    this.room.name = "gala-salle";
    this.panes.name = "gala-vitres";
    const { stone, room } = this;
    const pair = (
      make: (half: 0 | 1) => BufferGeometry,
      material: MeshBasicMaterial,
      name: string
    ) => ([0, 1] as const).map((half) => this.mesh(make(half), material, name));
    const waiters = WAITERS.length;
    this.guests = new GalaCrowd(
      [...GUESTS, ...WAITERS],
      waiters,
      room,
      ORIGIN,
      true
    );
    this.diningGuests = new GalaCrowd(EAST_GUESTS, 0, room, EAST_ORIGIN, true);
    this.strollers = new GalaCrowd(
      STROLLERS,
      GARDEN_WAITERS,
      stone,
      GARDEN_ORIGIN,
      false
    );
    this.balcony = pair(balconyModel, room, "balcon");
    this.band = pair(bandModel, room, "orchestre");
    this.diners = pair(dinersModel, room, "convives");
    this.fans = pair(standCrowd, stone, "public");
    this.glasses = this.mesh(pyramidModel(), room, "coupes");
    this.glasses.position.set(
      PYRAMID[0] - MIDDLE[0],
      MIDDLE[1] - PYRAMID[1],
      6
    );
    this.couples = Array.from({ length: KINDS }, (_, k) => {
      const geometry = coupleModel(k);
      this.geometries.push(geometry);
      const mesh = new InstancedMesh(geometry, room, WALTZ.couples / KINDS);
      mesh.name = "gala-valse";
      mesh.instanceMatrix.setUsage(DynamicDrawUsage);
      mesh.frustumCulled = false;
      return mesh;
    });
    this.hall.add(
      this.mesh(hallModel(), room, "salle"),
      this.mesh(panesModel(), this.panes, "vitres"),
      this.glasses,
      ...this.balcony,
      ...this.band,
      ...this.couples,
      ...this.guests.meshes
    );
    this.east.add(
      this.mesh(eastModel(), room, "banquet"),
      this.mesh(eastPanes(), this.panes, "vitres"),
      ...this.diners,
      ...this.diningGuests.meshes
    );
    const jets = jetsModel();
    this.geometries.push(jets);
    this.jets = [BASIN, APOLLO].map(({ u, v, r }, k) => {
      const mesh = new Mesh(jets, stone);
      mesh.name = "gala-jets";
      mesh.position.set(u - GARDEN_MIDDLE[0], GARDEN_MIDDLE[1] - v, 0);
      mesh.scale.setScalar((r / 36) * (k ? 0.9 : 1));
      return mesh;
    });
    this.gates = this.mesh(gatesModel(), stone, "grilles");
    this.gates.position.z = -SUNK;
    this.garden.add(
      this.mesh(gardenModel(false), stone, "jardin"),
      this.gates,
      ...this.jets,
      ...this.strollers.meshes
    );
    this.court.add(this.mesh(courtModel(false), stone, "cour"), ...this.fans);

    const west = this.mesh(facadeModel(false), stone, "facade");
    const roof = this.mesh(glassModel(), this.glass, "verriere");
    roof.renderOrder = 4;
    west.add(roof);
    const part = (
      middle: Spot,
      size: number,
      near: Object3D,
      far: BufferGeometry,
      inside: Group | null = null
    ): Part => ({
      middle: [DOMAIN.x + middle[0], DOMAIN.y + middle[1]],
      size,
      near,
      far: this.mesh(far, stone, "loin"),
      inside,
      away: 0,
    });
    this.parts = [
      part(MIDDLE, SIZE, west, facadeModel(true), this.hall),
      part(
        EAST_MIDDLE,
        SIZE,
        this.mesh(facadeModel(false, false), stone, "facade"),
        facadeModel(true, false),
        this.east
      ),
      part(GARDEN_MIDDLE, GARDEN, this.garden, gardenModel(true)),
      part(COURT_MIDDLE, SIZE, this.court, courtModel(true)),
    ];
    for (const { middle, near, far, inside } of this.parts) {
      for (const one of [near, far, inside]) {
        one?.position.set(middle[0], -middle[1], DOMAIN.floor);
      }
      scene.add(near);
      if (inside) {
        scene.add(inside);
      }
      farScene.add(far);
    }
    this.dance(1e6, 1e6);
  }

  private mesh(
    geometry: BufferGeometry,
    material: MeshBasicMaterial,
    name: string
  ): Mesh {
    this.geometries.push(geometry);
    const mesh = new Mesh(geometry, material);
    mesh.name = `gala-${name}`;
    return mesh;
  }

  /** La valse : chaque couple à sa place, un pas de côté devant le kart (kx, ky) */
  private dance(kx: number, ky: number) {
    const { spot, at, beat } = this;
    for (let k = 0; k < WALTZ.couples; k++) {
      waltzAt(beat, k, at);
      let x = DOMAIN.x + at.u;
      let y = DOMAIN.y + at.v;
      const away = Math.hypot(x - kx, y - ky);
      if (away < SHY) {
        const push = (SHY - away) / Math.max(1, away);
        x += (x - kx) * push;
        y += (y - ky) * push;
      }
      spot.position.set(
        x - ORIGIN[0],
        ORIGIN[1] - y,
        0.3 + Math.abs(Math.sin(beat * 2.3 + k)) * 0.45
      );
      spot.rotation.set(0, 0, -at.way);
      spot.updateMatrix();
      this.couples[k % KINDS].setMatrixAt(Math.floor(k / KINDS), spot.matrix);
    }
    for (const mesh of this.couples) {
      mesh.instanceMatrix.needsUpdate = true;
    }
  }

  /** La pyramide de coupes : plus le kart passe vite et près, plus elle vacille */
  private rattle(dt: number, x: number, y: number) {
    const gap = Math.hypot(
      x - DOMAIN.x - PYRAMID[0],
      y - DOMAIN.y - PYRAMID[1]
    );
    const moved = Math.hypot(x - this.lastX, y - this.lastY);
    const speed = dt > 0 && moved < 60 ? moved / dt : 0;
    const goal =
      gap < NEAR_GLASS ? (1 - gap / NEAR_GLASS) * Math.min(1, speed / 90) : 0;
    this.quake = Math.max(goal, this.quake * (1 - Math.min(1, dt * 1.4)));
    this.glasses.rotation.set(
      Math.sin(this.time * 31) * 0.13 * this.quake,
      Math.sin(this.time * 37 + 1) * 0.13 * this.quake,
      0
    );
  }

  private animateHall(dt: number, x: number, y: number) {
    this.donuts.step(dt, x, y, inBallroom(x, y, DOMAIN.floor));
    this.beat += dt * this.donuts.tempo;
    bob(this.balcony, this.time * 2.3, 0.35);
    bob(this.band, this.beat * 2.3, 0.5);
    this.dance(x, y);
    this.guests.render(dt, x, y);
    this.rattle(dt, x, y);
  }

  private animateGarden(dt: number, x: number, y: number, racing: boolean) {
    this.strollers.render(dt, x, y);
    this.jets.forEach((mesh, k) => {
      mesh.scale.z =
        mesh.scale.x * (1 + 0.09 * Math.sin(this.time * 1.7 + k * 2));
    });
    const goal = racing ? 1 : 0;
    this.shut += Math.max(-dt / RISE, Math.min(dt / RISE, goal - this.shut));
    this.gates.position.z = -SUNK * (1 - this.shut);
  }

  render(
    dt: number,
    cameraX: number,
    cameraY: number,
    kartX: number,
    kartY: number,
    racing: boolean
  ) {
    const { parts } = this;
    for (const part of parts) {
      const away = Math.hypot(
        cameraX - part.middle[0],
        cameraY - part.middle[1]
      );
      part.away = away;
      part.near.visible = away < this.reach - part.size;
      part.far.visible = !part.near.visible;
      if (part.inside) {
        part.inside.visible = part.near.visible && away < ROOM_SEEN;
      }
    }
    if (parts.some(({ near }) => near.visible)) {
      const night = Math.min(1, Math.max(0, HUB_LIGHT.uNight.value));
      this.panes.color.copy(DAY).lerp(NIGHT, night);
      this.glass.opacity = 0.2 - 0.1 * night;
      this.time += dt;
      const [west, east, garden, court] = parts;
      if (west.away < ALIVE) {
        this.animateHall(dt, kartX, kartY);
      }
      if (east.away < ALIVE) {
        bob(this.diners, this.time * 1.6, 0.25);
        this.diningGuests.render(dt, kartX, kartY);
      }
      if (garden.away < STROLL) {
        this.animateGarden(dt, kartX, kartY, racing);
      }
      if (court.away < ALIVE) {
        bob(this.fans, this.time * (racing ? 6 : 2.6), racing ? 1.1 : 0.3);
      }
    }
    this.lastX = kartX;
    this.lastY = kartY;
  }

  dispose() {
    for (const { near, far, inside } of this.parts) {
      near.removeFromParent();
      far.removeFromParent();
      inside?.removeFromParent();
    }
    for (const crowd of [this.guests, this.diningGuests, this.strollers]) {
      crowd.dispose();
    }
    for (const geometry of this.geometries) {
      geometry.dispose();
    }
    for (const mesh of this.couples) {
      mesh.dispose();
    }
    for (const material of [this.stone, this.room, this.panes, this.glass]) {
      material.dispose();
    }
  }
}

/** Deux moitiés d'un groupe : l'une se penche quand l'autre se redresse */
function bob(halves: readonly Mesh[], phase: number, high: number) {
  halves.forEach((mesh, k) => {
    mesh.position.z = Math.max(0, Math.sin(phase + k * Math.PI)) * high;
  });
}
