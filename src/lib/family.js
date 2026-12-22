// Read-only view of the members: lookups, tree layout and forms of address.
export const ROOT_ID = "root_ancestor";

export const normalize = text => text.normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/đ/gi, "d").toLowerCase();

const byOrder = (a, b) => a.order - b.order || a.name.localeCompare(b.name, "vi");

function groupBy(members, key) {
  const groups = new Map();
  for (const member of members) {
    if (!member[key]) continue;
    if (!groups.has(member[key])) groups.set(member[key], []);
    groups.get(member[key]).push(member);
  }
  for (const group of groups.values()) group.sort(byOrder);
  return groups;
}

export const spouseWord = person => (person.gender === "male" ? "vợ" : "chồng");

// Leaves out people whose parent or spouse was deleted elsewhere at the same
// moment, because they have no place on the tree.
function connected(everyone) {
  const byId = new Map(everyone.map(member => [member.id, member]));
  const checked = new Map([[ROOT_ID, byId.has(ROOT_ID)]]);
  const reaches = id => {
    if (!checked.has(id)) {
      checked.set(id, false); // Also ends a loop.
      const member = byId.get(id);
      if (member) checked.set(id, reaches(member.spouseOf || member.parentId));
    }
    return checked.get(id);
  };
  return everyone.filter(member => reaches(member.id));
}

export function createFamily(everyone) {
  const members = connected(everyone);
  const byId = new Map(members.map(member => [member.id, member]));
  const children = groupBy(members, "parentId");
  const spouses = groupBy(members, "spouseOf");
  const childrenByOther = groupBy(members, "otherParentId");
  const counts = new Map();

  const get = id => byId.get(id);
  const childrenOf = id => children.get(id) || [];
  const spousesOf = id => spouses.get(id) || [];

  // From the ancestor down to the person.
  function pathTo(id) {
    const path = [];
    for (let person = get(id); person; person = get(person.parentId)) path.unshift(person);
    return path;
  }
  const generationOf = id => pathTo(id).length;

  // Is this person rootId or one of their descendants?
  const isWithin = (id, rootId) => pathTo(id).some(person => person.id === rootId);

  function countDescendants(id) {
    if (!counts.has(id)) {
      counts.set(id, childrenOf(id).reduce((sum, child) => sum + 1 + countDescendants(child.id), 0));
    }
    return counts.get(id);
  }

  const birthPlace = person => childrenOf(person.parentId).findIndex(child => child.id === person.id) + 1;

  function spouseText(person) {
    const names = spousesOf(person.id).map(spouse => spouse.name).join(", ");
    const word = spouseWord(person);
    if (!names) return "";
    return names.toLowerCase().startsWith(word) ? names : `${word} ${names}`;
  }

  // Someone who married in is found on the tree through their husband or wife.
  function describe(person) {
    const relative = get(person.spouseOf || person.id);
    const generation = `Đời ${generationOf(relative.id)}`;
    if (person.spouseOf) return `${generation} · ${spouseWord(relative)} ${relative.name}`;
    return person.parentId ? `${generation} · con ${get(person.parentId).name}` : generation;
  }

  // Best matches first: the given name, then the start of any word, then any
  // letters. Accents count when they were typed, so "tự" puts Tự before Tư.
  function search(query) {
    const typed = query.trim().toLowerCase().normalize("NFC");
    const words = normalize(typed).split(/\s+/).filter(Boolean);
    if (!words.length) return [];
    const hasAccents = normalize(typed) !== typed;
    const rank = person => {
      const names = `${person.name} ${person.alias || ""}`.toLowerCase().normalize("NFC");
      const parts = normalize(names).split(/[\s;,]+/);
      if (!words.every(word => normalize(names).includes(word))) return null;
      let score = 2;
      if (words.every(word => parts.some(part => part.startsWith(word)))) score = 1;
      if (` ${normalize(person.name)}`.endsWith(` ${words.join(" ")}`)) score = 0;
      return score + (hasAccents && !` ${names} `.includes(` ${typed} `) ? 3 : 0);
    };
    return members
      .map(person => ({ person, score: rank(person) }))
      .filter(({ score }) => score !== null)
      .sort((a, b) => a.score - b.score)
      .map(({ person }) => ({ id: person.id, name: person.name, where: describe(person), treeId: person.spouseOf || person.id }));
  }

  // Children grouped by their other parent when there is more than one spouse.
  function childGroups(person) {
    const kids = childrenOf(person.id);
    const partners = spousesOf(person.id);
    if (!kids.length) return [];
    if (partners.length < 2) return [{ title: `${kids.length} con`, children: kids }];
    const groups = partners.map(partner => {
      const own = kids.filter(child => child.otherParentId === partner.id);
      return { title: `${own.length} con với ${partner.name}`, children: own };
    });
    const unknown = kids.filter(child => !child.otherParentId);
    groups.push({ title: `${unknown.length} con, chưa rõ ${person.gender === "male" ? "mẹ" : "cha"}`, children: unknown });
    return groups.filter(group => group.children.length);
  }

  // A person and all their descendants, each followed by their spouses.
  const withSpouses = id => [get(id), ...spousesOf(id), ...childrenOf(id).flatMap(child => withSpouses(child.id))];

  // Everyone born into the family, oldest generation first.
  const byGeneration = get(ROOT_ID) ? [get(ROOT_ID)] : [];
  for (const person of byGeneration) byGeneration.push(...childrenOf(person.id));

  // These branches in the order of the tree, without those inside another one.
  const topmost = ids => byGeneration.map(person => person.id)
    .filter(id => ids.includes(id) && !ids.some(other => other !== id && isWithin(id, other)));

  const siblingsOf = person => childrenOf(person.parentId).filter(child => child.id !== person.id);

  // Why a person cannot be deleted; empty when they can.
  function deleteBlockers(person) {
    const kids = childrenOf(person.id).length;
    const partners = spousesOf(person.id).length;
    const stepchildren = (childrenByOther.get(person.id) || []).length;
    return [
      kids && `${kids} con`,
      partners && `${partners} ${spouseWord(person)}`,
      stepchildren && `${stepchildren} con ghi người này là ${person.gender === "male" ? "cha" : "mẹ"}`
    ].filter(Boolean);
  }

  return {
    members, byGeneration, topmost, get, childrenOf, spousesOf, pathTo, generationOf, isWithin, withSpouses, siblingsOf, countDescendants, birthPlace,
    spouseText, describe, search, childGroups, deleteBlockers,
    generations: Math.max(0, ...members.filter(member => !member.spouseOf).map(member => generationOf(member.id)))
  };
}

