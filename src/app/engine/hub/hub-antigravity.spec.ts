import {
  BufferGeometry,
  Color,
  Mesh,
  MeshBasicMaterial,
  Object3D,
  PerspectiveCamera,
  Scene,
  Texture,
  Vector3,
} from "three";
import { describe, expect, it } from "vitest";
import { Driver } from "../models/driver";
import { Difficulty } from "../models/rules";
import { Racer } from "../models/racer";
import { AntiGravityFold, AntiGravityZone } from "../world/antigravity";
import { decalSurface, HubAntiGravity } from "./hub-antigravity";
import {
  HubCircuitFeatures,
  HubFeatures,
  HubFeaturesHost,
} from "./hub-features";
import { IslandDecal } from "./island";

/** The island's flat ground there (a circuit's square: Circuit Tina's 64 px) */
const GROUND = 64;

/** A wall along +x at y 1200 (1000..1400), its left side rising, vertical */
function zone(): AntiGravityZone {
  const points: [number, number][] = [];
  for (let x = 1000; x <= 1400; x += 8) {
    points.push([x, 1200]);
  }
  return {
    points,
    half: 50,
    curb: 6,
    side: -1,
    angle: 90,
    flat: 0.3,
    ramp: 80,
  };
}

function circuit(): HubCircuitFeatures {
  return {
    id: "tina",
    name: "Circuit Tina",
    box: [1000, 1000, 1400, 1400],
    traps: [],
    conveyors: [],
    antiGravity: [zone()],
  };
}

function host(more: Partial<HubFeaturesHost> = {}): HubFeaturesHost {
  return {
    heightAt: () => GROUND,
    isWall: () => false,
    hit: () => false,
    hopHeight: () => 0,
    active: () => true,
    sound: () => undefined,
    ready: () => true,
    push: () => undefined,
    ...more,
  };
}

function kart(x: number, y: number): Racer {
  const racer = new Racer({
    driver: { stats: { traction: 3, handling: 3, speed: 3 } } as Driver,
    rotation: 0,
    difficulty: Difficulty.cc100,
  });
  racer.x = racer.prevX = x;
  racer.y = racer.prevY = y;
  racer.fallStart = -1;
  racer.outAt = -1;
  return racer;
}

const DECAL: IslandDecal = {
  page: 0,
  rect: [64, 128, 320, 320],
  x: 1000,
  y: 1000,
  size: 400,
  fade: 64,
};

