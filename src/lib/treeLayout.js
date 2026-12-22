// Places the open part of the tree, for wide screens. Sideways, each generation
// is a column; downwards, each generation is a row.
import { ROOT_ID } from "./family.js";

export const TILE = { width: 264, height: 78, line: 27, tools: 45 };
const GAP = 12; // Between brothers and sisters.
const FAMILY_GAP = 32; // Between the children of different parents.
const STEP = 56; // Between generations.
const BAR = 18; // From the line that joins the children to their tiles.
export const INDENT = 40; // Of children listed under their parent.

// `isOpen(id)` says whose children are shown. The selected person must be
// rootId or one of their descendants, with everyone in between open.
export function layoutTree(family, { rootId = ROOT_ID, selectedId, isOpen, vertical = false, editing = false, heightOf = () => TILE.height }) {
  const path = new Set(family.pathTo(selectedId).map(person => person.id));
  const generation = family.generationOf(rootId);
  const { width } = TILE;
  const everyone = [];

  function build(person, level) {
    const selected = person.id === selectedId;
    const kids = family.childrenOf(person.id);
    const open = isOpen(person.id);
    const tile = heightOf(person);
    const node = {
      person, level, selected, tile, onPath: path.has(person.id), generation: generation + level,
      height: tile + (selected && editing ? TILE.tools : 0)
    };
    everyone.push(node);
    node.kids = open ? kids.map(kid => build(kid, level + 1)) : [];
    if (selected && editing && (open || !kids.length)) {
      const add = { isAdd: true, level: level + 1, tile: TILE.height, height: TILE.height, kids: [] };
      everyone.push(add);
      node.kids.push(add);
    }
    // Downwards, children without children of their own are listed under their
    // parent, which keeps the tree narrow.
    node.listed = vertical && kids.every(kid => !family.childrenOf(kid.id).length);
    return node;
  }
  const root = build(family.get(rootId), 0);

  // Across the generations: `at` is where a tile starts, first counted from its parent.
  const levels = Math.max(...everyone.map(node => node.level)) + 1;
  const size = node => (vertical ? width : node.height);
  const middle = node => (vertical ? width : node.tile) / 2;
  arrange(root, { levels, size, middle });
  root.at = 0;
  const settle = node => node.kids.forEach(kid => {
    kid.at += node.at;
    settle(kid);
  });
  settle(root);
  const start = Math.min(...everyone.map(node => node.at));

  // Along the generations.
  if (vertical) {
    const listed = new Set();
    const list = node => node.kids.forEach(kid => {
      listed.add(kid);
      list(kid);
    });
    everyone.forEach(node => node.listed && list(node));
    const rows = [0];
    for (let level = 0; level < levels; level++) {
      const heights = everyone.filter(node => node.level === level && !listed.has(node)).map(node => node.height);
      rows.push(rows[level] + Math.max(TILE.height, ...heights) + STEP);
    }
    const placeList = (node, top) => node.kids.reduce((y, kid) => {
      kid.y = y;
      return placeList(kid, y + kid.height + GAP);
    }, top);
    for (const node of everyone) {
      node.x = node.at - start;
      if (!listed.has(node)) node.y = rows[node.level];
    }
    for (const node of everyone) if (node.listed && !listed.has(node)) placeList(node, rows[node.level + 1]);
  } else {
    for (const node of everyone) {
      node.x = node.level * (width + STEP);
      node.y = node.at - start;
    }
  }

  const nodes = everyone.filter(node => !node.isAdd);
  const heads = [];
  for (const node of nodes) {
    const head = heads[node.level] ||= { generation: node.generation, count: 0, x: node.x, y: node.y };
    head.count++;
    head.y = Math.min(head.y, node.y);
  }
  return {
    nodes, heads,
    add: everyone.find(node => node.isAdd) || null,
    lines: everyone.flatMap(node => connect(node, vertical)).sort((a, b) => a.onPath - b.onPath),
    width: Math.max(...everyone.map(node => node.x + width)),
    height: Math.max(...everyone.map(node => node.y + node.height))
  };
}

// Puts the children as close together as their open branches allow, with the
// parent in the middle. Returns the space taken at each level, as [from, to].
function arrange(node, options) {
  const { levels, size, middle } = options;
  const space = [];
  space[node.level] = [0, size(node)];
  if (!node.kids.length) return space;

  if (node.listed) {
    let deepest = 0;
    const indent = (person, depth) => person.kids.forEach(kid => {
      kid.at = INDENT;
      deepest = Math.max(deepest, depth);
      indent(kid, depth + 1);
    });
    indent(node, 1);
    // A list can be longer than any number of generations.
    for (let level = node.level + 1; level < levels; level++) space[level] = [0, TILE.width + deepest * INDENT];
    return space;
  }

  const taken = [];
  for (const kid of node.kids) {
    const own = arrange(kid, options);
    kid.at = Math.max(0, ...own.flatMap(([from], level) =>
      (taken[level] ? taken[level][1] + (level === kid.level ? GAP : FAMILY_GAP) - from : 0)));
    own.forEach(([from, to], level) => {
      const [first, last] = taken[level] || [Infinity, -Infinity];
      taken[level] = [Math.min(first, kid.at + from), Math.max(last, kid.at + to)];
    });
  }
  const [first, last] = [node.kids[0], node.kids.at(-1)];
  const shift = middle(node) - (first.at + middle(first) + last.at + middle(last)) / 2;
  for (const kid of node.kids) kid.at += shift;
  taken.forEach(([from, to], level) => { space[level] = [from + shift, to + shift]; });
  return space;
}

const line = (x1, y1, x2, y2, onPath) => ({
  x: Math.min(x1, x2) - 1, y: Math.min(y1, y2) - 1, width: Math.abs(x1 - x2) + 2, height: Math.abs(y1 - y2) + 2, onPath: Boolean(onPath)
});

// From a parent to the shown children.
function connect(node, vertical) {
  const { width } = TILE;
  const { kids } = node;
  if (!kids.length) return [];
  const chosen = kids.find(kid => kid.onPath);

  if (node.listed) {
    const x = node.x + INDENT / 2;
    const y = node.y + node.height;
    const middle = kid => kid.y + kid.tile / 2;
    return [
      line(x, y, x, middle(kids.at(-1)), false),
      ...kids.map(kid => line(x, middle(kid), kid.x, middle(kid), kid.onPath)),
      ...(chosen ? [line(x, y, x, middle(chosen), true)] : [])
    ];
  }

  if (vertical) {
    const from = node.x + width / 2;
    const bar = kids[0].y - BAR;
    const middle = kid => kid.x + width / 2;
    const ends = [from, ...kids.map(middle)];
    return [
      line(from, node.y + node.height, from, bar, node.onPath),
      line(Math.min(...ends), bar, Math.max(...ends), bar, false),
      ...kids.map(kid => line(middle(kid), bar, middle(kid), kid.y, kid.onPath)),
      ...(chosen ? [line(from, bar, middle(chosen), bar, true)] : [])
    ];
  }

  const from = node.y + node.tile / 2;
  const bar = kids[0].x - BAR;
  const middle = kid => kid.y + kid.tile / 2;
  const ends = [from, ...kids.map(middle)];
  return [
    line(node.x + width, from, bar, from, node.onPath),
    line(bar, Math.min(...ends), bar, Math.max(...ends), false),
    ...kids.map(kid => line(bar, middle(kid), kid.x, middle(kid), kid.onPath)),
    ...(chosen ? [line(bar, from, bar, middle(chosen), true)] : [])
  ];
}
