// Places a person and all their descendants on one page, everyone visible.
import { spouseWord } from "../lib/family.js";

export const BOX = { width: 196, padX: 13, padY: 7, nameLine: 21, detailLine: 17 };
const GAP_X = 28;
const GAP_Y = 6;
const FAMILY_GAP = 10; // Extra space around someone who has children.
const PAGE_RATIO = Math.SQRT2; // A4, A3, A2…

// `measure(text, kind)` gives the width of a text, kind being "name" or "detail".
// `linesFor(person)` gives extra lines to write under the name.
export function layoutExport(family, rootId, measure, linesFor = () => []) {
  const root = family.get(rootId);
  const generation = family.generationOf(rootId);
  const branches = family.childrenOf(rootId).map(child => block(family, child, generation + 1, measure, linesFor));
  const own = box(family, root, generation, measure, linesFor);
  const options = [joinChildren(own, branches), ...columnCounts(branches).map(columns => stack(own, columns))];
  // The layout that can be printed largest on a standard page.
  return options.reduce((best, option) => (printScale(option) > printScale(best) ? option : best));
}

function printScale({ width, height }) {
  const [long, short] = [Math.max(width, height), Math.min(width, height)];
  return Math.min(PAGE_RATIO / long, 1 / short);
}

function box(family, person, generation, measure, linesFor) {
  const room = BOX.width - 2 * BOX.padX;
  const names = wrap(person.name, room, text => measure(text, "name"));
  const word = spouseWord(person);
  const spouses = family.spousesOf(person.id)
    .map(({ name }) => (name.toLowerCase().startsWith(word) ? name : `${word} ${name}`));
  const details = [...linesFor(person), ...spouses].flatMap(text => wrap(text, room, line => measure(line, "detail")));
  const height = 2 * BOX.padY + names.length * BOX.nameLine + details.length * BOX.detailLine;
  return { id: person.id, x: 0, y: 0, width: BOX.width, height, generation, names, details };
}

function wrap(text, room, measure) {
  const lines = [];
  for (const word of text.split(/\s+/)) {
    const longer = lines.length ? `${lines.at(-1)} ${word}` : word;
    if (lines.length && measure(longer) <= room) lines[lines.length - 1] = longer;
    else lines.push(word);
  }
  return lines;
}

// A person on the left, their descendants to the right.
function block(family, person, generation, measure, linesFor) {
  const children = family.childrenOf(person.id).map(child => block(family, child, generation + 1, measure, linesFor));
  return joinChildren(box(family, person, generation, measure, linesFor), children);
}

function joinChildren(own, children) {
  if (!children.length) return { boxes: [own], wires: [], width: own.width, height: own.height, middle: own.height / 2 };
  const { placed, height } = pile(children);
  const middles = placed.map(child => child.y + child.middle);
  const center = (middles[0] + middles.at(-1)) / 2;
  const top = Math.max(0, own.height / 2 - center); // Room for a parent taller than the children.
  const middle = center + top;
  const left = own.width + GAP_X;
  const spine = own.width + GAP_X / 2;
  const ends = [middle, ...middles.map(value => value + top)];
  return {
    boxes: [{ ...own, y: middle - own.height / 2 }, ...placed.flatMap(child => moveAll(child.boxes, left, child.y + top))],
    wires: [
      [own.width, middle, spine, middle],
      [spine, Math.min(...ends), spine, Math.max(...ends)],
      ...middles.map(value => [spine, value + top, left, value + top]),
      ...placed.flatMap(child => moveWires(child.wires, left, child.y + top))
    ],
    width: left + Math.max(...placed.map(child => child.width)),
    height: Math.max(height + top, middle + own.height / 2),
    middle
  };
}

// Puts blocks under each other, with more space around families.
function pile(blocks) {
  let y = 0;
  const placed = blocks.map((item, index) => {
    if (index) y += GAP_Y + (item.boxes.length > 1 || blocks[index - 1].boxes.length > 1 ? FAMILY_GAP : 0);
    const result = { ...item, y };
    y += item.height;
    return result;
  });
  return { placed, height: y };
}

// The person on top, with the branches below in newspaper columns.
function stack(own, columns) {
  const busY = own.height + GAP_X / 2;
  const top = own.height + GAP_X;
  const boxes = [own];
  const wires = [];
  let x = GAP_X;
  let bottom = 0;
  let lastSpine = 0;
  for (const column of columns) {
    const { placed, height } = pile(column);
    const spine = x - GAP_X / 2;
    for (const branch of placed) {
      const middle = top + branch.y + branch.middle;
      boxes.push(...moveAll(branch.boxes, x, top + branch.y));
      wires.push([spine, middle, x, middle], ...moveWires(branch.wires, x, top + branch.y));
    }
    wires.push([spine, busY, spine, top + placed.at(-1).y + placed.at(-1).middle]);
    lastSpine = spine;
    bottom = Math.max(bottom, top + height);
    x += Math.max(...column.map(branch => branch.width)) + 2 * GAP_X;
  }
  wires.push([GAP_X / 2, own.height, GAP_X / 2, busY], [GAP_X / 2, busY, lastSpine, busY]);
  return { boxes, wires, width: Math.max(own.width, x - 2 * GAP_X), height: bottom };
}

// The even ways to split the branches, in order, over one or more columns.
function columnCounts(branches) {
  const heights = branches.map(branch => branch.height);
  const limits = new Set();
  heights.forEach((_, from) => heights.slice(from).reduce((sum, height) => {
    limits.add(sum + height);
    return sum + height;
  }, 0));
  const tallest = Math.max(...heights);
  return [...limits].filter(limit => limit >= tallest).map(limit => {
    const columns = [];
    let used = Infinity;
    for (const branch of branches) {
      if (used + branch.height > limit) {
        columns.push([]);
        used = 0;
      }
      columns.at(-1).push(branch);
      used += branch.height;
    }
    return columns;
  });
}

const moveAll = (boxes, dx, dy) => boxes.map(item => ({ ...item, x: item.x + dx, y: item.y + dy }));
const moveWires = (wires, dx, dy) => wires.map(([x1, y1, x2, y2]) => [x1 + dx, y1 + dy, x2 + dx, y2 + dy]);
