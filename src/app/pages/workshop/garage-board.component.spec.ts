import { TestBed } from "@angular/core/testing";
import { Component, input } from "@angular/core";
import { GarageBoardComponent } from "./garage-board.component";
import { MenuStateService } from "../../menu/menu-state.service";
import { GameMode } from "../../engine/models/rules";
import { AudioService } from "../../engine/services/audio.service";
import { KartShowroomComponent } from "../../menu/ui/kart-showroom.component";
import { SettingsService } from "../../shared/services/settings.service";
import { TYRES } from "../../menu/catalog";
import { DriverService } from "../../engine/services/driver.service";
import { DriverJson } from "../../engine/models/gameData";
import { node } from "../../engine/ai/testing/circuit-files";

async function drivers(): Promise<DriverJson[]> {
  const { fs } = await node();
  return (
    JSON.parse(fs.readFileSync("src/assets/json/gamedata.json", "utf8")) as {
      drivers: DriverJson[];
    }
  ).drivers;
}

@Component({ selector: "app-kart-showroom", template: "" })
class FakeShowroom {
  readonly look = input<unknown>();
  turn = vi.fn();
}

describe("GarageBoardComponent", () => {
  async function create() {
    localStorage.clear();
    await TestBed.configureTestingModule({
      imports: [GarageBoardComponent],
      providers: [{ provide: AudioService, useValue: { setVolumes: vi.fn() } }],
    })
      .overrideComponent(GarageBoardComponent, {
        remove: { imports: [KartShowroomComponent] },
        add: { imports: [FakeShowroom] },
      })
      .compileComponents();
    TestBed.inject(SettingsService).update({ language: "fr" });
    TestBed.inject(DriverService).loadDrivers(await drivers());
    const state = TestBed.inject(MenuStateService);
    state.mode.set(GameMode.hub);
    const fixture = TestBed.createComponent(GarageBoardComponent);
    await fixture.whenStable();
    return { fixture, state, board: fixture.componentInstance };
  }

  it("shows the pilots, the parts and the stats", async () => {
    const { fixture, state } = await create();
    const el: HTMLElement = fixture.nativeElement;
    expect(el.querySelectorAll(".cell").length).toBe(
      fixture.componentInstance.drivers().length
    );
    expect(el.querySelectorAll(".part").length).toBe(4);
    expect(el.querySelectorAll(".stat").length).toBe(6);
    expect(el.textContent).toContain(state.driver().name);
  });

  it("changes a part with the arrows and moves between the lines", async () => {
    const { fixture, state, board } = await create();
    board.row.set("tyres");
    const before = state.tyres().id;
    expect(
      board.onKey(new KeyboardEvent("keydown", { key: "ArrowRight" }))
    ).toBe(true);
    await fixture.whenStable();
    expect(state.tyres().id).not.toBe(before);
    const index = TYRES.findIndex((t) => t.id === state.tyres().id);
    expect(fixture.nativeElement.textContent).toContain(
      `${index + 1}/${TYRES.length}`
    );

    board.onKey(new KeyboardEvent("keydown", { key: "ArrowUp" }));
    expect(board.row()).toBe("vehicle");
  });

  it("changes the pilot from its line, and opens the effects", async () => {
    const { fixture, state, board } = await create();
    const first = state.driver().id;
    board.row.set("pilot");
    board.onKey(new KeyboardEvent("keydown", { key: "ArrowRight" }));
    expect(state.driver().id).not.toBe(first);

    board.row.set("custom");
    board.onKey(new KeyboardEvent("keydown", { key: "Enter" }));
    await fixture.whenStable();
    expect(fixture.nativeElement.querySelector(".fx")).not.toBeNull();
    board.onKey(new KeyboardEvent("keydown", { key: "Escape" }));
    await fixture.whenStable();
    expect(fixture.nativeElement.querySelector(".fx")).toBeNull();
  });

  it("moves in the pilots' grid, ↓ past its last row to the vehicle", async () => {
    const { board, state } = await create();
    const key = (k: string) =>
      board.onKey(new KeyboardEvent("keydown", { key: k }));
    // (the vehicle: ↑ goes to the pilots, said by the hints)
    expect(board.hints().map((h) => h.key)).toContain("↑");
    key("ArrowUp");
    expect(board.row()).toBe("pilot");
    const drivers = board.drivers();
    state.selectDriver(drivers[0]);
    key("ArrowDown");
    // (jsdom lays nothing out: the grid's 4 columns not read, one column then)
    const moved = drivers.findIndex((d) => d.id === state.driver().id);
    expect(moved).toBeGreaterThan(0);
    for (let i = 0; i < drivers.length && board.row() === "pilot"; i++) {
      key("ArrowDown");
    }
    expect(board.row()).toBe("vehicle");
  });

  it("works the effects' window with the keys", async () => {
    const { fixture, state, board } = await create();
    const key = (k: string) =>
      board.onKey(new KeyboardEvent("keydown", { key: k }));
    board.row.set("custom");
    key("Enter");
    await fixture.whenStable();
    const first = board.effects[0].id;
    const on = state.effects()[first].on;
    key("Enter");
    expect(state.effects()[first].on).toBe(!on);
    const color = state.effects()[first].color;
    key("ArrowRight");
    expect(state.effects()[first].color).not.toBe(color);
    expect(state.effects()[first].on).toBe(true);
    key("ArrowDown");
    expect(board.fxIndex()).toBe(1);
    await fixture.whenStable();
    expect(
      fixture.nativeElement.querySelectorAll(".fx-row")[1].classList
    ).toContain("focus");
    for (let i = 0; i < board.effects.length; i++) {
      key("ArrowDown");
    }
    key("Enter");
    await fixture.whenStable();
    expect(board.effectsOpen()).toBe(false);
  });

  it("sets the cylinder class", async () => {
    const { fixture, state } = await create();
    const buttons = fixture.nativeElement.querySelectorAll(".cc button");
    (buttons[3] as HTMLButtonElement).click();
    expect(state.difficultyId()).toBe("cc200");
  });
});
