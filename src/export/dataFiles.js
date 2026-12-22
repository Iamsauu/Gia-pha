// The people as a table for Excel and as GEDCOM for other genealogy programs.
import { formatLunar } from "../lib/lunar.js";

const COLUMNS = [
  ["Mã", person => person.id],
  ["Họ tên", person => person.name],
  ["Giới tính", person => (person.gender === "male" ? "Nam" : "Nữ")],
  ["Tên tự, hiệu", person => person.alias],
  ["Đời", (person, family) => family.generationOf(person.spouseOf || person.id)],
  ["Cha hoặc mẹ trong họ", (person, family) => family.get(person.parentId)?.name],
  ["Cha hoặc mẹ còn lại", (person, family) => family.get(person.otherParentId)?.name],
  ["Vợ hoặc chồng của", (person, family) => family.get(person.spouseOf)?.name],
  ["Con thứ", (person, family) => (person.parentId ? family.birthPlace(person) : "")],
  ["Con nuôi", person => (person.adopted ? "Có" : "")],
  ["Năm sinh", person => person.birthYear],
  ["Năm mất", person => person.deathYear],
  ["Giỗ (ngày âm)", person => person.deathDay],
  ["Giỗ (tháng âm)", person => person.deathMonth],
  ["Nơi an táng", person => person.burialPlace],
  ["Ghi chú", person => person.notes]
];

function csvCell(value) {
  let text = String(value ?? "");
  if (/^[=+\-@\t\r]/.test(text)) text = `'${text}`; // Excel would run it as a formula.
  return /[",\r\n]/.test(text) ? `"${text.replaceAll('"', '""')}"` : text;
}

export function buildCsv(family, people) {
  const rows = [COLUMNS.map(([title]) => title), ...people.map(person => COLUMNS.map(([, read]) => read(person, family)))];
  return `\uFEFF${rows.map(row => row.map(csvCell).join(",")).join("\r\n")}\r\n`; // The mark makes Excel read Vietnamese.
}

// Only sure surnames are marked; many people here are known by a nickname.
const SURNAMES = new Set(["Nguyễn", "Lê", "Phùng", "Lưu", "Đỗ", "Hoàng", "Trần", "Phạm"]);

function gedcomName(name) {
  const [first, ...rest] = name.split(/\s+/);
  return SURNAMES.has(first) && rest.length ? `/${first}/ ${rest.join(" ")}` : name;
}

// A long or multi-line text, split as GEDCOM 5.5.1 asks.
function gedcomText(level, tag, text) {
  return text.replaceAll("@", "@@").split(/\r?\n/).flatMap((line, row) => {
    const letters = [...line];
    const parts = [];
    do parts.push(letters.splice(0, 180).join("")); while (letters.length);
    return parts.map((part, index) => {
      if (index) return `${level + 1} CONC ${part}`;
      return row ? `${level + 1} CONT ${part}` : `${level} ${tag} ${part}`;
    });
  });
}

export function buildGedcom(family, people) {
  const included = new Set(people.map(person => person.id));
  const personRef = new Map(people.map((person, index) => [person.id, `@I${index + 1}@`]));

  // One family per couple, and one for children whose other parent is unknown.
  const couples = people.filter(person => !person.spouseOf).flatMap(person => {
    const children = family.childrenOf(person.id).filter(child => included.has(child.id));
    const known = family.spousesOf(person.id)
      .map(spouse => ({ person, spouse, children: children.filter(child => child.otherParentId === spouse.id) }));
    const others = children.filter(child => !child.otherParentId);
    return others.length ? [...known, { person, spouse: null, children: others }] : known;
  }).map((couple, index) => ({ ...couple, ref: `@F${index + 1}@` }));

  const asPartner = new Map();
  const asChild = new Map();
  for (const { person, spouse, children, ref } of couples) {
    for (const partner of [person, spouse]) if (partner) asPartner.set(partner.id, [...(asPartner.get(partner.id) || []), ref]);
    for (const child of children) asChild.set(child.id, ref);
  }

  const individuals = people.flatMap(person => {
    const lines = [`0 ${personRef.get(person.id)} INDI`, `1 NAME ${gedcomName(person.name)}`];
    if (person.alias) lines.push(`2 NICK ${person.alias}`);
    lines.push(`1 SEX ${person.gender === "male" ? "M" : "F"}`);
    if (person.birthYear) lines.push("1 BIRT", `2 DATE ${person.birthYear}`);
    if (person.deathYear || person.deathDay) {
      lines.push(person.deathYear ? "1 DEAT" : "1 DEAT Y");
      if (person.deathYear) lines.push(`2 DATE ${person.deathYear}`);
      if (person.deathDay) lines.push(`2 NOTE Giỗ ${formatLunar(person)}`);
    }
    if (person.burialPlace) lines.push("1 BURI", ...gedcomText(2, "PLAC", person.burialPlace.replace(/\s+/g, " ")));
    if (asChild.has(person.id)) lines.push(`1 FAMC ${asChild.get(person.id)}`, ...(person.adopted ? ["2 PEDI adopted"] : []));
    for (const ref of asPartner.get(person.id) || []) lines.push(`1 FAMS ${ref}`);
    if (person.notes) lines.push(...gedcomText(1, "NOTE", person.notes));
    return lines;
  });

  const families = couples.flatMap(({ person, spouse, children, ref }) => {
    const [husband, wife] = person.gender === "male" ? [person, spouse] : [spouse, person];
    return [
      `0 ${ref} FAM`,
      ...(husband ? [`1 HUSB ${personRef.get(husband.id)}`] : []),
      ...(wife ? [`1 WIFE ${personRef.get(wife.id)}`] : []),
      ...children.map(child => `1 CHIL ${personRef.get(child.id)}`)
    ];
  });

  return `\uFEFF${[
    "0 HEAD", "1 SOUR GIA_PHA", "1 SUBM @S1@", "1 GEDC", "2 VERS 5.5.1", "2 FORM LINEAGE-LINKED", "1 CHAR UTF-8", "1 LANG Vietnamese",
    "0 @S1@ SUBM", "1 NAME Gia phả họ Nguyễn Văn", ...individuals, ...families, "0 TRLR"
  ].join("\r\n")}\r\n`;
}
