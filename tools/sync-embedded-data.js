#!/usr/bin/env node
// Usage: node tools/sync-embedded-data.js [path/to/downloaded/family_tree.json]
// Copies the admin export into family_tree.json (when a path is given) and
// rewrites the embedded familyData in app.js so both copies match.
const fs = require("node:fs");
const path = require("node:path");

const root = path.join(__dirname, "..");
const jsonPath = path.join(root, "family_tree.json");
const appPath = path.join(root, "app.js");
const source = process.argv[2] ? path.resolve(process.argv[2]) : jsonPath;

const data = JSON.parse(fs.readFileSync(source, "utf8"));
const ids = new Set();
(function check(node, parent) {
  if (!node.id || !node.name || !node.bloodline || !node[node.bloodline]?.name) {
    throw new Error(`Invalid entry: ${JSON.stringify(node.id || node.name)}`);
  }
  if (ids.has(node.id)) throw new Error(`Duplicate id: ${node.id}`);
  ids.add(node.id);
  if (parent && node.generation !== parent.generation + 1) throw new Error(`Wrong generation: ${node.id}`);
  (node.children || []).forEach(child => check(child, node));
})(data, null);

const json = JSON.stringify(data, null, 2);
const app = fs.readFileSync(appPath, "utf8");
const marker = "const familyData = ";
const start = app.indexOf(marker) + marker.length;
const end = app.indexOf("\n};\n", start) + 2;
if (start < marker.length || end < 2) throw new Error("Embedded familyData not found in app.js");
JSON.parse(app.slice(start, end));
fs.writeFileSync(jsonPath, `${json}\n`);
fs.writeFileSync(appPath, app.slice(0, start) + json + app.slice(end));
console.log(`Synced ${ids.size} entries into family_tree.json and app.js.`);
