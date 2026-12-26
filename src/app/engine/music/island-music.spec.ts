import { IslandMusic } from "./island-music";
import { AdaptiveMusicEngine } from "./adaptive-music";
import { JazzMusic } from "./jazz/jazz-music";
import type { MusicState } from "./music-mood";

const RIDE: MusicState = {
  speed: 0.5,
  drifting: false,
  boosting: false,
  airborne: false,
  near: 0,
  biome: "meadow",
  night: 0,
  rain: 0,
  altitude: 0,
  cave: false,
};

describe("la musique de l'île", () => {
  afterEach(() => vi.restoreAllMocks());

  it("joue le style choisi, l'autre se tait", () => {
    const jazz = vi.spyOn(JazzMusic.prototype, "update");
    const jazzHush = vi.spyOn(JazzMusic.prototype, "hush");
    const quiet = vi.spyOn(AdaptiveMusicEngine.prototype, "update");
    let style: "jazz" | "discrete" = "jazz";
    const music = new IslandMusic(
      () => null,
      () => style
    );
    music.update(0.1, RIDE, true);
    expect(jazz).toHaveBeenCalledWith(0.1, RIDE, true);
    expect(quiet).not.toHaveBeenCalled();
    expect(music.races).toBe(true);
    style = "discrete";
    music.update(0.1, RIDE, false);
    expect(jazzHush).toHaveBeenCalled();
    expect(quiet).toHaveBeenCalledTimes(1);
    expect(music.races).toBe(false);
  });

  it("sans le son : pas de leitmotiv de victoire, le son commun reste", () => {
    const music = new IslandMusic(
      () => null,
      () => "jazz"
    );
    expect(music.win()).toBe(false);
    music.update(0.1, RIDE, false);
    expect(music.win()).toBe(false);
    music.rest();
    music.hush();
    expect(music.snapshot()).toBeNull();
  });
});
