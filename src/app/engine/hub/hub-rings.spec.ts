import { InstancedMesh, Scene } from "three";
import { describe, expect, it } from "vitest";
import { GRAVITY } from "../models/racer";
import {
  FLASH_TIME,
  HubRings,
  JumpRing,
  RING_BOOST,
  RING_KART,
  RingKart,
  ringBonus,
  ringGeometry,
  throughRing,
} from "./hub-rings";

describe("hub rings: a jump's glowing rings", () => {
  // (a ring 30 px round, its centre at (1000, 2000, 300), facing east)
  const ring: JumpRing = [1000, 2000, 300, 30, 0, "#3aa8ff"];

  it("is gone through within its radius, either way, not beside it", () => {
    expect(throughRing(ring, 990, 2000, 300, 1010, 2000, 300)).toBe(true);
    expect(throughRing(ring, 1010, 2010, 290, 990, 2010, 290)).toBe(true);
    // (29 px up: inside; 31 px: outside; not reaching its plane)
    expect(throughRing(ring, 999, 2000, 329, 1001, 2000, 329)).toBe(true);
    expect(throughRing(ring, 999, 2000, 331, 1001, 2000, 331)).toBe(false);
    expect(throughRing(ring, 980, 2000, 300, 999, 2000, 300)).toBe(false);
    // (along its plane: never through)
    expect(throughRing(ring, 1000, 1990, 300, 1000, 2010, 300)).toBe(false);
    // (turned: facing south, 90 degrees)
    const south: JumpRing = [1000, 2000, 300, 30, 90, "#ffc23a"];
    expect(throughRing(south, 1000, 1995, 300, 1000, 2005, 300)).toBe(true);
    expect(throughRing(south, 1000, 1980, 300, 1000, 1990, 300)).toBe(false);
    expect(throughRing(south, 1040, 1995, 300, 1040, 2005, 300)).toBe(false);
  });

  it("boosts more with each ring of a flight, the stronger boost kept", () => {
    expect(ringBonus(1, 1)).toBeCloseTo(1 + RING_BOOST.step);
    expect(ringBonus(1, 3)).toBeCloseTo(1.5);
    expect(ringBonus(1.8, 1)).toBe(1.8);
  });

  it("boosts a fast kart only up to its cap: a 200cc flight never past top × 1.5", () => {
    const top = RING_BOOST.top;
    // (under the cap: the plain factor)
    expect(ringBonus(1, 3, 1.6)).toBeCloseTo(1.5);
    // (200cc's full speed: its flight at top × 1.5 at most, never slowed)
    expect(2.74 * ringBonus(1, 3, 2.74)).toBeCloseTo(top * 1.5);
    expect(ringBonus(1, 1, 3.02)).toBe(1);
    expect(ringBonus(1.2, 3, 4)).toBe(1.2);
  });

  it("counts each ring once a flight, none once landed, and flashes", () => {
    const rings: JumpRing[] = [ring, [1100, 2000, 290, 30, 0, "#b45cff"]];
    const scene = new Scene();
    const hub = new HubRings(scene, rings);
    expect(scene.children.length).toBe(1);
    const kart: RingKart = {
      x: 990,
      y: 2000,
      h: 300 - RING_KART,
      prevX: 990,
      prevY: 2000,
      prevH: 300 - RING_KART,
      airborne: true,
    };
    const move = (x: number) => {
      kart.prevX = kart.x;
      kart.prevH = kart.h;
      kart.x = x;
    };
    move(1005);
    expect(hub.tick(kart, 0)).toBe(1);
    move(1050);
    expect(hub.tick(kart, 10)).toBe(0);
    // (back through the first: not counted again)
    move(995);
    expect(hub.tick(kart, 20)).toBe(0);
    move(1105);
    expect(hub.tick(kart, 30)).toBe(2);
    // (landed: counted again on its next flight)
    kart.airborne = false;
    move(1110);
    hub.tick(kart, 40);
    kart.airborne = true;
    move(1095);
    expect(hub.tick(kart, 50)).toBe(1);
    // (its flash: whiter (its green up), bigger, then back to its colour)
    const mesh = scene.children[0] as InstancedMesh;
    hub.render(50, 1000, -2000);
    const color = mesh.instanceColor?.array ?? [];
    const flashed = color[4];
    hub.render(50 + FLASH_TIME + 50, 1000, -2000);
    expect(flashed).toBeGreaterThan(color[4] + 0.3);
    // (far from the camera: hidden)
    hub.render(60, 9000, -2000);
    expect(mesh.visible).toBe(false);
    hub.dispose();
    expect(scene.children.length).toBe(0);
  });

  it("is cheap: one draw call, a low-poly striped torus", () => {
    const geometry = ringGeometry();
    const triangles = (geometry.index?.count ?? 0) / 3;
    expect(triangles).toBeLessThanOrEqual(160);
    const color = geometry.getAttribute("color");
    expect(color.count).toBe(geometry.getAttribute("position").count);
    expect(new Set(color.array).size).toBe(2);
  });

  it("lengthens a flight: a kart through three rings flies farther", () => {
    // (a lip 90 px over its landing, 15 % up: Lava Works' jump, at full speed)
    const fly = (rings: JumpRing[]) => {
      const hub = new HubRings(new Scene(), rings);
      const level = 1.5;
      let bonus = 1;
      const kart: RingKart = {
        x: 0,
        y: 0,
        h: 90,
        prevX: 0,
        prevY: 0,
        prevH: 90,
        airborne: true,
      };
      let vz = 0.15 * level;
      let ticks = 0;
      while (kart.h > 0 && ticks < 1000) {
        ticks++;
        kart.prevX = kart.x;
        kart.prevH = kart.h;
        kart.x += level * bonus;
        vz -= GRAVITY;
        kart.h += vz;
        const count = hub.tick(kart, ticks);
        if (count > 0) {
          bonus = ringBonus(bonus, count);
          vz += RING_BOOST.lift;
        }
      }
      hub.dispose();
      return kart.x;
    };
    const plain = fly([]);
    const ringed = fly([
      [28, 0, 95, 30, 0, "#3aa8ff"],
      [68, 0, 87, 30, 0, "#b45cff"],
      [108, 0, 73, 30, 0, "#ffc23a"],
    ]);
    expect(plain).toBeGreaterThan(140);
    expect(ringed).toBeGreaterThan(plain + 40);
    expect(ringed).toBeLessThan(plain + 120);
  });
});
