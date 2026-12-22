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
    members, get, childrenOf, spousesOf, pathTo, generationOf, isWithin, withSpouses, siblingsOf, countDescendants, birthPlace,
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

export const TILE = { width: 176, height: 52, line: 18, gapX: 32, gapY: 8, tools: 45 };

// Places the open branch: one column per generation, each column centred on
// the selected person of the column before it. The first column holds rootId,
// who must be the selected person or one of their ancestors.
export function layoutBranch(family, selectedId, { editing = false, rootId = ROOT_ID, heightOf = () => TILE.height } = {}) {
  const { width, height, gapX, gapY, tools } = TILE;
  const fullPath = family.pathTo(selectedId);
  const above = fullPath.findIndex(person => person.id === rootId); // Generations left out.
  const path = fullPath.slice(above);
  const levels = [[path[0]], ...path.map(person => family.childrenOf(person.id))];
  const columns = [];
  const nodes = [];
  const lines = [];
  // The first person sits halfway down the second column.
  const columnHeight = people => people.reduce((sum, person) => sum + heightOf(person) + gapY, -gapY);
  const rootTop = Math.max(0, Math.round((columnHeight(levels[1]) - heightOf(path[0])) / 2));
  let anchor = 0;
  let bottom = 0;
  let add = null;

  levels.forEach((people, column) => {
    const x = column * (width + gapX);
    const isLast = column === path.length - 1;
    const isNext = column === path.length;
    if (!people.length) {
      if (editing) add = { x, y: Math.max(0, anchor - height / 2) };
      return;
    }
    const total = columnHeight(people) + (editing && isLast ? tools : 0);
    let y = column ? Math.max(0, Math.round(anchor - total / 2)) : rootTop;
    const middles = [];
    let nextAnchor = anchor;
    for (const person of people) {
      const onPath = person.id === path[column]?.id;
      const selected = onPath && isLast;
      const ownHeight = heightOf(person);
      const boxHeight = ownHeight + (selected && editing ? tools : 0);
      nodes.push({ person, x, y, height: boxHeight, generation: above + column + 1, onPath, selected });
      middles.push({ y: y + ownHeight / 2, onPath });
      if (onPath) nextAnchor = y + ownHeight / 2;
      y += boxHeight + gapY;
    }
    columns.push({ x, generation: above + column + 1, count: people.length });
    if (column) lines.push(...connect(x, anchor, middles));
    if (isNext && editing) add = { x, y };
    anchor = nextAnchor;
    bottom = Math.max(bottom, y);
  });

  const columnCount = Math.max(columns.length, add ? add.x / (width + gapX) + 1 : 0);
  return {
    columns, nodes, lines, add,
    width: columnCount * (width + gapX) - gapX,
    height: Math.max(bottom, add ? add.y + height + gapY : 0)
  };
}

function connect(x, from, middles) {
  const half = TILE.gapX / 2;
  const spine = x - half;
  const ends = [from, ...middles.map(middle => middle.y)];
  const vertical = (a, b, onPath) => ({ x: spine, y: Math.min(a, b) - 1, width: 2, height: Math.abs(a - b) + 2, onPath });
  const lines = [
    vertical(Math.min(...ends), Math.max(...ends), false),
    { x: x - TILE.gapX, y: from - 1, width: half, height: 2, onPath: true },
    ...middles.map(middle => ({ x: spine, y: middle.y - 1, width: half, height: 2, onPath: middle.onPath }))
  ];
  const chosen = middles.find(middle => middle.onPath);
  if (chosen) lines.push(vertical(from, chosen.y, true));
  return lines;
}
