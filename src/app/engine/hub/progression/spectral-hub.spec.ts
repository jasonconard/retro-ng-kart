import { TestBed } from "@angular/core/testing";
import type { Racer } from "../../models/racer";
import { AudioService } from "../../services/audio.service";
import { HubService } from "../hub.service";
import { NoticeService } from "../notices/notice.service";
import { AbilityService } from "./ability.service";
import { GhostFindService } from "./ghost-find.service";
import { GHOST_CHESTS, GHOST_POSTS } from "./spectral-places";

interface Inside {
  player: Racer | null;
  race: unknown;
  skyState: { night: number };
  ticks: number;
  lanternTick(player: Racer, terrain: { ghosts: unknown }): void;
}

/** La lanterne branchée sur l'île (hub.service.ts) */
describe("la lanterne spectrale, en balade", () => {
  let hub: HubService;
  let inside: Inside;
  let terrain: { ghosts: unknown };
  let won: string[];
  const at = (spot: { x: number; y: number; z: number }) =>
    (inside.player = {
      x: spot.x,
      y: spot.y,
      h: spot.z,
      airborne: false,
    } as Racer);

  beforeEach(() => {
    localStorage.clear();
    TestBed.configureTestingModule({
      providers: [
        {
          provide: AudioService,
          useValue: {
            setSound: () => undefined,
            playFile: () => undefined,
            synth: () => undefined,
          },
        },
      ],
    });
    hub = TestBed.inject(HubService);
    inside = hub as unknown as Inside;
    terrain = { ghosts: null };
    won = [];
    hub.onClimbTreasure = (name) => won.push(name);
  });

  it("le coffre : la nuit, avec la capacité, une seule fois ; jamais en course", () => {
    const chest = GHOST_CHESTS[0];
    const one = at(chest);
    inside.skyState.night = 1;
    inside.lanternTick(one, terrain);
    expect([terrain.ghosts, won]).toEqual([null, []]);
    TestBed.inject(AbilityService).grant("lanterne");
    inside.race = { racers: [] };
    inside.lanternTick(one, terrain);
    expect(terrain.ghosts).toBeNull();
    inside.race = null;
    inside.skyState.night = 0;
    inside.lanternTick(one, terrain);
    expect(terrain.ghosts).toBeNull();
    inside.skyState.night = 1;
    inside.lanternTick(one, terrain);
    inside.lanternTick(one, terrain);
    expect(terrain.ghosts).not.toBeNull();
    expect(won).toEqual([chest.name]);
    expect(TestBed.inject(GhostFindService).found()).toEqual([chest.id]);
  });

  it("une borne éteinte dit ce qu'il faudrait, une fois en passant", () => {
    const push = vi.spyOn(TestBed.inject(NoticeService), "push");
    const one = at(GHOST_POSTS[0]);
    inside.skyState.night = 0;
    for (let k = 0; k < 60; k++) {
      inside.ticks++;
      inside.lanternTick(one, terrain);
    }
    expect(push).toHaveBeenCalledTimes(1);
  });
});
