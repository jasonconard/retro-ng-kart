import {
  DECOR_FAMILIES,
  DecorFamily,
  decorInfo,
} from "../../../engine/hub/archipel/decor-catalog";
import { DecorTool, SOW_COUNT } from "../../../engine/hub/archipel/decor-tools";
import type { TextKey } from "../../../shared/i18n/i18n.service";
import type { ToolTile } from "./archipel-tools.component";
import type { Dial } from "./land-catalog";

export const DECOR_TOOLS: readonly ToolTile<DecorTool>[] = [
  { id: "place", icon: "plus", label: "arch.tool.place" },
  { id: "sow", icon: "sprout", label: "arch.tool.sow" },
  { id: "pick", icon: "mouse-pointer-2", label: "arch.tool.pick" },
  { id: "erase", icon: "trash-2", label: "arch.tool.erase" },
];

export type DecorFilter = "all" | DecorFamily;
export const DECOR_FILTERS: readonly { id: DecorFilter; label: TextKey }[] = [
  { id: "all", label: "arch.decors.all" },
  ...DECOR_FAMILIES.map((id) => ({
    id,
    label: `arch.decorFamily.${id}` as const,
  })),
];

/** Ce qu'on sème, au pluriel : « 12 arbres » */
const SOWN: Partial<Record<DecorFamily, TextKey>> = {
  trees: "arch.sow.trees",
  rocks: "arch.sow.rocks",
  houses: "arch.sow.houses",
  flowers: "arch.sow.flowers",
};

/** Les curseurs d'un décor : sa taille (1 : celle du départ), combien on en sème */
export function decorDials(
  { kind, scale }: { kind: string; scale: number },
  count: number,
  english = false
): Dial<"scale" | "count">[] {
  const { family, scale: range } = decorInfo(kind);
  const [min, max, start] = range;
  const [least, most] = SOW_COUNT;
  const times = `${Math.round((scale / start) * 10) / 10}`;
  return [
    {
      id: "scale",
      label: "arch.size",
      // (des centièmes : le pas d'un curseur est de 1)
      min: Math.round((min / start) * 100),
      max: Math.round((max / start) * 100),
      value: (scale / start) * 100,
      word: "arch.times",
      n: english ? times : times.replace(".", ","),
    },
    {
      id: "count",
      label: "arch.sow.around",
      min: least,
      max: most,
      value: count,
      word: SOWN[family] ?? "arch.sow.decor",
      n: count,
    },
  ];
}
