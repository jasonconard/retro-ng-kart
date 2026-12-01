import { RACER_PICS, TURNTABLE_PICS, viewPic } from "./racer";

describe("kart views", () => {
  it("keeps the race frames straight and on the diagonals", () => {
    expect(viewPic(0, 32)).toBe(RACER_PICS.GO_FORWARD);
    expect(viewPic(45, 32)).toBe(RACER_PICS.TURN_LEFT);
    expect(viewPic(-45, 32)).toBe(RACER_PICS.TURN_RIGHT);
  });

  it("uses the turntable between them and beyond", () => {
    // 11.25° left: one view after the rear one (16), right: one before
    expect(viewPic(11.25, 32)).toBe(TURNTABLE_PICS[17]);
    expect(viewPic(-22.5, 32)).toBe(TURNTABLE_PICS[14]);
    // Coming toward the camera: seen from the front
    expect(viewPic(180, 32)).toBe(TURNTABLE_PICS[0]);
    expect(viewPic(-90, 32)).toBe(TURNTABLE_PICS[8]);
  });

  it("falls back on the 3 race frames without turntable", () => {
    expect(viewPic(15, 0)).toBe(RACER_PICS.GO_FORWARD);
    expect(viewPic(60, 0)).toBe(RACER_PICS.TURN_LEFT);
    expect(viewPic(-60, 0)).toBe(RACER_PICS.TURN_RIGHT);
  });
});
