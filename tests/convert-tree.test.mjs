import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { convertTree } from "../scripts/convert-tree.mjs";

const tree = JSON.parse(readFileSync(new URL("../family_tree.json", import.meta.url), "utf8"));
const members = convertTree(tree);
const byId = new Map(members.map(member => [member.id, member]));
const entries = [];
(function visit(node, parent) {
  entries.push({ node, parent });
  (node.children || []).forEach(child => visit(child, node));
})(tree, null);

const childrenOf = id => members.filter(member => member.parentId === id).sort((a, b) => a.order - b.order);
const spousesOf = id => members.filter(member => member.spouseOf === id).sort((a, b) => a.order - b.order);

test("every person becomes exactly one member", () => {
  // 274 husband/wife records + 5 second wives + Nguyễn Văn Công.
  assert.equal(members.length, 280);
  assert.equal(byId.size, members.length);
});

test("parents, spouses and sibling order survive", () => {
  for (const { node, parent } of entries) {
    const member = byId.get(node.id);
    const person = node[node.bloodline];
    assert.equal(member.name, person.name);
    assert.equal(member.alias, person.alias);
    assert.equal(member.source, node.source);
    assert.equal(member.parentId, parent?.id ?? null);
    assert.equal(member.gender, node.bloodline === "husband" ? "male" : "female");
    const death = member.deathDay ? `${member.deathDay}-${member.deathMonth}` : undefined;
    assert.equal(death, person.anniversary);
    const children = childrenOf(node.id);
    assert.deepEqual(
      children.map(child => child.id).filter(id => id !== "gen2_nguyen_van_cong"),
      (node.children || []).map(child => child.id)
    );
    assert.deepEqual(children.map(child => child.order), children.map((_, index) => index + 1));
    const spouse = node[node.bloodline === "husband" ? "wife" : "husband"];
    assert.equal(spousesOf(node.id).map(item => item.name).join(" / "), spouse?.name ?? "");
    if (spouse && !spouse.name.includes(" / ")) {
      const [record] = spousesOf(node.id);
      assert.equal(record.alias, spouse.alias);
      assert.equal(record.notes, spouse.notes);
      assert.equal(record.deathDay ? `${record.deathDay}-${record.deathMonth}` : undefined, spouse.anniversary);
    }
  }
});

test("references exist and come before the records that use them", () => {
  const seen = new Set();
  for (const member of members) {
    for (const key of ["parentId", "otherParentId", "spouseOf"]) {
      if (member[key] !== null) assert.ok(seen.has(member[key]), `${member.id}.${key}`);
    }
    if (member.otherParentId) assert.equal(byId.get(member.otherParentId).spouseOf, member.parentId);
    seen.add(member.id);
  }
});

test("merged wives are separated with their own anniversaries, and children get their mother", () => {
  const [first, second] = spousesOf("gen4_nguyen_van_trang");
  assert.deepEqual([first.name, first.deathDay, first.deathMonth], ["Nguyễn Thị Dọn", 30, 10]);
  assert.deepEqual([second.name, second.deathDay, second.deathMonth], ["Phùng Thị Đặc", 30, 12]);
  assert.equal(byId.get("gen5_tu").otherParentId, first.id);
  assert.equal(byId.get("gen5_dao").otherParentId, second.id);
  assert.match(byId.get("gen5_thau_dung").notes, /Con riêng bà hai/);
  assert.equal(spousesOf("gen4_nguyen_van_su")[0].alias, "Hiệu Diệu Tính");

  const twoWives = members.filter(member => spousesOf(member.id).length === 2);
  assert.equal(twoWives.length, 5);
  const children = twoWives.flatMap(member => childrenOf(member.id));
  assert.equal(children.length, 30);
  assert.equal(children.filter(child => child.otherParentId).length, 26);
});

test("all other notes are kept", () => {
  const moved = /^(Con bà (cả|hai)\.|Con nuôi|Em trai: .*)$/;
  for (const { node } of entries) {
    for (const note of [node.notes, node[node.bloodline].notes]) {
      if (note && !moved.test(note)) assert.ok(byId.get(node.id).notes.includes(note), node.id);
    }
  }
  assert.equal(byId.get("gen5_nham").adopted, true);
  assert.equal(members.filter(member => member.adopted).length, 1);
  assert.deepEqual(
    [byId.get("gen2_nguyen_van_cong").deathDay, byId.get("gen2_nguyen_van_cong").deathMonth], [24, 8]);
});
