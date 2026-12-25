import { describe, expect, it } from "vitest";
import {
  LAND_SIDE,
  PAINTS,
  emptyGrid,
  evenStroke,
  fill,
  gridAt,
  isEmpty,
  packGrid,
  paintIndex,
  paintStroke,
  placeOf,
  softStroke,
  unpackGrid,
} from "./paint";

const HERE = { x: 0, y: 0 };
const count = (grid: Uint8Array, value: number) =>
  grid.reduce((sum, one) => sum + (one === value ? 1 : 0), 0);

describe("les grilles d'une île", () => {
  it("passent d'un point à son endroit", () => {
    expect(gridAt(0, 0)).toBe(64 * LAND_SIDE + 64);
    expect(placeOf(gridAt(160, -320))).toEqual({ x: 160, y: -320 });
    expect(gridAt(2000, 0)).toBe(-1);
  });

  it("peignent un disque net, ou un bord qui s'éclaircit", () => {
    const sharp = paintStroke(
      emptyGrid(),
      HERE,
      HERE,
      { radius: 160, edge: 0 },
      2
    );
    // (un disque de 10 cases de rayon)
    expect(count(sharp, 2)).toBeGreaterThan(290);
    expect(count(sharp, 2)).toBeLessThan(330);
    const blurred = paintStroke(
      emptyGrid(),
      HERE,
      HERE,
      { radius: 160, edge: 1 },
      2
    );
    expect(count(blurred, 2)).toBeLessThan(count(sharp, 2) * 0.7);
    expect(blurred[gridAt(0, 0)]).toBe(2);
  });

  it("rendent la même grille quand rien ne change, et ne touchent pas l'ancienne", () => {
    const first = emptyGrid();
    const brush = { radius: 80, edge: 0 };
    const second = paintStroke(first, HERE, { x: 300, y: 0 }, brush, 1);
    expect(isEmpty(first)).toBe(true);
    expect(second[gridAt(304, 0)]).toBe(1);
    expect(paintStroke(second, HERE, HERE, brush, 1)).toBe(second);
  });

  it("adoucissent peu à peu, et reviennent", () => {
    const brush = { radius: 60, edge: 0 };
    const once = softStroke(emptyGrid(), HERE, HERE, brush, 0.4);
    const twice = softStroke(once, HERE, HERE, brush, 0.4);
    expect(once[gridAt(0, 0)]).toBe(102);
    expect(twice[gridAt(0, 0)]).toBe(204);
    expect(isEmpty(softStroke(twice, HERE, HERE, brush, -1))).toBe(true);
  });

  it("remplissent une région, sans passer la mer", () => {
    const biomes = emptyGrid();
    const isle = (x: number) =>
      paintStroke(biomes, { x, y: 0 }, { x, y: 0 }, { radius: 96, edge: 0 }, 1);
    const [left, right] = [isle(-400), isle(400)];
    const both = left.map((value, k) => value || right[k]);
    const out = fill(emptyGrid(), both, gridAt(-400, 0), 5);
    expect(count(out, 5)).toBe(count(left, 1));
    expect(out[gridAt(400, 0)]).toBe(0);
    expect(isEmpty(fill(emptyGrid(), both, gridAt(0, 0), 5))).toBe(true);
  });

  it("lissent une limite en dents de scie", () => {
    const biomes = emptyGrid().map((_, k) => 1 + (k % LAND_SIDE < 64 ? 0 : 1));
    const spike = gridAt(-64, 0);
    biomes[spike] = 2;
    const out = evenStroke(biomes, biomes, HERE, HERE, {
      radius: 200,
      edge: 0,
    });
    expect(out[spike]).toBe(1);
    expect(count(out, 2)).toBe(count(biomes, 2) - 1);
  });

  it("s'écrivent en texte court et se relisent", () => {
    const grid = paintStroke(
      emptyGrid(),
      { x: -300, y: -200 },
      { x: 400, y: 250 },
      { radius: 180, edge: 0.6 },
      paintIndex("snow")
    );
    const text = packGrid(grid);
    expect(text.length).toBeLessThan(6000);
    expect(unpackGrid(text, PAINTS.length)).toEqual(grid);
    expect(unpackGrid(text, 1)).toBeNull();
    expect(unpackGrid(text.slice(0, 40), 99)).toBeNull();
    expect(unpackGrid("€", 99)).toBeNull();
    expect(unpackGrid(null, 99)).toBeNull();
  });
});
