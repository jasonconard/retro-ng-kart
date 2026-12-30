import places from "../../../../../tools/sfx/game-sounds-11.json";
import crater from "../../../../../tools/sfx/game-sounds-12.json";
import { BELLS as PERCHED } from "../canopy/canopy-layout";
import { GEYSERS } from "../eastcoast/black-layout";
import { GEYSER_EVERY, GEYSER_WARN, Geysers } from "../eastcoast/geysers";
import { DRUMS } from "../frogs/frogs-layout";
import type { Island } from "../island";
import { BELLS } from "../torii/torii-layout";
import { readySounds } from "./game-sounds";
import { PlaceSounds } from "./place-sounds";
import {
  SITE_CALLS,
  TUNES,
  barRate,
  noteRate,
  siteAhead,
  siteAway,
} from "./site-sounds";

const EMPTY = {
  info: { propTypes: [], region: 100, cell: 100 },
  region: () => null,
} as unknown as Island;
const view = (x: number, y: number) => ({
  x,
  y,
  apart: false,
  airship: null,
  cars: [],
});

describe("les sons des lieux", () => {
  it("les airs sont ceux de la page d'écoute, une note par cloche et par tambour", () => {
    const heard = new Map<string, number[] | undefined>();
    for (const one of [...places, ...crater].flatMap(
      ({ sounds }): { id: string }[] => sounds
    )) {
      heard.set(one.id, (one as { tune?: number[] }).tune);
    }
    for (const [id, tune] of Object.entries(TUNES)) {
      expect([...tune], id).toEqual(heard.get(id));
    }
    expect(TUNES["toriis-cloche"]).toHaveLength(BELLS.length);
    expect(TUNES["perche-cloche"]).toHaveLength(PERCHED.length);
    expect(TUNES["grenouilles-tambour"]).toHaveLength(DRUMS.length);
    expect(noteRate("grenouilles-tambour", 4)).toBeCloseTo(2);
    expect(noteRate("toriis-cloche", 99)).toBe(1);
    expect(noteRate("toriis-cloche", -1)).toBeCloseTo(2 ** (7 / 12));
  });

  it("le xylophone monte puis redescend, sans saut d'une lame à l'autre", () => {
    expect(barRate(0)).toBe(1);
    expect(barRate(7)).toBeCloseTo(2 ** (16 / 12));
    expect(barRate(13)).toBeCloseTo(barRate(1));
    for (let bar = 0; bar < 60; bar++) {
      const step = 12 * Math.log2(barRate(bar + 1) / barRate(bar));
      expect(Math.abs(step)).toBeLessThan(3.01);
    }
  });

  it("chaque lieu a sa signature toutes les 20 à 40 s, tout près seulement", () => {
    for (const call of SITE_CALLS) {
      const [x, y] = call.spots[0];
      const sounds = new PlaceSounds(() => 0.5);
      const at: number[] = [];
      for (let t = 0; t < 300; t++) {
        for (const shot of sounds.update(EMPTY, view(x, y), 1)) {
          if (shot.id === call.id) {
            at.push(t);
          }
        }
      }
      expect(at.length, call.id).toBeGreaterThan(6);
      for (let k = 1; k < at.length; k++) {
        expect(at[k] - at[k - 1]).toBeGreaterThanOrEqual(20);
        expect(at[k] - at[k - 1]).toBeLessThanOrEqual(41);
      }
      const far = new PlaceSounds(() => 0.5);
      for (let t = 0; t < 100; t++) {
        const shots = far.update(EMPTY, view(x, y - call.reach - 1500), 1);
        expect(shots.some(({ id }) => id === call.id)).toBe(false);
      }
    }
  });

  it("les sons d'un lieu se chargent en approchant, une seule fois", () => {
    const wheel = SITE_CALLS.find(({ id }) => id === "foire-roue")!;
    const [x, y] = wheel.spots[0];
    expect(siteAway(wheel, x + 30, y)).toBe(30);
    expect(siteAhead(wheel, x + 900, y)).toBe("foire");
    expect(siteAhead(wheel, x + 1000, y)).toBeNull();
    const sounds = new PlaceSounds(() => 0.5);
    for (let t = 0; t < 5; t++) {
      sounds.update(EMPTY, view(x + 900, y), 1);
    }
    // (le camp des ballons est voisin)
    expect(sounds.arriving).toEqual(["foire", "ballon"]);
    expect(readySounds("foire")).toHaveLength(4);
  });

  it("un geyser proche bouillonne, puis jaillit, une fois par tour", () => {
    const geysers = new Geysers();
    const { x, y } = GEYSERS[0];
    const heard: [number, string][] = [];
    for (let t = 0; t < GEYSER_EVERY; t++) {
      geysers.tick();
      const what = geysers.begins(x, y);
      if (what) {
        heard.push([t, what]);
        expect(geysers.share).toBe(1);
      }
      expect(geysers.begins(x, y + 5000)).toBeNull();
    }
    expect(heard.map(([, what]) => what)).toEqual(["bout", "jet"]);
    expect(heard[1][0] - heard[0][0]).toBe(GEYSER_WARN);
  });
});
