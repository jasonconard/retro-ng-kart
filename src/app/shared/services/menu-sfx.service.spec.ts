import { MenuSfxService } from "./menu-sfx.service";

const key = (k: string, init: KeyboardEventInit = {}) =>
  new KeyboardEvent("keydown", { key: k, ...init });

describe("MenuSfxService", () => {
  it("gives the keys their sound", () => {
    expect(MenuSfxService.keySound(key("ArrowLeft"))).toBe("move");
    expect(MenuSfxService.keySound(key("Tab"))).toBe("move");
    expect(MenuSfxService.keySound(key("C"))).toBe("move");
    expect(MenuSfxService.keySound(key("Enter"))).toBe("confirm");
    expect(MenuSfxService.keySound(key("Escape"))).toBe("back");
    expect(MenuSfxService.keySound(key("x"))).toBeNull();
    expect(
      MenuSfxService.keySound(key("ArrowLeft", { metaKey: true }))
    ).toBeNull();
  });

  it("gives the clicks their sound", () => {
    const root = document.createElement("div");
    root.innerHTML = `
      <a id="link" href="/x"><span id="inner">Go</span></a>
      <button id="btn">Pick</button>
      <button id="back" data-sfx="back">Back</button>
      <button id="mute" data-sfx="none">Test</button>
      <button id="off" disabled>Off</button>
      <button id="locked" aria-disabled="true">Locked</button>
      <button id="panel" aria-expanded="false">More</button>
      <button id="opened" aria-expanded="true">Less</button>
      <p id="text">Text</p>`;
    const at = (id: string) => root.querySelector(`#${id}`);
    expect(MenuSfxService.clickSound(at("inner"))).toBe("confirm");
    expect(MenuSfxService.clickSound(at("btn"))).toBe("move");
    expect(MenuSfxService.clickSound(at("back"))).toBe("back");
    expect(MenuSfxService.clickSound(at("mute"))).toBeNull();
    expect(MenuSfxService.clickSound(at("off"))).toBeNull();
    expect(MenuSfxService.clickSound(at("locked"))).toBe("error");
    expect(MenuSfxService.clickSound(at("panel"))).toBe("open");
    expect(MenuSfxService.clickSound(at("opened"))).toBe("move");
    expect(MenuSfxService.clickSound(at("text"))).toBeNull();
  });
});
