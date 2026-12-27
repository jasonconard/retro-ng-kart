/** Les images que l'île demande partent bien avec le jeu construit (angular.json) */
describe("les fichiers de l'île", () => {
  it("chaque image citée existe et n'est pas écartée du jeu construit", async () => {
    const { existsSync, readFileSync, readdirSync } = await import(
      /* @vite-ignore */ "node:fs" as string
    );
    const read = (path: string): string => readFileSync(path, "utf8");
    const [project] = Object.values(
      JSON.parse(read("angular.json")).projects
    ) as { architect: { build: { options: { assets: unknown[] } } } }[];
    const ignored = project.architect.build.options.assets
      .flatMap((one) => (one as { ignore?: string[] }).ignore ?? [])
      .map(
        (glob) =>
          new RegExp(
            `^${glob.replaceAll(".", String.raw`\.`).replaceAll("*", "[^/]*")}$`
          )
      );
    expect(ignored.length).toBeGreaterThan(0);
    const folder = "src/assets/hub/island1";
    const cited = new Set<string>();
    for (const file of readdirSync(folder) as string[]) {
      if (file.endsWith(".json")) {
        for (const [, path] of read(`${folder}/${file}`).matchAll(
          /"assets\/([^"]+)"/g
        )) {
          cited.add(path);
        }
      }
    }
    expect(cited.size).toBeGreaterThan(0);
    const lost = [...cited].filter(
      (path) =>
        !existsSync(`src/assets/${path}`) ||
        ignored.some((rule) => rule.test(path))
    );
    expect(lost).toEqual([]);
  });
});
