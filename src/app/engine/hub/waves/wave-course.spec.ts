import { Racer } from "../../models/racer";
import { ATOLL, islet, toIslet } from "../islets/islets";
import { crosses, insidePolygon } from "../race/hub-race-data";
import {
  POWER_AI,
  POWER_MAX,
  POWER_STEP,
  WRECK,
  WaveBuoys,
  inWreck,
  seaState,
  waveCourse,
  waveSite,
} from "./wave-course";

describe("la course des vagues", () => {
  const course = waveCourse();
  const waves = course.waves!;
  const line = course.racingLine.points;
  const n = line.length;

  /** Un kart mené le long de la ligne, écarté vers sa droite de `off` px */
  const ride = (ai: boolean, laps: number, off = 0) => {
    const racer = { x: line[0].x, y: line[0].y, ai: ai ? {} : null } as Racer;
    const told: boolean[] = [];
    const rule = new WaveBuoys(waves, line, (_, good) => told.push(good));
    for (let k = 0; k < n * laps; k++) {
      const p = line[k % n];
      const q = line[(k + 1) % n];
      const l = Math.hypot(q.x - p.x, q.y - p.y);
      racer.x = p.x - ((q.y - p.y) / l) * off;
      racer.y = p.y + ((q.x - p.x) / l) * off;
      rule.tick([racer], k * 80);
    }
    return { racer, told, rule };
  };

  it("un tour d'une quarantaine de secondes, dans son dôme, sa grille derrière la ligne", () => {
    const length = line.reduce(
      (sum, p, i) =>
        sum + Math.hypot(line[(i + 1) % n].x - p.x, line[(i + 1) % n].y - p.y),
      0
    );
    expect(length).toBeGreaterThan(3500);
    expect(length).toBeLessThan(4600);
    for (const p of [...line, ...course.grid]) {
      expect(insidePolygon(course.dome, p.x, p.y)).toBe(true);
    }
    expect(course.grid.length).toBe(8);
    const angle = (course.start.direction * Math.PI) / 180;
    for (const p of course.grid) {
      expect(
        (p.x - course.start.x) * Math.sin(angle) +
          (p.y - course.start.y) * Math.cos(angle)
      ).toBeLessThan(-10);
    }
  });

  it("la ligne ne coupe chaque porte qu'une fois", () => {
    for (const gate of course.checkpoints) {
      const cuts = line.filter((p, i) => {
        const q = line[(i + 1) % n];
        return crosses(p.x, p.y, q.x, q.y, gate.a, gate.b);
      });
      expect(cuts.length).toBeLessThanOrEqual(1);
    }
  });

  it("la ligne reste loin des pieds des champignons, du sable, et passe dans la coque", () => {
    const one = islet("atoll");
    for (const p of line) {
      const [u, v] = toIslet(one, p.x, p.y);
      for (const cap of ATOLL.caps.filter((c) => c.stem > 0)) {
        expect(Math.hypot(u - cap.u, v - cap.v)).toBeGreaterThan(cap.stem + 14);
      }
      expect(inWreck(waves.wreck, p.x, p.y)).toBe(false);
    }
    const near = Math.min(
      ...line.map((p) => Math.hypot(p.x - waves.wreck.x, p.y - waves.wreck.y))
    );
    expect(near).toBeLessThan(6);
    const { x, y, dx, dy } = waves.wreck;
    expect(inWreck(waves.wreck, x - dy * WRECK.half, y + dx * WRECK.half)).toBe(
      true
    );
  });

  it("sur la ligne, toutes les bouées sont du bon côté : la jauge se remplit", () => {
    const { racer, told } = ride(false, 1);
    expect(told.length).toBe(waves.buoys.length);
    expect(told.every(Boolean)).toBe(true);
    expect(racer.surge).toBeCloseTo(1 + POWER_MAX * POWER_STEP);
    expect(ride(true, 2).racer.surge).toBeCloseTo(1 + POWER_AI * POWER_STEP);
  });

  it("trop à droite : les jaunes sont ratées, la jauge vidée, sans éliminer", () => {
    const { racer, told, rule } = ride(false, 1, 80);
    expect(told.filter((good) => !good).length).toBe(
      waves.buoys.filter((one) => one.color === "yellow").length
    );
    expect(racer.surge).toBe(1);
    rule.release();
    expect(racer.surge).toBeUndefined();
  });

  it("la mer se lève : calme, houle, tempête", () => {
    expect(seaState(0)).toBeLessThan(0.5);
    expect(seaState(75)).toBe(1);
    expect(seaState(300)).toBeGreaterThan(1.5);
    for (let t = 0; t < 130; t++) {
      expect(seaState(t + 1) - seaState(t)).toBeLessThan(0.1);
      expect(seaState(t + 1)).toBeGreaterThanOrEqual(seaState(t));
    }
  });

  it("son arche est sur le sable de l'atoll, hors des cartes tant qu'il n'est pas trouvé", () => {
    const site = waveSite();
    const [u, v] = toIslet(islet("atoll"), site.x, site.y);
    expect(Math.hypot(u, v)).toBeCloseTo(ATOLL.ring);
    expect(site.secret).toBe("ilot-atoll");
  });
});
