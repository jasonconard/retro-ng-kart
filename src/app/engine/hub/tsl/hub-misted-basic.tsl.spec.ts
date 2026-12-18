import { MeshBasicMaterial } from "three";
import { describe, expect, it } from "vitest";
import { mistedMaterial } from "./hub-materials.tsl";
import { compileMaterial } from "./tsl-test-kit";

describe("the island's mist on a plain basic material (the anti-gravity wall)", () => {
  it("compiles for both backends, the mist read in the fragment", () => {
    for (const backend of ["glsl", "wgsl"] as const) {
      const material = new MeshBasicMaterial({ color: 0x33_44_55 });
      mistedMaterial(material);
      const compiled = compileMaterial(material, undefined, backend);
      expect(compiled.fragment).toContain("uMist");
    }
  });
});
