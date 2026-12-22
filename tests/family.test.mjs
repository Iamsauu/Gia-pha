import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { convertTree } from "../src/lib/convertTree.js";
import { nodeLines } from "../src/lib/nodeLines.js";
import { createFamily, findRelation, layoutBranch, ROOT_ID, TILE } from "../src/lib/family.js";

const members = convertTree(JSON.parse(readFileSync(new URL("../family_tree.json", import.meta.url), "utf8")));
const family = createFamily(members);
const find = name => members.find(member => member.name === name && !member.spouseOf);

// A small family with every kind of relation:
// root > an (m), binh (f), cuong (m); children of each; grandchildren of an.
const person = (id, parentId, order, gender = "male", more = {}) =>
  ({ id, name: id, gender, parentId, otherParentId: null, spouseOf: null, order, adopted: false, ...more });
const small = createFamily([
  person(ROOT_ID, null, 1),
  person("wife1", null, 1, "female", { spouseOf: ROOT_ID }), person("wife2", null, 2, "female", { spouseOf: ROOT_ID }),
  person("an", ROOT_ID, 1, "male", { otherParentId: "wife1" }),
  person("binh", ROOT_ID, 2, "female", { otherParentId: "wife1" }),
  person("cuong", ROOT_ID, 3, "male", { otherParentId: "wife2" }),
  person("an1", "an", 1), person("an2", "an", 2, "female"), person("binh1", "binh", 1), person("cuong1", "cuong", 1, "female"),
  person("an11", "an1", 1), person("cuong11", "cuong1", 1), person("an111", "an11", 1)
]);
const term = (first, second) => findRelation(small, first, second).term;

test("the whole family is counted by generation and branch", () => {
  assert.equal(members.length, 280);
  assert.equal(family.generations, 5);
  assert.equal(family.countDescendants(ROOT_ID) + 1, 232);
  const branches = family.childrenOf(ROOT_ID).map(branch => family.countDescendants(branch.id) + 1);
  assert.equal(branches.reduce((sum, count) => sum + count, 1), 232);
});

test("search ignores accents and leads to a place on the tree", () => {
  assert.ok(family.search("nguyen van ho").some(result => result.name === "Nguyễn Văn Hỗ"));
  assert.ok(family.search("phuc ngon").some(result => result.id === ROOT_ID), "alias");
  const [wife] = family.search("le thi tan");
  assert.equal(family.get(wife.id).spouseOf, wife.treeId);
  assert.deepEqual(family.search("  "), []);
  assert.deepEqual(family.search("zzz"), []);
  assert.equal(family.search("tự")[0].name, "Nguyễn Công Tự");
  assert.equal(family.search("tự")[1].name, "Nguyễn Văn Tự");
  assert.equal(family.search("tú")[0]?.name === "Tùy", false);
  assert.ok(family.search("luong van").some(result => result.name === "Nguyễn Văn Lượng"), "words in any order");
});

test("people whose parent was deleted elsewhere are left out instead of breaking the page", () => {
  const broken = createFamily([...small.members, person("lost", "gone", 1), person("lost-wife", null, 1, "female", { spouseOf: "lost" }),
    person("loop1", "loop2", 1), person("loop2", "loop1", 1)]);
  assert.equal(broken.members.length, small.members.length);
  assert.deepEqual(createFamily([person("x", "gone", 1)]).members, []);
});

test("direct ancestors and descendants", () => {
  assert.equal(term("an", "an1"), "cha");
  assert.equal(term("binh", "binh1"), "mẹ");
  assert.equal(term("an", "an11"), "ông nội");
  assert.equal(term("cuong", "cuong11"), "ông ngoại");
  assert.equal(term("an", "an111"), "cụ");
  assert.equal(term(ROOT_ID, "an111"), "kỵ");
  assert.equal(term("an1", "an"), "con");
  assert.equal(term("an11", "an"), "cháu");
  assert.equal(term("an111", "an"), "chắt");
  assert.equal(term("an111", ROOT_ID), "chút");
});

