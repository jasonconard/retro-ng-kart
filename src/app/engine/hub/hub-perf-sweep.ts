import type { HubPerfResult } from "./hub-perf";

/*
 * The island's cost, layer by layer (the console's `await hubDebug.perfSweep()`, the
 * FPS panel's button): the frames measured as they are, then with each layer of the
 * scene cut in turn (the ground, the water, the props, the animals, the grass, the
 * weather, the far scene...), the resolution lowered, nothing drawn at all. Where the
 * browser gives no GPU time (Safari), the frames' real intervals tell what costs: a
 * layer cut and the frames back under 16.7 ms, that layer was the frame's excess.
 * One short text to copy, its header the loading's detail (steps, pipelines).
 */

/** What a step of the sweep cuts */
export interface SweepConfig {
  /** The layers hidden (their names: PerfSweepHost.layers) */
  hide: readonly string[];
  /** A pass not drawn: the far scene, the near one, both (nothing drawn) */
  skip: "far" | "near" | "all" | null;
  /** The renderer's pixel ratio forced (null: as it was when the sweep began) */
  ratio: number | null;
}

/** What the sweep drives (the hub's service) */
export interface PerfSweepHost {
  /** The next frames measured (null: no island) */
  measure(frames: number): Promise<HubPerfResult | null>;
  /** The layers there are now, with their objects' count (empty ones left out) */
  layers(): { name: string; objects: number }[];
  /** A step's cuts applied (null: everything as it was, the resolution's own again) */
  configure(config: SweepConfig | null): void;
  /** The pixel ratio now (the sweep's resolutions are below it) */
  ratio(): number;
  /** The header's lines: the device, the settings, the loading, the pipelines */
  header(): string[];
}

export interface SweepOptions {
  /** Frames measured per step */
  frames?: number;
  /** Frames drawn and not measured after a step's change (the GPU settling) */
  settle?: number;
  /**
   * Frames drawn and not measured before the first step (the panel just opened, the
   * device's clocks rising: the first reference read 25 ms then 17 ms on iPad)
   */
  warmup?: number;
  /** Only the steps whose name holds one of these (« résolution », « sol »...) */
  only?: readonly string[];
  /** Told at each step (the panel's progress) */
  progress?: (done: number, total: number, step: string) => void;
}

/** A row of the table */
export interface SweepRow {
  step: string;
  result: HubPerfResult;
  /** The renderer's pixel ratio during the step (its resolution) */
  ratio?: number;
}

/** The sweep's steps: the reference, nothing drawn, the passes, each layer, the resolutions */
export function sweepSteps(
  layers: readonly string[],
  ratio: number
): { step: string; config: SweepConfig }[] {
  const none: SweepConfig = { hide: [], skip: null, ratio: null };
  const steps: { step: string; config: SweepConfig }[] = [
    { step: "référence", config: none },
    { step: "rien dessiné", config: { ...none, skip: "all" } },
    { step: "sans scène lointaine", config: { ...none, skip: "far" } },
    { step: "sans scène proche", config: { ...none, skip: "near" } },
    ...layers.map((layer) => ({
      step: `sans ${layer}`,
      config: { ...none, hide: [layer] },
    })),
  ];
  for (const scale of [0.75, 0.5]) {
    steps.push({
      step: `résolution ×${String(scale).replace(".", ",")}`,
      config: { ...none, ratio: ratio * scale },
    });
  }
  steps.push({ step: "référence (fin)", config: none });
  return steps;
}

/** Every step measured in turn; the table as text */
export async function runPerfSweep(
  host: PerfSweepHost,
  options: SweepOptions = {}
): Promise<string> {
  const frames = options.frames ?? 120;
  const settle = options.settle ?? 30;
  const warmup = options.warmup ?? 180;
  const layers = host.layers();
  const only = options.only ?? [];
  const steps = sweepSteps(
    layers.map((layer) => layer.name),
    host.ratio()
  ).filter(
    ({ step }, k) =>
      k === 0 || only.length === 0 || only.some((part) => step.includes(part))
  );
  const rows: SweepRow[] = [];
  try {
    for (const [k, { step, config }] of steps.entries()) {
      options.progress?.(k, steps.length, step);
      host.configure(config);
      await host.measure(k === 0 ? Math.max(settle, warmup) : settle);
      const result = await host.measure(frames);
      if (!result) {
        return "Île absente : rien mesuré.";
      }
      rows.push({ step, result, ratio: host.ratio() });
    }
  } finally {
    host.configure(null);
  }
  options.progress?.(steps.length, steps.length, "");
  return sweepReport(host.header(), rows, layers);
}

/** The text to copy: the header, then one line per step */
export function sweepReport(
  header: readonly string[],
  rows: readonly SweepRow[],
  layers: readonly { name: string; objects: number }[] = []
): string {
  const reference = rows[0]?.result;
  const gpu = rows.some((row) => row.result.gpu !== null);
  const lines = [...header];
  if (reference) {
    lines.push(
      `Référence : ${reference.drawCalls} dessins, ${reference.triangles} triangles par image`
    );
  }
  if (layers.length > 0) {
    lines.push(
      `Couches : ${layers.map((l) => `${l.name} (${l.objects})`).join(", ")}`
    );
  }
  lines.push(
    "",
    "ms entre 2 images : médiane / 95 % / part > 20 ms · fps · rendu CPU · travail JS" +
      (gpu ? " · GPU" : "") +
      " · dessins · résolution"
  );
  for (const { step, result, ratio } of rows) {
    const i = result.interval;
    lines.push(
      `${step.padEnd(28)} ${fixed(i.median)} / ${fixed(i.p95)} / ${Math.round(
        i.slow * 100
      )
        .toString()
        .padStart(
          3
        )} % · ${String(result.fps).padStart(3)} · ${fixed(result.cpu)} · ${fixed(result.work)}` +
        (gpu ? ` · ${result.gpu === null ? "—" : fixed(result.gpu)}` : "") +
        ` · ${result.drawCalls}` +
        (ratio === undefined ? "" : ` · ×${ratio.toFixed(2)}`)
    );
  }
  return lines.join("\n");
}

function fixed(ms: number): string {
  return ms.toFixed(1).padStart(5);
}

/**
 * The pipelines' summary from three's cache keys (WebGPUBackend.getRenderCacheKey:
 * the two shaders' ids, the material's 25 states, its face, then the target's
 * samples, color space, color and depth formats): how many per target, how many
 * shader pairs (a pair drawn into two targets: two pipelines)
 */
export function pipelineSummary(keys: Iterable<string>): string {
  const targets = new Map<string, number>();
  const pairs = new Set<string>();
  let count = 0;
  for (const key of keys) {
    const parts = key.split(",");
    count++;
    pairs.add(`${parts[0]},${parts[1]}`);
    const target =
      parts.length >= 32 ? `${parts[28]}× ${parts[30]}/${parts[31]}` : "autre";
    targets.set(target, (targets.get(target) ?? 0) + 1);
  }
  const byTarget = [...targets]
    .sort((a, b) => b[1] - a[1])
    .map(([target, n]) => `${target} : ${n}`)
    .join(", ");
  return `${count} pipelines (${pairs.size} paires de shaders) · par cible : ${byTarget}`;
}
