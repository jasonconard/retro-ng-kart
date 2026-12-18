/**
 * The class a pause tab's content enters with: from the right when the tab chosen is
 * after the one left, from the left when before; the pause opening: it rises.
 */
export function tabEnterClass(
  order: readonly string[],
  from: string | undefined,
  to: string
): "mm-from-right" | "mm-from-left" | "mm-content-in" {
  if (from === undefined || from === to) {
    return "mm-content-in";
  }
  return order.indexOf(to) > order.indexOf(from)
    ? "mm-from-right"
    : "mm-from-left";
}
