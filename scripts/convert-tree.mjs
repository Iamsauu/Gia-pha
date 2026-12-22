// Usage: node scripts/convert-tree.mjs <tree.json> <out.json>
// Writes the old tree as `members` records; see docs/members.md.
import { readFileSync, writeFileSync } from "node:fs";
import { convertTree } from "../src/lib/convertTree.js";

const [input, output] = process.argv.slice(2);
if (!input || !output) {
  console.error("Usage: node scripts/convert-tree.mjs <tree.json> <out.json>");
  process.exit(1);
}
const members = convertTree(JSON.parse(readFileSync(input, "utf8")));
writeFileSync(output, `${JSON.stringify(members, null, 2)}\n`);
console.log(`Wrote ${members.length} members to ${output}`);
