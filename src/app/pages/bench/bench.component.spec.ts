import { TestBed } from "@angular/core/testing";
import { ActivatedRoute, Router, convertToParamMap } from "@angular/router";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { AudioService } from "../../engine/services/audio.service";
import { SettingsService } from "../../shared/services/settings.service";
import { BenchComponent } from "./bench.component";

describe("BenchComponent", () => {
  const navigate = vi.fn();

  const open = async (de?: string) => {
    TestBed.configureTestingModule({
      providers: [
        { provide: AudioService, useValue: { setVolumes: vi.fn() } },
        { provide: Router, useValue: { navigate } },
        {
          provide: ActivatedRoute,
          useValue: { snapshot: { queryParamMap: convertToParamMap({ de }) } },
        },
      ],
    });
    const fixture = TestBed.createComponent(BenchComponent);
    await vi.waitFor(() =>
      expect(fixture.componentInstance.running()).toBe(false)
    );
    fixture.detectChanges();
    return fixture;
  };

  beforeEach(() => {
    localStorage.clear();
    navigate.mockReset();
  });

  it("ne change rien avant la validation", async () => {
    const { componentInstance: page } = await open();
    page.chosen.set("eco");
    const settings = TestBed.inject(SettingsService);
    expect(settings.value.renderProfile).toBe("auto");
    page.validate();
    expect(settings.value.renderProfile).toBe("eco");
    expect(settings.value.hubProfile).toBe("phone");
    expect(navigate).toHaveBeenCalledWith(["/atelier"]);
  });

  it("depuis les paramètres, y revient ; Échap ne garde rien", async () => {
    const { componentInstance: page } = await open("parametres");
    page.chosen.set("ultra");
    page.onKeydown(new KeyboardEvent("keydown", { key: "Escape" }));
    expect(TestBed.inject(SettingsService).value.renderProfile).toBe("auto");
    expect(navigate).toHaveBeenCalledWith(["/parametres"]);
  });

  it("depuis l'île, y revient une fois validé", async () => {
    const { componentInstance: page } = await open("ile");
    page.validate();
    expect(navigate).toHaveBeenCalledWith(["/hub"]);
  });

  it("montre les cinq profils, le conseillé choisi", async () => {
    const fixture = await open();
    const root = fixture.nativeElement as HTMLElement;
    expect(root.querySelectorAll(".choice")).toHaveLength(5);
    expect(root.querySelector(".choice.on .tag")).not.toBeNull();
  });
});
