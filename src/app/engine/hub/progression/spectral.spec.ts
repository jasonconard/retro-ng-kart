import {
  lanternReach,
  LIGHT_REACH,
  NIGHT_OFF,
  NIGHT_ON,
  postAt,
  shownAt,
  SpectralLantern,
} from "./spectral";
import { GHOST_CHESTS, GHOST_POSTS, GHOST_WAYS } from "./spectral-places";

const kart = (x: number, y: number, h: number, airborne = false) => ({
  x,
  y,
  h,
  airborne,
});
const gorge = GHOST_WAYS.find((one) => one.id === "gorge")!;
const [mx, my, mz] = gorge.line[3];
const away = kart(0, 0, 0);

describe("la portée de la lanterne", () => {
  it("porte plus loin pour le Capitaine jouable, pour lui seul", () => {
    expect(lanternReach("loki")).toBe(LIGHT_REACH);
    expect(lanternReach(undefined)).toBe(LIGHT_REACH);
    const far = lanternReach("capitaine-fantome");
    expect(far).toBeGreaterThan(LIGHT_REACH * 1.5);
    expect(shownAt(LIGHT_REACH, 1)).toBe(0);
    expect(shownAt(LIGHT_REACH, 1, far)).toBe(1);
    expect(shownAt(far, 1, far)).toBe(0);
  });
});

describe("la lanterne spectrale", () => {
  it("brûle la nuit, avec la capacité ; sans hésiter au crépuscule", () => {
    const one = new SpectralLantern();
    expect(one.tick(away, 1, false)).toBeNull();
    expect(one.lit).toBe(false);
    expect(one.tick(away, NIGHT_ON - 0.05, true)).toBeNull();
    expect(one.tick(away, NIGHT_ON + 0.05, true)).toBe("lit");
    expect(one.tick(away, NIGHT_ON - 0.05, true)).toBeNull();
    expect(one.lit).toBe(true);
    expect(one.tick(away, NIGHT_OFF - 0.01, true)).toBe("out");
    expect(one.lit).toBe(false);
  });

  it("éteinte, une passerelle n'est nulle part ; allumée, elle porte, sans aucun bord", () => {
    const one = new SpectralLantern();
    for (const { line } of GHOST_WAYS) {
      for (const [x, y, z] of line) {
        expect(one.at(x, y, z)).toBeNull();
      }
    }
    one.tick(away, 1, true);
    expect(one.at(mx, my, mz)?.h).toBeCloseTo(mz, 0);
    for (const deck of one.decks) {
      for (const [x, y, z] of deck.line) {
        for (let a = 0; a < 6; a++) {
          for (const r of [0, 20, 24, 30]) {
            const at = one.at(x + Math.cos(a) * r, y + Math.sin(a) * r, z);
            expect(at?.rim ?? false).toBe(false);
          }
        }
      }
    }
    // (de tout en bas : rien au-dessus ne l'arrête)
    expect(one.at(mx, my, 100)).toBeNull();
  });

  it("le jour se lève, le kart dessus : elle tient jusqu'à ce qu'il en descende, un saut compris", () => {
    const one = new SpectralLantern();
    one.tick(away, 1, true);
    one.tick(kart(mx, my, mz), 1, true);
    expect(one.on).toBeGreaterThanOrEqual(0);
    for (const step of [
      kart(mx, my, mz),
      kart(mx + 4, my, mz + 9, true),
      kart(mx + 9, my, mz - 6, true),
      kart(mx + 12, my, mz - 1),
    ]) {
      expect(one.tick(step, 0, true)).toBeNull();
      expect(one.at(step.x, step.y, step.h)).not.toBeNull();
    }
    const [x, y, z] = gorge.line[0];
    expect(one.tick(kart(x - 60, y, z), 0, true)).toBe("out");
    expect(one.at(mx, my, mz)).toBeNull();
  });

  it("tombé à côté, elle le lâche ; emmené ailleurs, elle s'éteint", () => {
    const one = new SpectralLantern();
    one.tick(away, 1, true);
    one.tick(kart(mx, my, mz), 1, true);
    one.tick(kart(mx, my + 60, mz - 40, true), 0, true);
    expect(one.lit).toBe(false);
    one.tick(away, 1, true);
    one.leave();
    expect(one.lit).toBe(false);
  });

  it("sa lumière faiblit au loin ; les coffres et les bornes, de tout près seulement", () => {
    expect(shownAt(0, 1)).toBe(1);
    expect(shownAt(LIGHT_REACH, 1)).toBe(0);
    expect(shownAt(0, 0)).toBe(0);
    const one = new SpectralLantern();
    const chest = GHOST_CHESTS[0];
    const near = kart(chest.x + 5, chest.y, chest.z);
    expect(one.chest(near)).toBeNull();
    one.tick(near, 1, true);
    expect(one.chest(near)).toBe(chest);
    expect(one.chest(kart(chest.x + 40, chest.y, chest.z))).toBeNull();
    const post = GHOST_POSTS[0];
    expect(postAt(kart(post.x + 30, post.y, post.z))).toBe(post);
    expect(postAt(kart(post.x, post.y + 90, post.z))).toBeNull();
  });
});
