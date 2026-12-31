import {
  CAMERA_PITCH_MAX,
  CAMERA_SLOPE_LOOK,
  CINEMA_CLEARANCE,
  CinemaGround,
  CinemaKart,
  HUB_VIEWS,
  HubCinema,
  cameraSlopePitch,
  hubViewFov,
  hubViewOf,
  nextHubView,
  wallPull,
} from "./hub-camera";
import { TestBed } from "@angular/core/testing";
import { HubService } from "./hub.service";
import { AudioService } from "../services/audio.service";
import {
  DEFAULT_SETTINGS,
  SettingsService,
} from "../../shared/services/settings.service";

/** A seeded random (the shots' order, their sides, their lengths) */
function seeded(seed = 7): () => number {
  let s = seed;
  return () => {
    s = (s * 16_807) % 2_147_483_647;
    return (s - 1) / 2_147_483_646;
  };
}

/** Rolling hills (scene px) */
const hills: CinemaGround = (x, y) =>
  20 + 9 * Math.sin(x / 23) + 7 * Math.cos(y / 17);

describe("hub-camera: the views", () => {
  it("cycles chase → close → pilot → cinema → chase", () => {
    let view = HUB_VIEWS[0];
    const seen = [view];
    for (let i = 0; i < 4; i++) {
      view = nextHubView(view);
      seen.push(view);
    }
    expect(seen).toEqual(["chase", "close", "first", "cinema", "chase"]);
  });

  it("widens the cinema's shots on a phone held upright, not the other views", () => {
    expect(hubViewFov("cinema", 16 / 9)).toBe(58);
    expect(hubViewFov("cinema", 390 / 844)).toBeGreaterThan(90);
    expect(hubViewFov("chase", 390 / 844)).toBe(100);
  });

  it("reads a saved view, anything else as the chase camera", () => {
    expect(hubViewOf("cinema")).toBe("cinema");
    expect(hubViewOf("drone")).toBe("chase");
    expect(hubViewOf(undefined)).toBe("chase");
  });

  it("keeps the view chosen in the settings, a wrong one back to the default", () => {
    expect(DEFAULT_SETTINGS.hubView).toBe("chase");
    expect(SettingsService.clean({ hubView: "first" }).hubView).toBe("first");
    expect(SettingsService.clean({ hubView: "drone" }).hubView).toBe("chase");
    expect(SettingsService.clean({ hubView: 3 }).hubView).toBe("chase");
  });
});

describe("HubService: the views", () => {
  beforeEach(() => {
    localStorage.clear();
    TestBed.configureTestingModule({
      providers: [
        {
          provide: AudioService,
          useValue: {
            setSound: () => undefined,
            setVolumes: () => undefined,
            synth: () => undefined,
          },
        },
      ],
    });
  });

  it("goes to the next view, its name given, the choice kept in the browser", () => {
    const hub = TestBed.inject(HubService);
    expect(hub.view()).toBe("chase");
    expect(hub.cycleView()).toBe("Vue proche");
    expect(hub.view()).toBe("close");
    expect(hub.cycleView()).toBe("Vue pilote");
    expect(hub.cycleView()).toBe("Vue cinéma");
    const saved = JSON.parse(
      localStorage.getItem("retro-ng-kart.settings.v1") ?? "{}"
    );
    expect(saved.hubView).toBe("cinema");
    expect(TestBed.inject(SettingsService).value.hubView).toBe("cinema");
    expect(hub.cycleView()).toBe("Vue normale");
    expect(hub.view()).toBe("chase");
  });
});

