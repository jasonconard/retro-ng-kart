import { MenuMusicService } from "./menu-music.service";

describe("MenuMusicService.isMenu", () => {
  it("plays on the menu screens", () => {
    for (const url of [
      "/",
      "/pilote/race",
      "/garage/cup",
      "/circuit/arena",
      "/coupes",
      "/defis",
      "/defis/city",
      "/defis/city/c1/pilote",
      "/arene/mode",
      "/parametres",
    ]) {
      expect(MenuMusicService.isMenu(url), url).toBe(true);
    }
  });

  it("stops on the screens that play", () => {
    for (const url of [
      "/course",
      "/sandbox",
      "/coupes/mushroom",
      "/defis/city/c1",
      "/arene/combat",
      "/hub",
      "/course?x=1",
    ]) {
      expect(MenuMusicService.isMenu(url), url).toBe(false);
    }
  });
});
