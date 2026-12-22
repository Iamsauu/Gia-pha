// Converts the old nested tree (one entry per couple) into the new `members`
// records (one per person). Run: node scripts/convert-tree.mjs <tree.json> <out.json>
// The result lists every parent before their children and every person before
// their spouses, so records can be written one by one under firestore.rules.
import { readFileSync, writeFileSync } from "node:fs";
import { pathToFileURL } from "node:url";

const GENDER = { husband: "male", wife: "female" };
const OTHER_ROLE = { husband: "wife", wife: "husband" };

// Wives merged into one record are described in its notes, for example
// "Bà cả: Lê Thị Nhũn, hiệu Diệu Tính, giỗ 26-12. Bà hai: Nguyễn Thị Út."
const TWO_WIVES = /^Bà cả: (.+?)\. Bà hai: (.+?)\.$/;

// Text that moves into a field and so no longer belongs in the notes.
const MOTHER_NOTE = { "Con bà cả.": 1, "Con bà hai.": 2 };
const STEPCHILD_OF_SECOND_WIFE = /^Con riêng bà hai;/;
const BROTHER_NOTE = /^Em trai: (.+?), hiệu (.+?), giỗ (\d+-\d+)\. PDF ghi chung trong ô của .+\.$/;

function deathDate(text) {
  if (!text) return {};
  const [deathDay, deathMonth] = text.split("-").map(Number);
  return { deathDay, deathMonth };
}

// Drops empty optional fields so records hold only known facts.
function compact(record) {
  return Object.fromEntries(Object.entries(record).filter(([, value]) => value !== undefined && value !== ""));
}

function wifeFromNote(text, recordedName) {
  const [first, ...details] = text.split(", ");
  const wife = { name: first === "chưa rõ tên" ? recordedName : first };
  if (first === "chưa rõ tên") wife.notes = "Chưa rõ tên.";
  for (const detail of details) {
    if (detail.startsWith("hiệu ")) wife.alias = `Hiệu ${detail.slice(5)}`;
    else if (detail.startsWith("giỗ ")) wife.anniversary = detail.slice(4);
    else throw new Error(`Unknown detail about a wife: ${detail}`);
  }
  return wife;
}

function splitSpouses(spouse, entryId) {
  if (!spouse) return [];
  if (!spouse.name.includes(" / ")) return [spouse];
  const names = spouse.name.split(" / ");
  const match = spouse.notes?.match(TWO_WIVES);
  if (!match || names.length !== 2) throw new Error(`Cannot separate the wives of ${entryId}`);
  const wives = [1, 2].map(index => wifeFromNote(match[index], names[index - 1]));
  wives.forEach((wife, index) => {
    if (wife.name !== names[index]) throw new Error(`Wives of ${entryId} differ between name and notes`);
  });
  return wives;
}

export function convertTree(root) {
  const members = [];

  function addEntry(entry, parentId, parentSpouses, order) {
    const person = entry[entry.bloodline];
    const spouses = splitSpouses(entry[OTHER_ROLE[entry.bloodline]], entry.id);
    const spouseIds = spouses.map((_, index) => `${entry.id}_spouse_${index + 1}`);

    let entryNotes = entry.notes || "";
    let personNotes = person.notes || "";
    // With a single recorded spouse that person is the other parent. With two
    // wives the mother is set only where the source names her.
    let otherParentId = parentSpouses.length === 1 ? parentSpouses[0] : null;
    if (MOTHER_NOTE[entryNotes]) {
      otherParentId = parentSpouses[MOTHER_NOTE[entryNotes] - 1];
      entryNotes = "";
    } else if (STEPCHILD_OF_SECOND_WIFE.test(entryNotes)) {
      otherParentId = parentSpouses[1];
    }
    if (otherParentId === undefined) throw new Error(`Mother of ${entry.id} not found`);

    const adopted = personNotes === "Con nuôi";
    if (adopted) personNotes = "";

    const brother = entryNotes.match(BROTHER_NOTE);
    if (brother) entryNotes = "";

    members.push(compact({
      id: entry.id,
      name: person.name,
      gender: GENDER[entry.bloodline],
      alias: person.alias,
      parentId,
      otherParentId,
      spouseOf: null,
      order,
      ...deathDate(person.anniversary),
      adopted,
      notes: [personNotes, entryNotes].filter(Boolean).map(text => text.replace(/\.?$/, ".")).join(" "),
      source: entry.source
    }));
    spouses.forEach((spouse, index) => members.push(compact({
      id: spouseIds[index],
      name: spouse.name,
      gender: GENDER[OTHER_ROLE[entry.bloodline]],
      alias: spouse.alias,
      parentId: null,
      otherParentId: null,
      spouseOf: entry.id,
      order: index + 1,
      ...deathDate(spouse.anniversary),
      adopted: false,
      notes: spouse.notes,
      source: entry.source
    })));

    let nextOrder = order + 1;
    if (brother) {
      // Listed right after his brother; the PDF does not give his exact place.
      members.push({
        id: "gen2_nguyen_van_cong",
        name: brother[1],
        gender: "male",
        alias: `Hiệu ${brother[2]}`,
        parentId,
        otherParentId,
        spouseOf: null,
        order: nextOrder++,
        ...deathDate(brother[3]),
        adopted: false,
        notes: `Em trai ${person.name}, PDF ghi chung trong ô của ông; chưa rõ thứ tự với các anh em khác.`,
        source: entry.source
      });
    }

    let childOrder = 1;
    for (const child of entry.children || []) childOrder = addEntry(child, entry.id, spouseIds, childOrder);
    return nextOrder;
  }

  addEntry(root, null, [], 1);
  return members;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const [input, output] = process.argv.slice(2);
  if (!input || !output) {
    console.error("Usage: node scripts/convert-tree.mjs <tree.json> <out.json>");
    process.exit(1);
  }
  const members = convertTree(JSON.parse(readFileSync(input, "utf8")));
  writeFileSync(output, `${JSON.stringify(members, null, 2)}\n`);
  console.log(`Wrote ${members.length} members to ${output}`);
}
