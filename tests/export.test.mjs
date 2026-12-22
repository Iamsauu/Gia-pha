import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { BOX, layoutExport } from "../src/export/layout.js";
import { buildPdf, pageFor } from "../src/export/pdf.js";
import { convertTree } from "../src/lib/convertTree.js";
import { createFamily, ROOT_ID } from "../src/lib/family.js";

const members = convertTree(JSON.parse(readFileSync(new URL("../family_tree.json", import.meta.url), "utf8")));
const family = createFamily(members);
const measure = (text, kind) => text.length * (kind === "name" ? 8.5 : 7);

test("an export shows everyone below the chosen person once, without overlaps", () => {
  for (const { id } of members.filter(member => !member.spouseOf)) {
    const { boxes, wires, width, height } = layoutExport(family, id, measure, person => (person.alias ? [person.alias] : []));
    assert.equal(new Set(boxes.map(box => box.id)).size, family.countDescendants(id) + 1, id);
    assert.equal(boxes.length, family.countDescendants(id) + 1, id);
    for (const [index, a] of boxes.entries()) {
      assert.ok(a.x >= 0 && a.y >= 0 && a.x + a.width <= width && a.y + a.height <= height + 0.01, id);
      for (const b of boxes.slice(index + 1)) {
        assert.ok(a.x + a.width <= b.x || b.x + b.width <= a.x || a.y + a.height <= b.y || b.y + b.height <= a.y, `${a.id} ${b.id}`);
      }
      // A wire may touch the edge of a box, never cross it.
      for (const [x1, y1, x2, y2] of wires) {
        assert.ok(Math.max(x1, x2) <= a.x || Math.min(x1, x2) >= a.x + a.width
          || Math.max(y1, y2) <= a.y || Math.min(y1, y2) >= a.y + a.height, `wire over ${a.id}`);
      }
    }
  }
});

test("all names and spouses are written in full", () => {
  const { boxes } = layoutExport(family, ROOT_ID, measure);
  for (const box of boxes) {
    assert.equal(box.names.join(" "), family.get(box.id).name);
    for (const spouse of family.spousesOf(box.id)) assert.ok(box.details.join(" ").includes(spouse.name), spouse.name);
    assert.ok([...box.names.map(text => measure(text, "name")), ...box.details.map(text => measure(text, "detail"))]
      .every(textWidth => textWidth <= BOX.width - 2 * BOX.padX));
  }
});

test("the page is the smallest one that keeps names readable, turned to fit", () => {
  assert.deepEqual(Object.values(pageFor(500, 400)).slice(0, 2), [841.89, 595.28]);
  assert.ok(pageFor(2600, 3400).pageHeight > 1200);
  assert.ok(pageFor(2600, 3400).pageWidth < pageFor(2600, 3400).pageHeight);
});

test("the PDF index points at every object", async () => {
  const blob = buildPdf(new Uint8Array([1, 2, 3, 200]), { width: 10, height: 20 }, { width: 100, height: 200 });
  const text = Buffer.from(await blob.arrayBuffer()).toString("latin1");
  const entries = [...text.matchAll(/(\d{10}) 00000 n/g)].map(match => Number(match[1]));
  assert.equal(entries.length, 5);
  entries.forEach((offset, index) => assert.ok(text.slice(offset).startsWith(`${index + 1} 0 obj`)));
  assert.ok(text.slice(Number(text.match(/startxref\n(\d+)/)[1])).startsWith("xref"));
});
