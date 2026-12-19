import { ITEM_SOUNDS } from "../world/item-sounds";
import {
  GEIGER_GAIN,
  GEIGER_CLICKS,
  GEIGER_DUCK,
  GEIGER_FAST,
  GEIGER_SLOW,
  GeigerClick,
  GeigerCounter,
  geigerDuck,
  geigerGap,
  geigerLevel,
  geigerRate,
  geigerVolume,
} from "./geiger";

/** Metres as map pixels (speedometer METRES_PER_PX: 1/3) */
const px = (metres: number) => metres * 3;

describe("the Épidémie's Geiger counter", () => {
  it("is silent out of range, or with no contaminated kart", () => {
    expect(geigerRate(null)).toBe(0);
    expect(geigerRate(40)).toBe(0);
    expect(geigerRate(80)).toBe(0);
  });

  it("clicks about once a second at 40 m, about 30 times at 3 m and closer", () => {
    expect(geigerRate(39.99)).toBeCloseTo(GEIGER_SLOW, 2);
    expect(geigerRate(3)).toBe(GEIGER_FAST);
    expect(geigerRate(0.5)).toBe(GEIGER_FAST);
  });

  it("speeds up on a square curve: halfway, a quarter of the way up", () => {
    const half = (40 + 3) / 2;
    expect(geigerRate(half)).toBeCloseTo(
      GEIGER_SLOW + (GEIGER_FAST - GEIGER_SLOW) * 0.25,
      5
    );
    // (always faster when closer)
    let last = 0;
    for (let metres = 39; metres >= 3; metres -= 2) {
      const rate = geigerRate(metres);
      expect(rate).toBeGreaterThan(last);
      last = rate;
    }
  });

  it("gets a bit louder when closer", () => {
    expect(geigerVolume(3)).toBeGreaterThan(geigerVolume(35));
    expect(geigerVolume(0)).toBeLessThanOrEqual(GEIGER_GAIN);
  });

  it("is played at the items' gain, whatever the distance, silent when muted", () => {
    for (const metres of [39, 20, 3]) {
      // (the player's own sound: no fading by distance)
      expect(geigerVolume(metres)).toBeGreaterThanOrEqual(GEIGER_GAIN * 0.9);
      expect(geigerVolume(metres)).toBeLessThanOrEqual(GEIGER_GAIN);
      expect(geigerLevel(geigerVolume(metres), 0.8, 1)).toBe(
        geigerVolume(metres)
      );
      expect(geigerLevel(geigerVolume(metres), 0.8, 0)).toBe(0);
      expect(geigerLevel(geigerVolume(metres), 0, 1)).toBe(0);
    }
    // (within the player's item sounds' gains)
    const gains = Object.values(ITEM_SOUNDS).map((sound) => sound.volume);
    expect(GEIGER_GAIN).toBeGreaterThanOrEqual(Math.min(...gains));
    expect(GEIGER_GAIN).toBeLessThanOrEqual(Math.max(...gains));
  });

  it("lowers the engines by 2 dB at most, only past 15 clicks a second", () => {
    expect(geigerDuck(0)).toBe(1);
    expect(geigerDuck(15)).toBe(1);
    expect(geigerDuck(17)).toBeLessThan(1);
    expect(geigerDuck(17)).toBeGreaterThan(GEIGER_DUCK);
    expect(geigerDuck(30)).toBeCloseTo(GEIGER_DUCK, 9);
    expect(20 * Math.log10(geigerDuck(30))).toBeCloseTo(-2, 6);
  });

  it("waits an exponential time: its mean, one over the rate", () => {
    expect(geigerGap(10, 0)).toBe(0);
    // (u = 1 - 1/e: exactly the mean)
    expect(geigerGap(4, 1 - Math.exp(-1))).toBeCloseTo(250, 5);
  });

  it("plays about the rate's clicks a second, each file one of the four", () => {
    let seed = 1;
    const random = () => {
      seed = (seed * 16_807) % 2_147_483_647;
      return (seed - 1) / 2_147_483_646;
    };
    const counter = new GeigerCounter(random);
    const clicks: GeigerClick[] = [];
    const step = 1000 / 60;
    for (let now = 0; now < 20_000; now += step) {
      counter.update(now, px(3), step, (click) => clicks.push(click));
    }
    expect(clicks.length).toBeGreaterThan(20 * 30 * 0.85);
    expect(clicks.length).toBeLessThan(20 * 30 * 1.15);
    for (const click of clicks.slice(0, 50)) {
      expect(GEIGER_CLICKS).toContain(click.url);
      expect(click.rate).toBeGreaterThan(0.9);
      expect(click.rate).toBeLessThan(1.1);
      expect(click.delay).toBeGreaterThanOrEqual(0);
      expect(click.delay).toBeLessThan(step / 1000);
    }
  });

  it("stops at once out of range, and no burst after a pause", () => {
    const counter = new GeigerCounter(() => 0.5);
    const clicks: GeigerClick[] = [];
    const play = (click: GeigerClick) => clicks.push(click);
    for (let now = 0; now < 1000; now += 16) {
      counter.update(now, px(5), 16, play);
    }
    const before = clicks.length;
    counter.update(1000, null, 16, play);
    counter.update(1016, px(80), 16, play);
    expect(clicks.length).toBe(before);
    // (60 s of pause, then close again: a click or so, not hundreds)
    for (let now = 0; now < 200; now += 16) {
      counter.update(now, px(3), 16, play);
    }
    const paused = clicks.length;
    counter.update(60_200, px(3), 16, play);
    expect(clicks.length - paused).toBeLessThanOrEqual(2);
  });
});