test("siblings, cousins, uncles and aunts follow birth order and the family line", () => {
  assert.equal(term("an", "binh"), "anh ruột");
  assert.equal(term("binh", "an"), "em ruột");
  assert.equal(term("an", "cuong"), "anh cùng cha khác mẹ");
  assert.equal(term("an1", "cuong1"), "anh họ");
  assert.equal(term("cuong1", "an1"), "em họ");
  assert.equal(term("an", "cuong1"), "bác ruột");
  assert.equal(term("cuong", "an1"), "chú ruột");
  assert.equal(term("binh", "an1"), "cô ruột");
  assert.equal(term("an", "binh1"), "cậu ruột");
  assert.equal(term("an1", "cuong11"), "cậu họ");
  assert.equal(term("an1", "cuong"), "cháu ruột");
  assert.equal(term("cuong", "an11"), "ông");
});

test("known relations in the real tree", () => {
  const relation = findRelation(family, find("Nguyễn Văn Tráng").id, "gen5_nguyen_van_ho");
  assert.equal(relation.term, "chú họ");
  assert.equal(relation.ancestor.name, "Nguyễn Văn Lượng");
  const aunt = findRelation(family, find("Nguyễn Thị Tính").id, members.find(member => member.source === "1:5.21").id);
  assert.match(aunt.term, /^cô/);
});

test("deleting is blocked by children, spouses and stepchildren", () => {
  assert.deepEqual(small.deleteBlockers(small.get(ROOT_ID)), ["3 con", "2 vợ"]);
  assert.deepEqual(small.deleteBlockers(small.get("wife2")), ["1 con ghi người này là mẹ"]);
  assert.deepEqual(small.deleteBlockers(small.get("an111")), []);
});

test("children are grouped by mother when there are several", () => {
  assert.deepEqual(small.childGroups(small.get(ROOT_ID)).map(group => group.title), ["2 con với wife1", "1 con với wife2"]);
  assert.deepEqual(small.childGroups(small.get("an")).map(group => group.title), ["2 con"]);
});

test("the tree can start from anyone and keeps the real generation numbers", () => {
  const { columns, nodes } = layoutBranch(small, "an11", { rootId: "an" });
  assert.deepEqual(columns.map(column => column.generation), [2, 3, 4, 5]);
  assert.deepEqual(nodes.map(node => node.person.id), ["an", "an1", "an2", "an11", "an111"]);
  assert.ok(small.isWithin("an11", "an") && small.isWithin("an", "an") && !small.isWithin("cuong1", "an"));
});

test("tiles show only the chosen lines that have something to say", () => {
  const all = { showAlias: true, showYears: true };
  assert.deepEqual(nodeLines({ alias: "Hiệu A", birthYear: 1890, deathYear: 1960 }, all), ["Hiệu A", "1890 – 1960"]);
  assert.deepEqual(nodeLines({ birthYear: 1890 }, all), ["sinh 1890"]);
  assert.deepEqual(nodeLines({ deathYear: 1960 }, all), ["mất 1960"]);
  assert.deepEqual(nodeLines({}, all), []);
  assert.deepEqual(nodeLines({ alias: "Hiệu A", birthYear: 1890 }, { showAlias: false, showYears: false }), []);
});

test("tiles never overlap or leave the canvas, for anyone, with and without editing", () => {
  for (const { id } of members.filter(member => !member.spouseOf)) {
    const roots = family.pathTo(id).map(person => person.id);
    for (const [editing, rootId] of roots.flatMap(root => [[false, root], [true, root]])) {
      const { nodes, add, width, height, columns } = layoutBranch(family, id, {
        editing, rootId, heightOf: person => TILE.height + (person.alias ? TILE.line : 0)
      });
      const boxes = add ? [...nodes, { ...add, height: TILE.height }] : nodes;
      assert.equal(nodes.filter(node => node.selected).length, 1, id);
      assert.equal(Boolean(add), editing, id);
      assert.equal(new Set(columns.map(column => column.generation)).size, columns.length, id);
      for (const [index, box] of boxes.entries()) {
        assert.ok(box.x >= 0 && box.y >= 0 && box.x + TILE.width <= width && box.y + box.height <= height, id);
        for (const other of boxes.slice(index + 1)) {
          assert.ok(box.x !== other.x || box.y + box.height <= other.y || other.y + other.height <= box.y, id);
        }
      }
    }
  }
});
