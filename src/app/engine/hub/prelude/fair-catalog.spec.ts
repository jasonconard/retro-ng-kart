import { EN } from "../../../shared/i18n/en";
import { FR, type TextKey } from "../../../shared/i18n/fr";
import { STAND_ARENAS } from "./fair-stands";
import {
  CROSSES,
  FAIR_CHALLENGES,
  FAIR_STARTS,
  FULL,
  FULL_GIFT,
  HALF,
  HALF_GIFT,
  decodeFair,
  fairFromPrelude,
  fairOf,
  freshFair,
  giftsDue,
  isFair,
  rustineLines,
  stamped,
} from "./fair-catalog";
import { freshPrelude, insidePrelude } from "./prelude-catalog";
import { KART_GADGETS } from "../../../menu/catalog";
import { PAINTS } from "../../../menu/paints";

describe("fair-catalog : le carnet de fête", () => {
  it("a dix attractions, chacune sur l'île du prélude, à part des autres", () => {
    expect(FULL).toBe(10);
    expect(new Set(FAIR_CHALLENGES.map((one) => one.id)).size).toBe(10);
    for (const { id, start, medals, lower } of FAIR_CHALLENGES) {
      expect(isFair({ id })).toBe(true);
      expect(insidePrelude(start!.x, start!.y), id).toBe(true);
      // (du bronze à l'or : toujours plus dur)
      const [bronze, silver, gold] = medals;
      expect(lower ? bronze > silver : bronze < silver, id).toBe(true);
      expect(lower ? silver > gold : silver < gold, id).toBe(true);
      for (const other of FAIR_CHALLENGES) {
        if (other.id !== id) {
          expect(
            Math.hypot(start!.x - other.start!.x, start!.y - other.start!.y),
            `${id} ${other.id}`
          ).toBeGreaterThan(60);
        }
      }
    }
    expect(isFair({ id: "trial-village" })).toBe(false);
  });

  it("retrouve l'attraction d'une arène, d'une course", () => {
    expect(fairOf("casse-boites")?.id).toBe("fair-boxes");
    expect(fairOf("gardien")?.id).toBe("fair-guardian");
    expect(fairOf("course-voisins")?.id).toBe("fair-race");
    expect(fairOf("sand-serpent")).toBeNull();
    for (const { id } of STAND_ARENAS) {
      expect(fairOf(id), id).not.toBeNull();
    }
    expect(FAIR_STARTS.map((one) => one.id)).not.toContain("fair-guardian");
  });

  it("dit chaque attraction en français et en anglais, en une bulle", () => {
    for (const { id } of FAIR_CHALLENGES) {
      for (const texts of [FR, EN]) {
        expect(texts[`fair.try.${id}` as TextKey]?.length, id).toBeGreaterThan(
          5
        );
        expect(
          texts[`fair.try.${id}` as TextKey].length,
          id
        ).toBeLessThanOrEqual(110);
        expect(texts[`fair.desc.${id}` as TextKey], id).toBeTruthy();
      }
    }
  });

  it("cache ses croix loin les unes des autres", () => {
    for (const [k, [x, y]] of CROSSES.entries()) {
      expect(insidePrelude(x, y)).toBe(true);
      const [nx, ny] = CROSSES[(k + 1) % CROSSES.length];
      expect(Math.hypot(x - nx, y - ny)).toBeGreaterThan(800);
    }
  });

  it("tamponne une fois chacune, dans n'importe quel ordre", () => {
    let save = freshFair();
    for (const { id } of [...FAIR_CHALLENGES].reverse()) {
      save = stamped(save, id)!;
      expect(stamped(save, id)).toBeNull();
    }
    expect(save.stamps.length).toBe(FULL);
    expect(stamped(save, "drift-village")).toBeNull();
  });

  it("donne l'accessoire à mi-carnet, la peinture au carnet plein, une fois", () => {
    const with_ = (n: number, gifts: string[] = []) => ({
      ...freshFair(),
      stamps: FAIR_CHALLENGES.slice(0, n).map((one) => one.id),
      gifts,
    });
    expect(giftsDue(with_(HALF - 1))).toEqual([]);
    expect(giftsDue(with_(HALF))).toEqual([HALF_GIFT]);
    expect(giftsDue(with_(HALF, [HALF_GIFT]))).toEqual([]);
    expect(giftsDue(with_(FULL, [HALF_GIFT]))).toEqual([FULL_GIFT]);
    expect(KART_GADGETS.some((part) => part.id === HALF_GIFT)).toBe(true);
    expect(PAINTS.some((paint) => paint.id === FULL_GIFT)).toBe(true);
  });

  it("relit sa sauvegarde, sans rien d'inconnu", () => {
    expect(decodeFair(null)).toBeNull();
    expect(decodeFair({ version: 2 })).toBeNull();
    expect(
      decodeFair({
        version: 1,
        stamps: ["fair-race", "autre", "drift-prelude"],
        met: true,
        gifts: ["cle-kermesse", 3],
      })
    ).toEqual({
      version: 1,
      stamps: ["drift-prelude", "fair-race"],
      met: true,
      gifts: ["cle-kermesse"],
      rings: 0,
    });
    expect(decodeFair({ version: 1, rings: 12.6 })?.rings).toBe(12);
    expect(decodeFair({ version: 1, stamps: "x" })?.stamps).toEqual([]);
  });

  it("reprend les leçons d'une partie d'avant lui ; vide pour une plus vieille", () => {
    const prelude = freshPrelude();
    prelude.lessons.drive = true;
    prelude.lessons.items = true;
    prelude.guardian = true;
    expect(fairFromPrelude(prelude).stamps).toEqual([
      "drift-prelude",
      "fair-boxes",
      "fair-cannon",
      "fair-guardian",
    ]);
    expect(fairFromPrelude({ ...prelude, legacy: true })).toEqual(freshFair());
    expect(fairFromPrelude(null)).toEqual(freshFair());
  });

  it("fait accueillir Tante Rustine, puis proposer ce qui n'est pas tamponné", () => {
    expect(rustineLines(freshFair())).toEqual([
      "fair.rustine.1",
      "fair.rustine.2",
    ]);
    const met = { ...freshFair(), met: true };
    expect(rustineLines(met)).toEqual(["fair.try.drift-prelude"]);
    expect(rustineLines({ ...met, stamps: ["drift-prelude"] })).toEqual([
      "fair.try.jump-prelude",
    ]);
    const all = FAIR_CHALLENGES.map((one) => one.id);
    expect(rustineLines({ ...met, stamps: all })[0]).toBe("fair.rustine.full");
  });
});
