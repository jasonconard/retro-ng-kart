import { GRAVITY } from "../../models/racer";
import {
  CHARGE_AFTER,
  CHARGE_TIME,
  SUPER_JUMP_HEIGHT,
  SuperJump,
  SuperJumpEvent,
} from "./super-jump";

const FREE = { held: true, may: true, ground: true, steer: 0 };

/** La touche tenue tant de pas, puis relâchée : ce qui sort au relâchement */
function press(jump: SuperJump, ticks: number, more = {}): SuperJumpEvent {
  for (let k = 0; k < ticks; k++) {
    jump.tick({ ...FREE, ...more });
  }
  return jump.tick({ ...FREE, ...more, held: false });
}

/** Le plus haut d'un kart lancé à cette vitesse */
function apex(vz: number): number {
  let h = 0;
  for (let v = vz - GRAVITY; v > 0; v -= GRAVITY) {
    h += v;
  }
  return h;
}

describe("le super saut", () => {
  it("un appui bref reste le petit saut, une seconde monte au toit", () => {
    const jump = new SuperJump();
    expect(press(jump, 8)).toBeNull();
    const vz = press(jump, CHARGE_AFTER + CHARGE_TIME + 30);
    expect(typeof vz).toBe("number");
    expect(apex(vz as number)).toBeGreaterThan(SUPER_JUMP_HEIGHT * 0.96);
    expect(apex(vz as number)).toBeLessThanOrEqual(SUPER_JUMP_HEIGHT);
  });

  it("à moitié chargé, il monte deux fois moins", () => {
    const vz = press(new SuperJump(), CHARGE_AFTER + CHARGE_TIME / 2);
    expect(apex(vz as number) / SUPER_JUMP_HEIGHT).toBeCloseTo(0.5, 1);
  });

  it("« prêt » se dit une seule fois", () => {
    const jump = new SuperJump();
    const said = Array.from({ length: 200 }, () => jump.tick(FREE));
    expect(said.filter((one) => one === "charging")).toHaveLength(1);
    expect(said.filter((one) => one === "ready")).toHaveLength(1);
  });

  it("tourner dès l'appui : on dérape, rien ne se charge", () => {
    const jump = new SuperJump();
    for (let k = 0; k < 10; k++) {
      jump.tick(FREE);
    }
    expect(press(jump, 80, { steer: 1 })).toBeNull();
  });

  it("une fois la jauge partie, tourner vise : la charge va au bout", () => {
    const jump = new SuperJump();
    for (let k = 0; k <= CHARGE_AFTER; k++) {
      jump.tick(FREE);
    }
    const vz = press(jump, CHARGE_TIME, { steer: 1 });
    expect(apex(vz as number)).toBeGreaterThan(SUPER_JUMP_HEIGHT * 0.96);
  });

  it("décoller ou n'avoir pas le droit : la charge est perdue", () => {
    for (const no of [{ ground: false }, { may: false }]) {
      const jump = new SuperJump();
      for (let k = 0; k < 60; k++) {
        jump.tick(FREE);
      }
      jump.tick({ ...FREE, ...no });
      expect(jump.charge).toBe(0);
      expect(press(jump, 40)).toBeNull();
      // (relâchée, elle resservira)
      expect(press(jump, 80)).not.toBeNull();
    }
  });

  it("emmené ailleurs touche gardée : rien ne part", () => {
    const jump = new SuperJump();
    for (let k = 0; k < 80; k++) {
      jump.tick(FREE);
    }
    jump.reset();
    expect(press(jump, 80)).toBeNull();
  });
});
