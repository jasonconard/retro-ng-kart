import { TestBed } from "@angular/core/testing";
import {
  STYLE_REWARDS_STORAGE_KEY,
  StyleRewardsService,
} from "./style-rewards.service";

describe("les récompenses de style", () => {
  beforeEach(() => localStorage.clear());

  it("se gagnent une fois, et restent", () => {
    const style = TestBed.inject(StyleRewardsService);
    expect(style.award("champion-ville")).toBe(true);
    expect(style.award("champion-ville")).toBe(false);
    expect(style.award("")).toBe(false);
    expect(style.won()).toEqual(["champion-ville"]);
    TestBed.resetTestingModule();
    expect(TestBed.inject(StyleRewardsService).has("champion-ville")).toBe(
      true
    );
  });

  it("une sauvegarde abîmée ou d'avant : rien, sans erreur", () => {
    localStorage.setItem(STYLE_REWARDS_STORAGE_KEY, "{pas du JSON");
    const style = TestBed.inject(StyleRewardsService);
    expect(style.won()).toEqual([]);
    style.import(undefined);
    expect(style.won()).toEqual([]);
    // (un cadeau d'une version plus récente : gardé, une seule fois)
    style.import(["inconnu", 4, "inconnu", null]);
    expect(style.snapshot()).toEqual(["inconnu"]);
    style.reset();
    expect(style.won()).toEqual([]);
  });
});
