import { TestBed } from "@angular/core/testing";
import { ProgressService } from "./progress.service";
import { WORLDS } from "./catalog";

describe("ProgressService", () => {
  const [city, harbour] = WORLDS;
  let progress: ProgressService;

  beforeEach(() => {
    localStorage.clear();
    progress = TestBed.inject(ProgressService);
  });

  it("keeps the best stars and time", () => {
    const challenge = city.challenges[0];
    progress.record(city, challenge, 2, 50_000, "loki");
    const outcome = progress.record(city, challenge, 1, 45_000, "loki");
    expect(progress.stars(challenge.id)).toBe(2);
    expect(progress.best(challenge.id)).toBe(45_000);
    expect(outcome.newStars).toBe(0);
    expect(outcome.newBest).toBe(true);
  });

  it("keeps when and with whom the records were set", () => {
    const challenge = city.challenges[0];
    progress.record(city, challenge, 2, 50_000, "loki", 1000);
    progress.record(city, challenge, 1, 45_000, "tooney", 2000);
    expect(progress.starsMark(challenge.id)).toEqual({
      at: 1000,
      driverId: "loki",
    });
    expect(progress.bestMark(challenge.id)).toEqual({
      at: 2000,
      driverId: "tooney",
    });
  });

  it("opens the boss after 6 challenges, the next world after the boss", () => {
    expect(progress.isBossUnlocked(city)).toBe(false);
    for (const challenge of city.challenges.slice(0, 5)) {
      progress.record(city, challenge, 1, 60_000, "loki");
    }
    const sixth = progress.record(city, city.challenges[5], 1, 60_000, "loki");
    expect(sixth.bossUnlocked).toBe(true);

    expect(progress.isWorldOpen(harbour)).toBe(false);
    const boss = progress.record(city, city.boss, 1, 150_000, "loki");
    expect(boss.worldUnlocked?.id).toBe("harbour");
    expect(progress.isWorldOpen(harbour)).toBe(true);
  });

  it("unlocks the garage parts", () => {
    expect(progress.isUnlocked("stars:city-4:3")).toBe(false);
    progress.record(city, city.challenges[3], 3, 60_000, "loki");
    expect(progress.isUnlocked("stars:city-4:3")).toBe(true);
    expect(progress.isUnlocked("never")).toBe(false);
  });

  it("is saved in the browser", () => {
    progress.record(city, city.challenges[0], 3, 40_000, "loki");
    TestBed.resetTestingModule();
    expect(TestBed.inject(ProgressService).stars("city-1")).toBe(3);
  });
});
