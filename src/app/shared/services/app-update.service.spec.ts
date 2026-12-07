import { TestBed } from "@angular/core/testing";
import { SwUpdate, VersionEvent } from "@angular/service-worker";
import { Subject } from "rxjs";
import { AppUpdateService } from "./app-update.service";
import packageJson from "../../../../package.json";

/** A service worker standing in: its events pushed by the test */
function fakeSwUpdate(enabled = true) {
  const versionUpdates = new Subject<VersionEvent>();
  const swUpdate = {
    isEnabled: enabled,
    versionUpdates,
    unrecoverable: new Subject(),
    checkForUpdate: vi.fn(() => Promise.resolve(false)),
    activateUpdate: vi.fn(() => Promise.resolve(true)),
  };
  return { swUpdate, versionUpdates };
}

describe("AppUpdateService", () => {
  function setup(enabled = true) {
    const fake = fakeSwUpdate(enabled);
    TestBed.configureTestingModule({
      providers: [{ provide: SwUpdate, useValue: fake.swUpdate }],
    });
    return { ...fake, service: TestBed.inject(AppUpdateService) };
  }

  it("follows the download: detected, ready", () => {
    const { service, versionUpdates, swUpdate } = setup();
    expect(service.enabled).toBe(true);
    expect(service.current).toBe(packageJson.version);
    expect(service.state()).toBe("idle");
    // (looked for at launch)
    expect(swUpdate.checkForUpdate).toHaveBeenCalled();

    versionUpdates.next({
      type: "VERSION_DETECTED",
      version: { hash: "b", appData: { version: "9.9.9" } },
    });
    expect(service.state()).toBe("downloading");
    expect(service.next()).toBe("9.9.9");

    versionUpdates.next({
      type: "VERSION_READY",
      currentVersion: { hash: "a" },
      latestVersion: { hash: "b", appData: { version: "9.9.9" } },
    });
    expect(service.state()).toBe("ready");

    service.later();
    expect(service.putOff()).toBe(true);
    expect(service.state()).toBe("ready");
  });

  it("tells a failed download, cleared by the next check", () => {
    const { service, versionUpdates } = setup();
    versionUpdates.next({
      type: "VERSION_DETECTED",
      version: { hash: "b" },
    });
    expect(service.next()).toBe("");
    versionUpdates.next({
      type: "VERSION_INSTALLATION_FAILED",
      version: { hash: "b" },
      error: "network",
    });
    expect(service.state()).toBe("failed");
    versionUpdates.next({
      type: "NO_NEW_VERSION_DETECTED",
      version: { hash: "a" },
    });
    expect(service.state()).toBe("idle");
  });

  it("looks for a version when asked", async () => {
    const { service, swUpdate } = setup();
    swUpdate.checkForUpdate.mockResolvedValueOnce(true);
    const check = service.checkNow();
    expect(service.checking()).toBe(true);
    expect(await check).toBe(true);
    expect(service.checking()).toBe(false);
  });

  it("stays idle without the service worker", async () => {
    const { service, swUpdate } = setup(false);
    expect(service.enabled).toBe(false);
    expect(service.state()).toBe("idle");
    expect(await service.checkNow()).toBe(false);
    expect(swUpdate.checkForUpdate).not.toHaveBeenCalled();
  });

  it("stays idle when no service worker is provided (tests, development)", () => {
    const service = TestBed.inject(AppUpdateService);
    expect(service.enabled).toBe(false);
    expect(service.state()).toBe("idle");
  });
});
