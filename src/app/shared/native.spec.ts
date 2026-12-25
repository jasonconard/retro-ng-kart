import { afterEach, describe, expect, it } from "vitest";
import { isNativeApp } from "./native";
import { fpsCap } from "./services/settings.service";

type Native = { Capacitor?: { isNativePlatform: () => boolean } };

describe("the Android app", () => {
  afterEach(() => delete (globalThis as Native).Capacitor);

  it("is told by Capacitor only", () => {
    expect(isNativeApp()).toBe(false);
    (globalThis as Native).Capacitor = { isNativePlatform: () => true };
    expect(isNativeApp()).toBe(true);
  });

  it("draws as fast as the screen, a choice of the player's kept", () => {
    expect(fpsCap("auto", 60)).toBe(60);
    (globalThis as Native).Capacitor = { isNativePlatform: () => true };
    expect(fpsCap("auto", 60)).toBe(0);
    expect(fpsCap("30", 60)).toBe(30);
  });
});