describe("hub-camera: the cinema", () => {
  /** The kart driven along a winding road over the hills, `frames` frames */
  function drive(
    cinema: HubCinema,
    ground: CinemaGround,
    frames: number,
    each: (kart: CinemaKart, framed: boolean, now: number) => void
  ) {
    let x = 0;
    let y = 0;
    let heading = 0;
    for (let i = 0; i < frames; i++) {
      const now = i * 16;
      heading += Math.sin(i / 90) * 0.01;
      x += Math.cos(heading) * 1.5;
      y += Math.sin(heading) * 1.5;
      const kart = { x, y, z: ground(x, y), heading, speed: 90 };
      each(kart, cinema.update(kart, now, 16, ground), now);
    }
  }

  it("stays over the ground, every shot, the kart in sight", () => {
    const cinema = new HubCinema(seeded());
    const shots = new Set<string>();
    drive(cinema, hills, 4000, (kart, framed) => {
      if (!framed) {
        return;
      }
      shots.add(cinema.shot);
      const p = cinema.position;
      expect(p.z).toBeGreaterThanOrEqual(
        hills(p.x, p.y) + CINEMA_CLEARANCE - 1e-6
      );
      // (never on the kart, never far from it)
      const d = Math.hypot(p.x - kart.x, p.y - kart.y, p.z - kart.z);
      expect(d).toBeGreaterThan(3);
      expect(d).toBeLessThan(100);
    });
    // (a minute: every kind of shot)
    expect([...shots].sort()).toEqual([
      "aerial",
      "low",
      "offset",
      "roadside",
      "side",
    ]);
  });

  it("cuts every few seconds", () => {
    const cinema = new HubCinema(seeded(3));
    const cuts: number[] = [];
    let last: string | null = null;
    let since = -1;
    drive(
      cinema,
      () => 0,
      2400,
      (_kart, _framed, now) => {
        if (cinema.shot !== last || since < 0) {
          if (since >= 0) {
            cuts.push(now - since);
          }
          last = cinema.shot;
          since = now;
        }
      }
    );
    expect(cuts.length).toBeGreaterThan(3);
    // (a roadside shot ends sooner, the kart gone past it)
    expect(Math.max(...cuts)).toBeLessThanOrEqual(7000);
  });

  it("cuts away from a wall rising between the camera and the kart", () => {
    const cinema = new HubCinema(seeded(5));
    // (a high wall along y = 6: the kart drives at y = 0, on the flat)
    const walled: CinemaGround = (_x, y) => (y > 5 && y < 7 ? 200 : 0);
    drive(cinema, walled, 1200, (kart, framed) => {
      if (!framed) {
        return;
      }
      // (a camera beyond the wall sees nothing: never kept there long)
      const p = cinema.position;
      expect(p.z).toBeGreaterThanOrEqual(walled(p.x, p.y));
    });
  });

  it("gives up where nothing can frame the kart (the chase camera then)", () => {
    const cinema = new HubCinema(seeded());
    // (a pit: the kart deep down, walls all round)
    const pit: CinemaGround = (x, y) => (Math.hypot(x, y) < 2 ? 0 : 500);
    const framed = cinema.update(
      { x: 0, y: 0, z: 0, heading: 0, speed: 50 },
      0,
      16,
      pit
    );
    expect(framed).toBe(false);
    // (an unknown ground: no shot either)
    expect(
      cinema.update(
        { x: 0, y: 0, z: 0, heading: 0, speed: 50 },
        16,
        16,
        () => Number.NaN
      )
    ).toBe(false);
  });
});

describe("the chase camera's pitch", () => {
  it("follows the road's slope, bounded, level in the air", () => {
    // (a deck's 15 % over the probe: as it always was)
    expect(cameraSlopePitch(450, 457, false)).toBeCloseTo(
      7 * CAMERA_SLOPE_LOOK
    );
    expect(cameraSlopePitch(450, 443, false)).toBeCloseTo(
      -7 * CAMERA_SLOPE_LOOK
    );
    // (a void ahead, a wall ahead: never more than the bound)
    expect(cameraSlopePitch(485, 170, false)).toBe(-CAMERA_PITCH_MAX);
    expect(cameraSlopePitch(170, 485, false)).toBe(CAMERA_PITCH_MAX);
    // (a jump's flight, an unknown ground: the horizon kept)
    expect(cameraSlopePitch(485, 170, true)).toBe(0);
    expect(cameraSlopePitch(485, Number.NaN, false)).toBe(0);
  });
});

describe("wallPull", () => {
  /** A wall across the way, from y 108 on, 40 px high; a post at (200, 108) */
  const topAt = (x: number, y: number) =>
    (x < 150 && y >= 108) || Math.hypot(x - 200, y - 108) < 1 ? 40 : -Infinity;

  it("keeps the camera between the kart and the wall behind it", () => {
    const pull = wallPull(topAt, 100, 100, 100, 112, 8);
    expect(112 - pull).toBeLessThan(108);
    expect(112 - pull).toBeGreaterThan(104);
  });

  it("never comes onto the kart", () => {
    expect(118 - wallPull(topAt, 100, 106, 100, 118, 8)).toBeCloseTo(110.5);
  });

  it("leaves it alone in the open, by a post, over a low wall", () => {
    expect(wallPull(topAt, 100, 90, 100, 102, 8)).toBe(0);
    expect(wallPull(topAt, 200, 100, 200, 112, 8)).toBe(0);
    expect(wallPull(topAt, 100, 100, 100, 112, 60)).toBe(0);
  });
});
