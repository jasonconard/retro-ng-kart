import { TestBed } from "@angular/core/testing";
import { MeshBasicMaterial, Scene } from "three";
import { Driver } from "../models/driver";
import { Racer } from "../models/racer";
import { AudioService } from "../services/audio.service";
import { CURB_STEP, RacerService } from "../services/racer.service";
import { TerrainProvider } from "../terrain/terrain-provider";
import {
  HubStreets,
  STREET_TILE,
  StreetSet,
  StreetsInfo,
  markCovers,
} from "./hub-streets";

/** Un bloc de 96 px, un trou au milieu, un bateau à l'ouest, un tiret dans la rue */
const INFO: StreetsInfo = {
  unit: 8,
  height: 1.2,
  low: 0.2,
  drop: [8, 3, 6],
  gutter: [56, 57, 64],
  styles: [
    {
      slabs: [
        [180, 178, 172],
        [174, 171, 165],
      ],
      curb: [214, 211, 203],
      face: [138, 136, 132],
      court: [163, 159, 158],
      lawn: [132, 168, 96],
    },
  ],
  colors: [[232, 230, 220]],
  blocks: [
    {
      s: 0,
      r: [
        [100, 100, 196, 100, 196, 196, 100, 196].map((v) => v * 8),
        [140, 140, 140, 156, 156, 156, 156, 140].map((v) => v * 8),
      ],
      c: ["1111", "0000"],
    },
  ],
  courts: [],
  drops: [[100, 120, 1, 0]],
  marks: [[80, 148, 90, 14, 1.4, 0]],
};

describe("StreetSet", () => {
  const set = new StreetSet(INFO);

  it("un trottoir à 1,2 px, rien sur la chaussée ni dans son trou", () => {
    expect(set.lift(180, 180)).toBeCloseTo(1.2);
    expect(set.lift(120, 180)).toBeCloseTo(1.2);
    expect(set.lift(80, 148)).toBe(0);
    expect(set.lift(148, 148)).toBe(0);
    expect(set.lift(-5000, 90_000)).toBe(0);
  });

  it("abaissé au bateau, en pente jusqu'au trottoir", () => {
    expect(set.lift(102.5, 120)).toBeLessThan(0.9);
    expect(set.lift(101.9, 120)).toBeLessThan(set.lift(104.5, 120));
    expect(set.lift(107, 120)).toBeCloseTo(1.2);
    expect(set.lift(104, 180)).toBeCloseTo(1.2);
  });
});

describe("HubStreets", () => {
  function drawn(height: (x: number, y: number) => number) {
    const scene = new Scene();
    const streets = new HubStreets(
      scene,
      new StreetSet(INFO),
      { height, loaded: () => true, biome: () => 3 },
      new MeshBasicMaterial(),
      800,
      1000
    );
    streets.update(148, 148);
    return { scene, streets };
  }

  it("dessine le dessus sur le sol, à la hauteur du trottoir", () => {
    const { scene, streets } = drawn(() => 40);
    expect(scene.children).toHaveLength(1);
    expect(streets.triangles).toBeGreaterThan(50);
    expect(streets.triangles).toBeLessThan(900);
    const at = scene.children[0] as unknown as {
      geometry: {
        getAttribute(name: string): { array: Float32Array; count: number };
      };
    };
    const { array } = at.geometry.getAttribute("position");
    let top = 0;
    let area = 0;
    for (let k = 0; k < array.length; k += 9) {
      const [ax, ay, az, bx, by, bz, cx, cy, cz] = array.slice(k, k + 9);
      top = Math.max(top, az, bz, cz);
      const flat = Math.min(az, bz, cz) > 40.29;
      const size = Math.abs((bx - ax) * (cy - ay) - (cx - ax) * (by - ay)) / 2;
      // (le dessus seul : ni la face, ni le caniveau, ni la bordure par-dessus)
      if (flat && Math.max(az, bz, cz) <= 41.2 + 1e-3) {
        area += size;
      }
    }
    // (la bordure dépasse un peu des dalles)
    expect(top).toBeCloseTo(41.32);
    // (la surface pavée : le carré moins son trou ; le bas du bateau en moins, un peu de bordure et le
    // tiret)
    expect(area).toBeGreaterThan(96 * 96 - 16 * 16 - 80);
    expect(area).toBeLessThan(96 * 96 - 16 * 16 + 120);
  });

  it("suit un sol en pente et défait ce qui est loin", () => {
    const { scene, streets } = drawn((x, y) => x * 0.1 + y * 0.05);
    expect(scene.children).toHaveLength(1);
    streets.update(148 + 6 * STREET_TILE, 148);
    expect(scene.children).toHaveLength(0);
    streets.dispose();
  });
});

describe("un kart sur un trottoir", () => {
  const set = new StreetSet(INFO);
  const terrain: TerrainProvider = {
    ground: () => 1,
    isWater: () => false,
    ledges: true,
    rideAt: () => 10,
    curbAt: (x, y) => set.lift(x, y),
    heightAt: (x, y) => 10 + set.lift(x, y),
  };

  it("monte et descend doucement, sans mur ni décollage", () => {
    TestBed.configureTestingModule({
      providers: [{ provide: AudioService, useValue: {} }],
    });
    const service = TestBed.inject(RacerService);
    service.terrain = terrain;
    const racer = new Racer({
      driver: { stats: {} } as Driver,
      x: 70,
      y: 180,
    } as ConstructorParameters<typeof Racer>[0]);
    service.resetHeight(racer);
    let last = racer.h;
    let highest = 0;
    for (let x = 70; x <= 230; x += 3.5) {
      racer.prevX = racer.x;
      expect(service.blocked(racer, x, 180)).toBe(false);
      racer.x = x;
      expect(service.updateHeight(racer)).toBeNull();
      expect(racer.airborne).toBe(false);
      expect(racer.prevH).toBeCloseTo(last);
      expect(Math.abs(racer.h - last)).toBeLessThanOrEqual(CURB_STEP + 1e-6);
      last = racer.h;
      highest = Math.max(highest, racer.h);
    }
    expect(highest).toBeCloseTo(11.2);
    expect(racer.h).toBeCloseTo(10);
    // (aucune pente pour la physique : la vitesse n'y perd rien)
    racer.x = 98;
    racer.rotation = 90;
    expect(service.gradeAhead(racer)).toBe(0);
    service.terrain = null;
  });
});

describe("markCovers", () => {
  it("finds a start line's white squares on its black band", () => {
    const band = [3230, 12_440, 90, 72, 8, 2];
    expect(markCovers(band, 3232, 12_410)).toBe(true);
    expect(markCovers(band, 3236, 12_410)).toBe(false);
    expect(markCovers(band, 3232, 12_480)).toBe(false);
  });
});
