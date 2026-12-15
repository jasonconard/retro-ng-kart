import { describe, expect, it } from "vitest";

interface NodeFs {
  readFileSync(path: string, encoding: string): string;
  readdirSync(
    path: string,
    options: { recursive: true; encoding: "utf8" }
  ): string[];
}
const nodeFs = async () =>
  (await import(/* @vite-ignore */ "node:fs" as string)) as NodeFs;

/** The folder of the island's TSL (three/tsl allowed inside) */
const TSL_DIR = "app/engine/hub/tsl/";

/** A static import (or re-export) of a module, its path */
const STATIC_IMPORT =
  /^\s*(import|export)\s+(?!type\b)[^;]*?from\s+["']([^"']+)["']/gm;

/*
 * three's node system (three/tsl, three/webgpu: ~1 MB) stays out of the initial
 * bundle: only loaded on demand (`import("three/webgpu")`, `import("./tsl")`). A
 * static import of it, or of the island's TSL modules, from the game's code would
 * pull it in every page.
 */
describe("the node system out of the initial bundle", () => {
  it("is never imported statically outside hub/tsl", async () => {
    const fs = await nodeFs();
    const files = fs
      .readdirSync("src", { recursive: true, encoding: "utf8" })
      .map((file) => file.replaceAll("\\", "/"))
      .filter((file) => file.endsWith(".ts") && !file.endsWith(".spec.ts"));
    const offenders: string[] = [];
    for (const file of files) {
      if (file.startsWith(TSL_DIR)) {
        continue;
      }
      const source = fs.readFileSync(`src/${file}`, "utf8");
      for (const match of source.matchAll(STATIC_IMPORT)) {
        const from = match[2];
        if (
          from === "three/tsl" ||
          from === "three/webgpu" ||
          /(^|\/)tsl(\/|$)/.test(from)
        ) {
          offenders.push(`${file}: ${from}`);
        }
      }
    }
    expect(offenders).toEqual([]);
  });
});
