import { TestBed } from "@angular/core/testing";
import { AudioService } from "../../engine/services/audio.service";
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

describe("MenuMusicService.pauseMenu", () => {
  it("plays the menu music under a game's pause menu, stops it when it closes", () => {
    const played: string[] = [];
    TestBed.configureTestingModule({
      providers: [
        {
          provide: AudioService,
          useValue: {
            setSound: () => undefined,
            playSound: () => played.push("play"),
            stopSound: () => played.push("stop"),
          },
        },
      ],
    });
    const music = TestBed.inject(MenuMusicService);
    music.pauseMenu(true);
    expect(played).toEqual(["play"]);
    // (the settings' preview over it: silent meanwhile)
    music.pause(true);
    music.pause(false);
    music.pauseMenu(false);
    expect(played).toEqual(["play", "stop", "play", "stop"]);
    TestBed.resetTestingModule();
  });
});
