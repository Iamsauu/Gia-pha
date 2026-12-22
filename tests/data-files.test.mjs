import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { buildCsv, buildGedcom } from "../src/export/dataFiles.js";
import { buildCalendar, upcomingAnniversaries } from "../src/lib/anniversaries.js";
import { convertTree } from "../src/lib/convertTree.js";
import { createFamily, ROOT_ID } from "../src/lib/family.js";

const members = convertTree(JSON.parse(readFileSync(new URL("../family_tree.json", import.meta.url), "utf8")));
const family = createFamily(members);
const today = new Date("2026-12-22T12:00:00");
const count = (text, pattern) => [...text.matchAll(pattern)].length;

test("a branch includes everyone who married in, once", () => {
  const all = family.withSpouses(ROOT_ID);
  assert.equal(all.length, members.length);
  assert.equal(new Set(all.map(person => person.id)).size, members.length);
  assert.deepEqual(family.siblingsOf(family.get("gen2_nguyen_van_luong")).length, 6);
});

test("anniversaries come soonest first, today included", () => {
  const entries = upcomingAnniversaries(members, today);
  assert.equal(entries.length, members.filter(member => member.deathDay).length);
  assert.ok(entries.every(({ daysLeft }, index) => daysLeft >= (entries[index - 1]?.daysLeft ?? 0) && daysLeft <= 385));
  const [first] = upcomingAnniversaries([{ name: "A", deathDay: 23, deathMonth: 11 }], new Date("2026-12-31T08:00:00"));
  assert.equal(first.daysLeft, 0);
});

test("the calendar file has five separate years per person, with reminders and short lines", () => {
  const text = buildCalendar(members, family.describe, today);
  const dated = members.filter(member => member.deathDay).length;
  assert.equal(count(text, /BEGIN:VEVENT/g), dated * 5);
  assert.equal(count(text, /BEGIN:VALARM/g), dated * 10);
  const ids = [...text.replaceAll("\r\n ", "").matchAll(/UID:(.+)/g)].map(match => match[1]);
  assert.equal(new Set(ids).size, ids.length);
  assert.ok(text.split("\r\n").every(line => Buffer.byteLength(line) <= 75));
});

test("the table has a row for everyone and cannot run formulas", () => {
  const text = buildCsv(family, members);
  assert.equal(count(text, /\r\n/g), members.length + 1);
  assert.ok(text.startsWith("\uFEFFMã,Họ tên"));
  const tricky = { ...members[0], id: "x", name: '=HYPERLINK("a")', notes: "một, hai\nba" };
  const line = buildCsv(createFamily([tricky]), [tricky]);
  assert.ok(line.includes(`"'=HYPERLINK(""a"")"`) && line.includes('"một, hai\nba"'));
});

test("GEDCOM links every person, couple and child both ways", () => {
  const people = members.map(member => (member.id === ROOT_ID ? { ...member, notes: `${"dài ".repeat(100)}\nhai @` } : member));
  const text = buildGedcom(createFamily(people), people);
  assert.equal(count(text, / INDI\r/g), members.length);
  assert.equal(count(text, /1 CHIL /g), members.filter(member => member.parentId).length);
  assert.equal(count(text, /1 FAMC /g), members.filter(member => member.parentId).length);
  assert.equal(count(text, /1 (HUSB|WIFE) /g), count(text, /1 FAMS /g));
  assert.ok(text.split("\r\n").every(line => line.length <= 255));
  assert.ok(text.includes("CONC ") && text.includes("2 CONT hai @@"));
});

test("a GEDCOM of one branch refers only to people in it", () => {
  const people = family.withSpouses("gen2_nguyen_van_luong");
  const text = buildGedcom(family, people);
  const defined = new Set([...text.matchAll(/^0 (@\w+@)/gm)].map(match => match[1]));
  for (const [, ref] of text.matchAll(/^[1-9] \w+ (@\w+@)/gm)) assert.ok(defined.has(ref), ref);
});
