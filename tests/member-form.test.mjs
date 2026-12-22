import assert from "node:assert/strict";
import test from "node:test";
import { createFamily } from "../src/lib/family.js";
import { formFromMember, formForNew, listChanges, placeForNew, recordFromForm, validateForm } from "../src/lib/memberForm.js";

const father = { id: "root_ancestor", name: "Cha", gender: "male", parentId: null, otherParentId: null, spouseOf: null, order: 1, adopted: false };
const mother = { ...father, id: "mother", name: "Mẹ", gender: "female", spouseOf: "root_ancestor" };
const child = { ...father, id: "child", name: "Con", parentId: "root_ancestor", otherParentId: "mother", order: 3,
  alias: "Hiệu A", birthYear: 1890, deathYear: 1960, burialPlace: "Nghĩa trang A", deathDay: 14, deathMonth: 5, notes: "x", source: "1:2.02" };
const family = createFamily([father, mother, child]);

test("an unchanged form gives back the same record and no changes", () => {
  const form = formFromMember(child);
  const { id, ...record } = child;
  assert.deepEqual(recordFromForm(form, child), record);
  assert.deepEqual(listChanges(form, { ...form }, family), []);
});

test("changes show the old and new values", () => {
  const before = formFromMember(child);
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
  assert.deepEqual(recordFromForm(form, placeForNew("child", father, family)), {
    name: "Con út", gender: "male", parentId: "root_ancestor", otherParentId: "mother", spouseOf: null, order: 4, adopted: false
  });
});

test("a new spouse gets the other gender and no parents", () => {
  const form = { ...formForNew("spouse", child, family), name: "Vợ" };
  assert.deepEqual(recordFromForm(form, placeForNew("spouse", child, family)), {
    name: "Vợ", gender: "female", parentId: null, otherParentId: null, spouseOf: "child", order: 1, adopted: false
  });
});

test("a name and a complete date are needed", () => {
  const form = formFromMember(child);
  assert.equal(validateForm(form), "");
  assert.match(validateForm({ ...form, name: "  " }), /họ tên/);
  assert.match(validateForm({ ...form, deathMonth: "" }), /cả ngày và tháng/);
  assert.match(validateForm({ ...form, birthYear: "90" }), /Năm sinh/);
  assert.match(validateForm({ ...form, deathYear: "2999" }), /Năm mất/);
  assert.match(validateForm({ ...form, birthYear: "1970" }), /sau năm sinh/);
  assert.equal(validateForm({ ...form, birthYear: "", deathYear: "" }), "");
  assert.match(validateForm({ ...form, notes: "x".repeat(5001) }), /5000/);
});