// What the first person is called by the second, and how they are related.
export function findRelation(family, firstId, secondId) {
  const firstPath = family.pathTo(firstId);
  const secondPath = family.pathTo(secondId);
  let shared = 0;
  while (firstPath[shared] && firstPath[shared].id === secondPath[shared]?.id) shared++;
  const first = firstPath.at(-1);
  const second = secondPath.at(-1);
  const firstLine = firstPath.slice(shared);
  const secondLine = secondPath.slice(shared);
  return {
    term: relationTerm(family, first, second, firstLine, secondLine, secondPath),
    ancestor: firstPath[shared - 1],
    firstLine,
    secondLine
  };
}

function relationTerm(family, first, second, firstLine, secondLine, secondPath) {
  const male = first.gender === "male";
  const up = secondLine.length - firstLine.length; // Generations above the second person.
  const throughMother = secondPath.length > 1 && secondPath.at(-2).gender === "female";

  if (!firstLine.length) {
    if (up === 1) return male ? "cha" : "mẹ";
    if (up === 2) return `${male ? "ông" : "bà"} ${throughMother ? "ngoại" : "nội"}`;
    return up === 3 ? "cụ" : "kỵ";
  }
  if (!secondLine.length) return ["con", "cháu", "chắt"][firstLine.length - 1] || "chút";

  const close = firstLine.length === 1; // Shares a parent with the second person or their ancestor.
  const senior = family.birthPlace(firstLine[0]) < family.birthPlace(secondLine[0]);
  if (up === 0) {
    const word = senior ? (male ? "anh" : "chị") : "em";
    if (!close) return `${word} họ`;
    const half = first.otherParentId && second.otherParentId && first.otherParentId !== second.otherParentId;
    if (!half) return `${word} ruột`;
    return `${word} ${family.get(first.parentId).gender === "male" ? "cùng cha khác mẹ" : "cùng mẹ khác cha"}`;
  }
  if (up === 1) {
    let word = male ? (senior ? "bác" : "chú") : "cô";
    if (throughMother) word = male ? "cậu" : "dì";
    return `${word} ${close ? "ruột" : "họ"}`;
  }
  if (up === 2) return `${male ? "ông" : "bà"}${close ? "" : " họ"}`;
  if (up > 2) return "cụ họ";
  if (up === -1) return secondLine.length === 1 ? "cháu ruột" : "cháu họ";
  return up === -2 ? "cháu họ" : "chắt họ";
}
