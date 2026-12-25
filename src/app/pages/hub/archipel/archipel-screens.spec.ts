import { ComponentFixture, TestBed } from "@angular/core/testing";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  ARCHIPEL_STORAGE_KEY,
  newPlot,
  writeArchipel,
} from "../../../engine/hub/archipel/archipel-save";
import { ArchipelService } from "../../../engine/hub/archipel/archipel.service";
import { Piece } from "../../../engine/hub/archipel/pieces";
import { eight, ring } from "../../../engine/hub/archipel/testing/tracks";
import { purse } from "../../../engine/hub/archipel/testing/purse";
import { ChallengeService } from "../../../engine/hub/challenges/challenge.service";
import { HubService } from "../../../engine/hub/hub.service";
import { AudioService } from "../../../engine/services/audio.service";
import { MenuSfxService } from "../../../shared/services/menu-sfx.service";
import { ArchipelBuildComponent } from "./archipel-build.component";
import { ArchipelRaceComponent } from "./archipel-race.component";
import { DRAWER, lapEstimate, lapText } from "./build-catalog";

/** L'île de ces pièces, sans three.js ; sa course prête dès que sa boucle est fermée */
function setup(pieces: Piece[]) {
  localStorage.setItem(
    ARCHIPEL_STORAGE_KEY,
    writeArchipel([{ ...newPlot("Mon île"), pieces }])
  );
  const view = { x: 0, y: 0, yaw: 0, pitch: 0, distance: 0 };
  const archipel = {
    base: { x: 0, y: 0, h: 12 },
    view,
    course: null,
    setTrack: vi.fn(),
    hold: vi.fn(),
    choose: vi.fn(),
    holdShape: vi.fn(),
    chooseShape: vi.fn(),
    brushAt: vi.fn(),
    showLevels: vi.fn(),
    holdDecor: vi.fn(),
    chooseDecor: vi.fn(),
    prepareRace: vi.fn(() => true),
    ends: vi.fn(),
    drag: vi.fn(),
    seen: vi.fn(() => true),
    aim: vi.fn(() => () => ({ x: 0, y: 0 })),
  };
  const hub = {
    archipel,
    onArchipel: null,
    startBuilding: vi.fn(async () => true),
    stopBuilding: vi.fn(),
    tryTrack: vi.fn(),
    ownPlots: vi.fn(),
    setPlotLand: vi.fn(),
    setPlotDecor: vi.fn(),
  };
  TestBed.configureTestingModule({
    providers: [
      { provide: HubService, useValue: hub },
      { provide: ChallengeService, useValue: purse() },
      {
        provide: AudioService,
        useValue: { setSound: () => undefined, setVolumes: () => undefined },
      },
      {
        provide: MenuSfxService,
        useValue: { play: () => undefined, setOverlay: () => undefined },
      },
    ],
  });
  return { hub, service: TestBed.inject(ArchipelService) };
}

const click = (fixture: ComponentFixture<unknown>, selector: string) =>
  (fixture.nativeElement as HTMLElement)
    .querySelector<HTMLElement>(selector)
    ?.click();

describe("les écrans de l'archipel", () => {
  beforeEach(() => localStorage.clear());
  afterEach(() => localStorage.clear());

  it("une boucle ouverte : la pièce qui manque se pose depuis sa bulle", async () => {
    const { service } = setup(eight().filter(({ id }) => id !== 1));
    await service.open();
    const fixture = TestBed.createComponent(ArchipelBuildComponent);
    await fixture.whenStable();
    const element = fixture.nativeElement as HTMLElement;
    expect(element.querySelector(".race")).toBeNull();
    expect(element.querySelector(".state.ready")).toBeNull();
    click(fixture, ".bubble");
    await fixture.whenStable();
    expect(service.loop()).not.toBeNull();
    expect(element.querySelector(".bubble")).toBeNull();
    expect(element.querySelector(".state.ready")).not.toBeNull();
    click(fixture, ".race");
    expect(service.screen()).toBe("race");
  });

  it("le tiroir : toutes les pièces s'y prennent ; reprise, une pièce tourne", async () => {
    const { service } = setup([]);
    await service.open();
    const fixture = TestBed.createComponent(ArchipelBuildComponent);
    await fixture.whenStable();
    const pieces = (
      fixture.nativeElement as HTMLElement
    ).querySelectorAll<HTMLButtonElement>(".piece");
    expect(pieces).toHaveLength(DRAWER.length);
    for (const [k, { kind }] of DRAWER.entries()) {
      pieces[k].click();
      expect(service.kind()).toBe(kind);
    }
    const turn = pieces[DRAWER.findIndex(({ kind }) => kind === "turn")];
    turn.click();
    expect(service.kind()).toBe("turn");
    const { side } = service.shape();
    turn.click();
    expect(service.shape().side).toBe(-side);
  });

  it("le départ : les réglages gardés, le contre-la-montre seul et sans objets", async () => {
    const { service } = setup(ring());
    await service.open("race");
    const fixture = TestBed.createComponent(ArchipelRaceComponent);
    await fixture.whenStable();
    const launched = vi.fn();
    fixture.componentInstance.launched.subscribe(launched);
    const [laps, , rivals] = fixture.componentInstance.choices();
    laps.options.at(-1).pick();
    rivals.options[1].pick();
    click(fixture, ".go");
    expect(launched).toHaveBeenLastCalledWith({
      laps: 5,
      opponents: 3,
      items: true,
    });
    click(fixture, ".trial");
    expect(launched).toHaveBeenLastCalledWith({
      laps: 5,
      opponents: 0,
      items: false,
    });
    expect(service.opponents()).toBe(3);
  });

  it("écrit un temps, au dixième ou à la seconde", () => {
    expect(lapText(23_800)).toBe("0:23.8");
    expect(lapText(59_960)).toBe("1:00.0");
    expect(lapText(59_600, true)).toBe("1:00");
    expect(lapEstimate(3300, 150)).toBe("0:38");
  });
});
