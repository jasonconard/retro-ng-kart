// Prints the chances of each object by place (a race of 8 karts, or the number
// given), as the Markdown table of ITEM.md: node tools/item-chances.mjs [karts]
// (Node 23.6+ loads the TypeScript of power.ts as it is: it imports nothing)
import { POWERS, POWER_IDS, chanceTable } from "../src/app/engine/models/power.ts";

const karts = Number(process.argv[2]) || 8;
const table = chanceTable(karts);
const places = table.map((_, i) => `${i + 1}${i ? "e" : "er"}`);
console.log(`| Objet | ${places.join(" | ")} |`);
console.log(`|---|${places.map(() => "---:").join("|")}|`);
for (const id of POWER_IDS) {
  const cells = table.map((row) => (row[id] * 100).toFixed(1));
  console.log(`| ${POWERS[id].name} | ${cells.join(" | ")} |`);
}
console.log("\nLes 3 plus probables :");
table.forEach((row, i) => {
  const top = [...POWER_IDS].sort((a, b) => row[b] - row[a]).slice(0, 3);
  console.log(`- ${places[i]} : ${top.map((id) => `${POWERS[id].name} ${(row[id] * 100).toFixed(0)} %`).join(", ")}`);
});
