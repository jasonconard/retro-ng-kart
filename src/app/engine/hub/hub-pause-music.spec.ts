import { TestBed } from "@angular/core/testing";
import { HubService } from "./hub.service";
import { AudioService } from "../services/audio.service";
import { SoundKey } from "../models/sound";

/** The hub's private parts the test reaches */
interface HubInside {
  race: object | null;
  online: object | null;
}

describe("HubService: the race's music under the pause menu", () => {
  let hub: HubService;
  let audio: {
    pauseSound: ReturnType<typeof vi.fn>;
    resumeSound: ReturnType<typeof vi.fn>;
  };

  beforeEach(() => {
    audio = { pauseSound: vi.fn(), resumeSound: vi.fn() };
    TestBed.configureTestingModule({
      providers: [
        {
          provide: AudioService,
          useValue: {
            ...audio,
            setVolumes: () => undefined,
            setSound: () => undefined,
            playSound: () => undefined,
            stopSound: () => undefined,
            synth: () => undefined,
            playFile: () => undefined,
          },
        },
      ],
    });
    hub = TestBed.inject(HubService);
  });

  function racing(online: boolean) {
    const inside = hub as unknown as HubInside;
    inside.race = { pauseKeys: () => undefined, shift: () => undefined };
    inside.online = online ? {} : null;
  }

  it("holds the race's music in an online race too (not over the menu's)", () => {
    racing(true);
    hub.setPaused(true, true);
    expect(audio.pauseSound).toHaveBeenCalledWith(SoundKey.stageMusic);
    hub.setPaused(false);
    expect(audio.resumeSound).toHaveBeenCalledWith(SoundKey.stageMusic);
  });

  it("holds it alone too, once per pause", () => {
    racing(false);
    hub.setPaused(true, true);
    hub.setPaused(true, true);
    expect(audio.pauseSound).toHaveBeenCalledTimes(1);
  });
});
