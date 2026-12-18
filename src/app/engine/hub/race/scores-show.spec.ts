import {
  CHASE_END,
  HOP_AT,
  HOP_TIME,
  LOW_END,
  ORBIT_TURN,
  SIDE_END,
  ScoresCamera,
  celebration,
  scoresMood,
  scoresShot,
} from "./scores-show";

describe("scores' show", () => {
  it("films a win: travelling, low shot, then the orbit in a loop", () => {
    expect(scoresMood(1)).toBe("victory");
    expect(scoresShot("victory", 0).shot).toBe("side");
    expect(scoresShot("victory", SIDE_END - 1).shot).toBe("side");
    expect(scoresShot("victory", SIDE_END).shot).toBe("low");
    expect(scoresShot("victory", LOW_END - 1).shot).toBe("low");
    expect(scoresShot("victory", LOW_END)).toEqual({
      shot: "orbit",
      since: LOW_END,
    });
    expect(scoresShot("victory", 60_000).shot).toBe("orbit");
  });

  it("films another place: a 3/4 chase, then the orbit", () => {
    expect(scoresMood(5)).toBe("place");
    expect(scoresShot("place", 0).shot).toBe("chase");
    expect(scoresShot("place", CHASE_END).shot).toBe("orbit");
    expect(scoresShot("place", 20_000).shot).toBe("orbit");
  });

  it("celebrates a win with a hop, a trick and the fist up; a place more calmly", () => {
    const top = celebration("victory", HOP_AT + HOP_TIME / 2);
    expect(top.lift).toBeGreaterThan(2);
    expect(top.spin).toBeCloseTo(180, 0);
    expect(top.arm).toBe(1);
    expect(celebration("victory", HOP_AT + HOP_TIME + 10).lift).toBe(0);
    expect(celebration("victory", 0).arm).toBe(0);
    const calm = [0, 1800, 4000].map((t) => celebration("place", t));
    expect(calm.every((c) => c.lift === 0 && c.spin === 0)).toBe(true);
    expect(calm[1].arm).toBeGreaterThan(0.4);
    expect(calm[2].arm).toBe(0);
  });

  it("orbits the kart in ORBIT_TURN, above the ground", () => {
    const camera = new ScoresCamera();
    const kart = { x: 100, y: -50, z: 2, heading: 0, speed: 30 };
    const flat = () => 0;
    camera.update(kart, "place", CHASE_END, 16, flat);
    const start = camera.position.clone();
    expect(Math.hypot(start.x - 100, start.y + 50)).toBeCloseTo(11, 3);
    expect(start.z).toBeGreaterThan(kart.z + 4);
    camera.update(kart, "place", CHASE_END + ORBIT_TURN / 2, 16, flat);
    // (half a turn: on the other side)
    expect(camera.position.x - 100).toBeCloseTo(-(start.x - 100), 3);
    camera.update(kart, "place", CHASE_END + ORBIT_TURN, 16, flat);
    expect(camera.position.distanceTo(start)).toBeLessThan(1e-6);
    // (a hill under the camera: it stays over it)
    camera.update(kart, "place", CHASE_END + 100, 16, () => 40);
    expect(camera.position.z).toBeGreaterThan(40);
  });

  it("puts the low shot on the ground ahead, looking up at the kart", () => {
    const camera = new ScoresCamera();
    const kart = { x: 0, y: 0, z: 0, heading: 0, speed: 20 };
    camera.update(kart, "victory", 100, 16, () => 0);
    expect(camera.shot).toBe("side");
    camera.update(kart, "victory", SIDE_END, 16, () => 0);
    expect(camera.shot).toBe("low");
    expect(camera.position.x).toBeGreaterThan(10);
    expect(camera.position.z).toBeLessThan(camera.target.z);
    // (fixed: the kart goes by, the camera stays)
    const at = camera.position.clone();
    camera.update({ ...kart, x: 30 }, "victory", SIDE_END + 500, 16, () => 0);
    expect(camera.position.equals(at)).toBe(true);
  });
});
