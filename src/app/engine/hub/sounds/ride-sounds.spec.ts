import { Airport } from "../airport/airport";
import { JUMP_ROUTE, TOUR_ROUTE } from "../airport/flight-path";
import { Balloons } from "../balloons/balloons";
import { Bayou } from "../bayou/bayou";
import { StadiumShow } from "../stadium/stadium-show";
import { MUD_SPOTS, floorAt } from "../stadium/stadium-layout";
import type { GameSoundId } from "./game-sounds";
import { rideLoops } from "./ride-sounds";

const DT = 1 / 60;
const mute = () => {
  const heard = new Map<GameSoundId, number>();
  const loud = (id: GameSoundId, share: number) => heard.set(id, share);
  return { heard, loud };
};

describe("ce qu'on entend des promenades et des lieux de la nuit", () => {
  it("l'hélice de l'avion et du bateau : seulement à bord", () => {
    const airport = new Airport();
    const bayou = new Bayou();
    const off = mute();
    rideLoops({ airport, bayou }, 0, 0, off.loud);
    expect(off.heard.size).toBe(0);
    airport.tour.phase = "riding";
    airport.tour.plane.spin = 1;
    bayou.tour.phase = "riding";
    bayou.tour.pace = bayou.tour.plan.pace;
    const on = mute();
    rideLoops({ airport, bayou }, 0, 0, on.loud);
    expect(on.heard.get("air-helice")).toBe(1);
    expect(on.heard.get("bayou-helice")).toBe(1);
  });

  it("la valise roule fort de près, se tait essoufflée d'être prise", () => {
    const airport = new Airport();
    const bayou = new Bayou();
    const { suitcase } = airport;
    suitcase.sync(true, false, false);
    suitcase.speed = 150;
    const { x, y } = suitcase.at;
    const near = mute();
    rideLoops({ airport, bayou }, x + 30, y, near.loud);
    const far = mute();
    rideLoops({ airport, bayou }, x + 200, y, far.loud);
    expect(near.heard.get("air-valise")!).toBeGreaterThan(
      far.heard.get("air-valise")! * 3
    );
    suitcase.sync(true, true, false);
    const got = mute();
    rideLoops({ airport, bayou }, x, y, got.loud);
    expect(got.heard.has("air-valise")).toBe(false);
  });

  it("un avion qui quitte la piste s'entend une fois, pas celui d'un défi", () => {
    const airport = new Airport();
    const { tour } = airport.traffic;
    const kart = { x: 430, y: 13_500, h: 60 };
    const fly = () => {
      let count = 0;
      for (let k = 0; k < 60 * 60 && !tour.done; k++) {
        tour.tick(DT, 1e6, false);
        const shot = airport.takeOff(kart);
        count += shot?.id === "air-decolle" ? 1 : 0;
      }
      return count;
    };
    expect(airport.takeOff(kart)).toBeNull();
    tour.start(TOUR_ROUTE);
    expect(fly()).toBe(1);
    tour.park();
    airport.takeOff(kart);
    tour.start(JUMP_ROUTE);
    expect(fly()).toBe(0);
  });

  it("le brûleur souffle pendant la montée, pas plus d'une fois en 8 s", () => {
    const balloons = new Balloons();
    vi.spyOn(balloons, "on", "get").mockReturnValue(true);
    expect(balloons.tick(DT)).toBeNull();
    balloons.tour.phase = "riding";
    const at: number[] = [];
    for (let t = 0; t < 60; t += DT) {
      if (balloons.tick(DT)?.id === "ballon-bruleur") {
        at.push(t);
      }
    }
    expect(at.length).toBeGreaterThan(1);
    expect(at[0]).toBeLessThan(5);
    for (let k = 1; k < at.length; k++) {
      expect(at[k] - at[k - 1]).toBeGreaterThan(7.9);
    }
  });

  it("une lanterne allumée a son son, une porte garde le sien", () => {
    const bayou = new Bayou();
    const play = { lit: [true], boat: -1, root: -1, side: 0, missed: 0 };
    expect(bayou.follow({ ...play, caught: 0 })).toBeNull();
    expect(bayou.follow({ ...play, caught: 1 })?.id).toBe("bayou-lanterne");
    expect(bayou.follow({ ...play, caught: 1 })).toBeNull();
    bayou.follow(null);
    const gate = { ...play, lit: null, boat: 0.4, caught: 1 };
    expect(bayou.follow(gate)?.id).toBe("cratere-passage");
    const { heard, loud } = mute();
    const at = bayou.rival()!;
    rideLoops({ airport: new Airport(), bayou }, at.x, at.y, loud);
    expect(heard.get("bayou-helice")).toBe(1);
  });

  it("le public s'exclame aux beaux chocs, sans se répéter ; la dépanneuse treuille", () => {
    const show = new StadiumShow();
    const game = {
      between: false,
      thrill: 0,
      wreckSpot: () => ({ x: 5900, y: 10_150 }),
    };
    const heard = (seconds: number) => {
      const out: string[] = [];
      for (let t = 0; t < seconds; t += DT) {
        show.tick(DT, game);
        if (show.heard) {
          out.push(show.heard);
        }
        show.heard = null;
        game.thrill *= 0.98;
      }
      return out;
    };
    game.thrill = 0.3;
    expect(heard(2)).toEqual([]);
    game.thrill = 0.8;
    expect(heard(2)).toEqual(["stade-public"]);
    game.thrill = 0.8;
    expect(heard(2)).toEqual([]);
    // (hors service : même peu après)
    game.thrill = 1;
    expect(heard(1)).toEqual(["stade-public"]);
    game.between = true;
    expect(heard(12)).toEqual(["stade-treuil"]);
  });

  it("une flaque éclabousse en y entrant, une fois", () => {
    const show = new StadiumShow();
    const [x, y, r] = MUD_SPOTS[0];
    const kart = {
      x: x - r - 5,
      y,
      h: floorAt(x, y),
      speed: 1,
      airborne: false,
    };
    expect(show.splash(DT, kart)).toBe(false);
    kart.x = x;
    expect(show.splash(DT, kart)).toBe(true);
    expect(show.splash(DT, kart)).toBe(false);
    kart.airborne = true;
    expect(show.splash(2, kart)).toBe(false);
    kart.airborne = false;
    kart.speed = 0;
    expect(show.splash(DT, kart)).toBe(false);
  });
});
