import {
  GHOST_STEP,
  GhostRecorder,
  decodeGhost,
  encodeGhost,
  ghostAt,
} from "./challenge-ghost";

describe("le fantôme du contre-la-montre", () => {
  /** A run of 60 s: a wide curve, climbing a little, turning */
  function record(): GhostRecorder {
    const recorder = new GhostRecorder();
    for (let t = 0; t <= 60; t += 1 / 60) {
      recorder.record(t, {
        x: 5000 + Math.cos(t / 10) * 900,
        y: 7000 + Math.sin(t / 10) * 900,
        h: 40 + t,
        rotation: (t * 6) % 360,
      });
    }
    return recorder;
  }

  it("s'enregistre 10 fois par seconde et se garde compact", () => {
    const recorder = record();
    expect(recorder.points.length).toBe(Math.round(60 / GHOST_STEP) + 1);
    const save = encodeGhost(recorder.points)!;
    // (4 octets par point en base64 : ~3,2 Ko pour une minute)
    expect(JSON.stringify(save).length).toBeLessThan(3500);
  });

  it("se rejoue au px près, entre ses points aussi", () => {
    const recorder = record();
    const points = decodeGhost(
      JSON.parse(JSON.stringify(encodeGhost(recorder.points)))
    )!;
    expect(points.length).toBe(recorder.points.length);
    for (let i = 0; i < points.length; i += 37) {
      expect(Math.abs(points[i].x - recorder.points[i].x)).toBeLessThanOrEqual(
        1
      );
      expect(Math.abs(points[i].y - recorder.points[i].y)).toBeLessThanOrEqual(
        1
      );
      expect(Math.abs(points[i].h - recorder.points[i].h)).toBeLessThanOrEqual(
        1
      );
    }
    const mid = ghostAt(points, 30.05)!;
    expect(mid.x).toBeCloseTo(5000 + Math.cos(3.005) * 900, -1);
    // (fini : plus de fantôme)
    expect(ghostAt(points, 61)).toBeNull();
  });

  it("refuse une sauvegarde abîmée", () => {
    expect(decodeGhost(null)).toBeNull();
    expect(decodeGhost({ v: 1, x: 0, y: 0, h: 0, data: "%%%" })).toBeNull();
    expect(decodeGhost({ v: 2 })).toBeNull();
  });
});