describe("hub anti-gravity: Circuit Tina's walls on the island", () => {
  it("reads the wall's texture from its circuit's decal on the atlas", () => {
    const texture = new Texture();
    const surface = decalSurface(
      [1000, 1000, 1400, 1400],
      [{ ...DECAL, x: 0, y: 0, size: 4000 }, DECAL],
      [{ image: "decals-0.png", width: 1024, height: 512 }],
      () => texture
    );
    expect(surface).not.toBeNull();
    expect(surface!.map()).toBe(texture);
    // (its corner, its middle: the rectangle's texels on the page, read top down)
    const [u0, v0] = surface!.uv(1000, 1000);
    expect(u0).toBeCloseTo(64 / 1024);
    expect(v0).toBeCloseTo(128 / 512);
    const [u1, v1] = surface!.uv(1200, 1200);
    expect(u1).toBeCloseTo((64 + 160) / 1024);
    expect(v1).toBeCloseTo((128 + 160) / 512);
    // (no decal over the square: no texture)
    expect(
      decalSurface([5000, 5000, 5400, 5400], [DECAL], [], () => texture)
    ).toBeNull();
  });

  it("stands the wall on the island's ground, its top up the side", () => {
    const scene = new Scene();
    const walls = new HubAntiGravity(scene, [zone()], () => GROUND, null);
    const meshes = scene.children.filter((c): c is Mesh => c instanceof Mesh);
    // (the surface, its back, its neon lines; the first kart's glow, hidden)
    expect(meshes.length).toBe(4);
    expect(meshes.filter((mesh) => mesh.visible)).toHaveLength(3);
    // (the surface: from the ground up to about its half curled, past it the curbs)
    const surface = meshes[0].geometry as BufferGeometry;
    surface.computeBoundingBox();
    const box = surface.boundingBox!;
    expect(box.min.z).toBeGreaterThanOrEqual(GROUND);
    expect(box.min.z).toBeLessThan(GROUND + 1);
    expect(box.max.z).toBeGreaterThan(GROUND + 40);
    walls.render(0, new Color(0.5, 0.4, 0.3));
    expect((meshes[0].material as MeshBasicMaterial).color.getHex()).toBe(
      new Color(0.5, 0.4, 0.3).getHex()
    );
    walls.dispose();
  });

  it("keeps the karts' ground level across a section on a rock wall", () => {
    // (Valhalla's crater's: the rock rises under its curled half, north of y 1190)
    const rock = (_x: number, y: number) =>
      y < 1190 ? GROUND + (1190 - y) * 3 : GROUND;
    const scene = new Scene();
    const plain = new HubAntiGravity(scene, [zone()], rock, null);
    expect(plain.overlay).toBeNull();
    plain.dispose();
    const walls = new HubAntiGravity(
      scene,
      [{ ...zone(), wall: true, neon: "#8ad0ff" }],
      rock,
      null
    );
    const ground = walls.overlay!;
    expect(ground(1200, 1200)).toBe(GROUND);
    expect(ground(1200, 1160)).toBe(GROUND);
    expect(ground(1200, 1146)).toBe(GROUND);
    // (off it: the island's own ground, the rock past its top, its two ends)
    expect(ground(1200, 1130)).toBeNaN();
    expect(ground(1200, 1270)).toBeNaN();
    expect(ground(990, 1200)).toBeNaN();
    expect(ground(1410, 1200)).toBeNaN();
    // (its lines in its own color, not the cyan)
    const neon = scene.children.filter((c): c is Mesh => c instanceof Mesh)[2];
    walls.render(0, null);
    expect((neon.material as MeshBasicMaterial).color.getHexString()).toBe(
      "8ad0ff"
    );
    walls.dispose();
  });

  it("lays the kart on the wall, rolls the camera, hums once going on", () => {
    const walls = new HubAntiGravity(new Scene(), [zone()], () => GROUND, null);
    const obj = new Object3D();
    const camera = new PerspectiveCamera();
    const target = new Vector3();
    // (the wall's middle, on its rising edge: map -y of the centreline)
    const place = (x: number, y: number) => {
      obj.position.set(x, -y, GROUND + 3);
      camera.position.set(x - 60, -y, GROUND + 30);
      target.set(x + 40, -y, GROUND);
      return walls.place(obj, camera, target, x, y, GROUND, 0, 16);
    };
    expect(place(1200, 1300)).toBe(false);
    expect(obj.quaternion.equals(new Object3D().quaternion)).toBe(true);
    expect(place(1200, 1155)).toBe(true);
    // (high up the wall, turned on its side; the camera follows smoothly)
    expect(obj.position.z).toBeGreaterThan(GROUND + 20);
    expect(
      Math.abs(obj.quaternion.x) + Math.abs(obj.quaternion.y)
    ).toBeGreaterThan(0.3);
    expect(camera.up.z).toBeLessThan(1);
    // (still on it: no second hum)
    expect(place(1210, 1155)).toBe(false);
    // (off, back on: a hum again)
    place(1200, 1300);
    expect(place(1200, 1155)).toBe(true);
    walls.dispose();
  });

  it("stops the kart at the wall's top, not on the road nor at its ends", () => {
    const walls = new HubAntiGravity(new Scene(), [zone()], () => GROUND, null);
    const racer = kart(1200, 1150);
    // (the wall's top: map y 1200 - 50 - 6, the rising side -y)
    expect(walls.blocks(racer, 1200, 1141)).toBe(true);
    expect(walls.blocks(racer, 1200, 1146)).toBe(false);
    // (the low side, the ramps' flat ends: open)
    expect(walls.blocks(racer, 1200, 1259)).toBe(false);
    expect(walls.blocks(racer, 1002, 1141)).toBe(false);
    // (already past it: free to drive away)
    expect(walls.blocks(kart(1200, 1142), 1200, 1141)).toBe(false);
    walls.dispose();
  });

  it("slides a kart stopped at the wall's top back down, its nose along the wall", () => {
    const walls = new HubAntiGravity(new Scene(), [zone()], () => GROUND, null);
    const free = () => true;
    // (nose up the wall (-y: heading 180), stopped by its top)
    const racer = kart(1200, 1146);
    racer.rotation = racer.heading = 170;
    racer.againstWall = true;
    expect(walls.settle(racer, free)).toBe(true);
    expect(racer.y).toBeGreaterThan(1146);
    expect(racer.x).toBeCloseTo(1200);
    // (turned toward the road's way nearest to it: +x, heading 90)
    expect(racer.rotation).toBeCloseTo(166);
    expect(racer.heading).toBeCloseTo(166);
    // (again and again: off the top, along the wall)
    for (let i = 0; i < 40; i++) {
      walls.settle(racer, free);
    }
    expect(racer.y).toBeGreaterThan(1200 - 50 - 6 + 18 - 1);
    expect(racer.rotation).toBeLessThan(166);
    // (not on the road below the top, nor off the wall, nor against something)
    for (const [x, y] of [
      [1200, 1200],
      [1200, 1300],
    ]) {
      const low = kart(x, y);
      expect(walls.settle(low, free)).toBe(false);
      expect(low.y).toBe(y);
    }
    const blocked = kart(1200, 1146);
    expect(walls.settle(blocked, () => false)).toBe(false);
    expect(blocked.y).toBe(1146);
    // (driving along the top: slid down, its nose kept)
    const along = kart(1200, 1146);
    along.rotation = along.heading = 90;
    walls.settle(along, free);
    expect(along.y).toBeGreaterThan(1146);
    expect(along.rotation).toBe(90);
    // (stopped on the wall's steep part, under the top: slid on down to the road)
    const resting = kart(1200, 1165);
    expect(walls.settle(resting, free)).toBe(true);
    expect(resting.y).toBeCloseTo(1165.8);
    for (let i = 0; i < 200; i++) {
      walls.settle(resting, free);
    }
    expect(resting.y).toBeGreaterThan(1175);
    expect(resting.y).toBeLessThan(1190);
    // (driving there: left alone)
    const driving = kart(1200, 1165);
    driving.speed = 2;
    expect(walls.settle(driving, free)).toBe(false);
    walls.dispose();
  });

  it("is built with its circuit's group near it, freed away", () => {
    const scene = new Scene();
    const features = new HubFeatures(scene, [circuit()], host(), 600);
    const player = kart(3000, 1200);
    features.tick(0, player);
    expect(features.antiGravity()).toBeNull();
    player.x = 1500;
    features.tick(17, player);
    expect(features.antiGravity()).not.toBeNull();
    expect(scene.children.length).toBeGreaterThan(0);
    player.x = 3000;
    features.tick(34, player);
    expect(features.antiGravity()).toBeNull();
    expect(scene.children.length).toBe(0);
    features.dispose();
  });

  it("shows a kart climbing Toit Néon's façade there on the maps, not in its corridor", () => {
    // (a lane as Toit Néon's: its corridor along +x from x 1000, drawn 728 px west and
    // 400 px south, hub-climb.spec.ts)
    const fold: AntiGravityFold = {
      kind: "fold",
      from: [1040, 532],
      to: [1040, 468],
      radius: 16,
      depth: Math.PI * 16 + 538 - 32 + 40,
      angle: -90,
      rise: 538,
      before: 40,
      shift: [-728, 400],
      base: 37,
    };
    const walls = new HubAntiGravity(new Scene(), [fold], () => GROUND, null);
    // (on its flat start: at the tower's foot)
    expect(walls.drawnAt(1010, 500)).toEqual([1010 - 728, 900]);
    // (up the wall: on the façade, 16 px out from its edge)
    const [x, y] = walls.drawnAt(1340, 500)!;
    expect(x).toBeCloseTo(1040 - 728 + 16, 6);
    expect(y).toBeCloseTo(900, 6);
    // (elsewhere: where it is)
    expect(walls.drawnAt(1200, 700)).toBeNull();
    walls.dispose();
  });
});
