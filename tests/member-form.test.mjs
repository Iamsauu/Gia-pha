import assert from "node:assert/strict";
import test from "node:test";
import { createFamily } from "../src/lib/family.js";
import { formFromMember, formForNew, listChanges, placeForNew, placeInOrder, recordFromForm, validateForm } from "../src/lib/memberForm.js";

const father = { id: "root_ancestor", name: "Cha", gender: "male", parentId: null, otherParentId: null, spouseOf: null, order: 1, adopted: false };
const mother = { ...father, id: "mother", name: "Mẹ", gender: "female", spouseOf: "root_ancestor" };
const child = { ...father, id: "child", name: "Con", parentId: "root_ancestor", otherParentId: "mother", order: 3,
  alias: "Hiệu A", birthYear: 1890, deathYear: 1960, burialPlace: "Nghĩa trang A", deathDay: 14, deathMonth: 5, notes: "x", source: "1:2.02" };
const family = createFamily([father, mother, child]);

test("an unchanged form gives back the same record and no changes", () => {
  const form = formFromMember(child, family);
  const { id, ...record } = child;
  assert.deepEqual(recordFromForm(form, child), record);
  assert.deepEqual(listChanges(form, { ...form }, family), []);
});

test("changes show the old and new values", () => {
  const before = formFromMember(child, family);
  const after = { ...before, name: " Con cả ", deathDay: "", deathMonth: "", otherParentId: "" };
  assert.deepEqual(listChanges(before, after, family).map(({ label, from, to }) => [label, from, to]), [
    ["Họ tên", "Con", "Con cả"],
    ["Ngày giỗ", "14 tháng 5 âm lịch", "trống"],
    ["Cha hoặc mẹ còn lại", "Mẹ", "trống"]
  ]);
  const record = recordFromForm(after, child);
  assert.equal(record.name, "Con cả");
  assert.ok(!("deathDay" in record) && !("deathMonth" in record));
});

test("a new child comes after its siblings and gets the only spouse as mother", () => {
  const form = { ...formForNew("child", father, family), name: "Con út" };
  assert.deepEqual(recordFromForm(form, { ...placeForNew("child", father), ...placeInOrder(family.childrenOf(father.id), null, "") }), {
    name: "Con út", gender: "male", parentId: "root_ancestor", otherParentId: "mother", spouseOf: null, order: 4, adopted: false
  });
});

test("a new spouse gets the other gender and no parents", () => {
  const form = { ...formForNew("spouse", child, family), name: "Vợ" };
  assert.deepEqual(recordFromForm(form, { ...placeForNew("spouse", child), ...placeInOrder(family.spousesOf(child.id), null, "") }), {
    name: "Vợ", gender: "female", parentId: null, otherParentId: null, spouseOf: "child", order: 1, adopted: false
  });
});

test("a name and a complete date are needed", () => {
  const form = formFromMember(child, family);
  assert.equal(validateForm(form), "");
  assert.match(validateForm({ ...form, name: "  " }), /họ tên/);
  assert.match(validateForm({ ...form, deathMonth: "" }), /cả ngày và tháng/);
  assert.match(validateForm({ ...form, birthYear: "90" }), /Năm sinh/);
  assert.match(validateForm({ ...form, deathYear: "2999" }), /Năm mất/);
  assert.match(validateForm({ ...form, birthYear: "1970" }), /sau năm sinh/);
  assert.equal(validateForm({ ...form, birthYear: "", deathYear: "" }), "");
  assert.match(validateForm({ ...form, notes: "x".repeat(5001) }), /5000/);
});

test("a new place moves only the siblings that have to move", () => {
  const siblings = [1, 2, 3, 4].map(order => ({ id: `s${order}`, order }));
  assert.deepEqual(placeInOrder(siblings, "s2", "2"), { order: 2, moves: [] });
  assert.deepEqual(placeInOrder(siblings, "s4", "2"), { order: 2, moves: [{ id: "s2", order: 3 }, { id: "s3", order: 4 }] });
  assert.deepEqual(placeInOrder(siblings, "s1", "3"), { order: 3, moves: [{ id: "s2", order: 1 }, { id: "s3", order: 2 }] });
  assert.deepEqual(placeInOrder(siblings, null, ""), { order: 5, moves: [] });
  assert.deepEqual(placeInOrder(siblings, null, "4"), { order: 4, moves: [{ id: "s4", order: 5 }] });
  assert.deepEqual(placeInOrder([], null, ""), { order: 1, moves: [] });
  // Equal numbers, as after two admins added at the same time, are put right.
  assert.deepEqual(placeInOrder([{ id: "a", order: 1 }, { id: "b", order: 1 }], "b", "1"), { order: 1, moves: [{ id: "a", order: 2 }] });
});
