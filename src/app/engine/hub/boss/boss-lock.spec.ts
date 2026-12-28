import { middleOf } from "./boss-foe";
import { BossLock, lockTilt } from "./boss-lock";

const run = (
  lock: BossLock,
  heading: number,
  boss: { bearing: number; distance: number } | null,
  ms: number
) => {
  let jump = 0;
  for (let t = 0; t < ms; t += 16) {
    const was = lock.yaw;
    lock.step(heading, boss, 16);
    const turn = lock.yaw - was;
    jump = Math.max(jump, Math.abs(Math.atan2(Math.sin(turn), Math.cos(turn))));
  }
  return jump;
};
const off = (a: number, b: number) =>
  Math.abs(Math.atan2(Math.sin(a - b), Math.cos(a - b)));

describe("le boss ciblé", () => {
  it("un appui cible, un autre arrête ; une touche tenue ne compte qu'une fois", () => {
    const lock = new BossLock();
    lock.key(true);
    lock.key(true);
    expect(lock.wanted).toBe(true);
    lock.key(false);
    expect(lock.wanted).toBe(true);
    lock.key(true);
    expect(lock.wanted).toBe(false);
  });

  it("sans demande : la caméra derrière le kart, rien de changé", () => {
    const lock = new BossLock();
    run(lock, 1.2, { bearing: 0, distance: 100 }, 500);
    expect(lock.share).toBe(0);
    expect(lock.yaw).toBe(1.2);
  });

  it("tourne jusqu'au boss, même derrière le kart, et revient sans saut", () => {
    const lock = new BossLock();
    run(lock, 3, null, 50);
    lock.wanted = true;
    const boss = { bearing: 0.1, distance: 200 };
    expect(run(lock, 3, boss, 1500)).toBeLessThan(0.4);
    expect(lock.share).toBe(1);
    expect(off(lock.yaw, 0.1)).toBeLessThan(0.02);
    lock.wanted = false;
    expect(run(lock, 3, boss, 800)).toBeLessThan(0.9);
    expect(lock.share).toBe(0);
    expect(off(lock.yaw, 3)).toBeLessThan(0.001);
  });

  it("le boss frôlé : la caméra ne fait pas volte-face", () => {
    const lock = new BossLock();
    lock.wanted = true;
    run(lock, 0, { bearing: 0, distance: 200 }, 1000);
    expect(
      run(lock, 0, { bearing: Math.PI * 0.9, distance: 8 }, 200)
    ).toBeLessThan(0.02);
  });

  it("rien à cibler un moment : la vue normale, puis le boss repris", () => {
    const lock = new BossLock();
    lock.wanted = true;
    run(lock, 0, { bearing: 1, distance: 200 }, 1000);
    run(lock, 0, null, 800);
    expect(lock.share).toBe(0);
    run(lock, 0, { bearing: 1, distance: 200 }, 1500);
    expect(off(lock.yaw, 1)).toBeLessThan(0.02);
  });
});

describe("dos à un mur", () => {
  it("le kart déjà dans l'image : la pente ne change pas", () => {
    expect(lockTilt(45, 20, 0.05)).toBe(0.05);
  });

  it("la caméra montée ou collée : penchée, le kart et le boss dans l'image (100° de haut)", () => {
    const half = (50 * Math.PI) / 180;
    for (const [ahead, below] of [
      [30, 45],
      [12, 35],
      [2, 30],
    ]) {
      const tilt = lockTilt(ahead, below, 0.05);
      expect(Math.atan2(below, ahead) - tilt).toBeLessThan(half * 1.03);
      expect(tilt).toBeLessThan(half * 0.75);
    }
  });
});

describe("où regarder", () => {
  it("plusieurs corps : leur milieu, le même quel que soit l'ordre", () => {
    const bodies = [
      { x: 0, y: 0 },
      { x: 90, y: 0 },
      { x: 0, y: 30 },
    ];
    const at = middleOf(bodies)!;
    expect(at.x).toBeCloseTo(30);
    expect(at.y).toBeCloseTo(10);
    const back = middleOf([...bodies].reverse())!;
    expect(back.x).toBeCloseTo(at.x);
    expect(back.y).toBeCloseTo(at.y);
    expect(middleOf([])).toBeUndefined();
  });
});
