// Draws the ornaments in src/motifs: node scripts/draw-motifs.mjs
// The black ones are used as masks, so the page gives them their colour.
import { writeFileSync } from "node:fs";

const round = value => Math.round(value * 10) / 10;
const at = (radius, turn) => {
  const angle = 2 * Math.PI * turn - Math.PI / 2;
  return `${round(radius * Math.cos(angle))} ${round(radius * Math.sin(angle))}`;
};
const times = (count, draw) => Array.from({ length: count }, (_, index) => draw(index / count, index)).join("");
const save = (name, box, content, attributes = "") =>
  writeFileSync(new URL(`../src/motifs/${name}.svg`, import.meta.url),
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${box}" ${attributes}>${content}</svg>\n`);

// Chim Lạc: long beak, crest swept back, wings and tail spread. Flies to the right.
const BIRD = "M60-7 26-13C22-21 12-22 7-15L-16-26 0-8C-10-5-30-4-62-6L-54 1-66 8-56 9-60 18C-38 9-28 6-12 5 0 4 10 1 15-6Z"
  + "M10-8-18-31-37-31-12-2ZM-12 0-36 30-17 30 9-1Z";
const EYE = "M19-15a2.6 2.6 0 1 1-.1 0Z";

// The face of a Đông Sơn bronze drum: a star with 14 rays, then rings.
function drum() {
  const ring = (radius, width = 3) => `<circle r="${radius}" stroke-width="${width}"/>`;
  const star = `M${Array.from({ length: 28 }, (_, index) => at(index % 2 ? 46 : 128, index / 28)).join("L")}Z`;
  const feathers = times(14, turn => {
    const middle = turn + 1 / 28;
    return [[88, .012], [102, .016], [116, .020]].map(([radius, half]) =>
      `M${at(radius + 14, middle - half)}L${at(radius - 8, middle)}L${at(radius + 14, middle + half)}`).join("");
  });
  const teeth = (inner, outer, count) => times(count, turn =>
    `M${at(inner, turn - .5 / count)}L${at(outer, turn)}L${at(inner, turn + .5 / count)}Z`);
  // Circles joined by slanting lines.
  const beads = (radius, size, count) => times(count, turn => {
    const [x, y] = at(radius, turn).split(" ");
    return `<circle cx="${x}" cy="${y}" r="${size}" stroke-width="2.5"/><circle cx="${x}" cy="${y}" r="${size / 3}" fill="#000" stroke="none"/>`
      + `<path stroke-width="2" d="M${at(radius + size, turn + .18 / count)}L${at(radius - size, turn + .82 / count)}"/>`;
  });
  const birds = (radius, scale, count) => times(count, turn => {
    const [x, y] = at(radius, turn).split(" ");
    return `<path stroke="none" fill="#000" transform="translate(${x} ${y})rotate(${round(360 * turn + 180)})scale(${scale})" d="${BIRD}${EYE}"/>`;
  });
  return `<g fill="none" stroke="#000">
<path fill="#000" stroke="none" d="${star}"/><path stroke-width="2.5" d="${feathers}"/>
${ring(140)}${ring(147, 2)}${beads(163, 9, 36)}${ring(179, 2)}${ring(186)}
<path fill="#000" stroke="none" d="${teeth(190, 208, 60)}"/>${ring(213)}
${birds(253, .8, 10)}${ring(293)}
<path fill="#000" stroke="none" d="${teeth(297, 315, 84)}"/>${ring(320, 2)}${beads(337, 10, 60)}${ring(354, 2)}${ring(361)}
${birds(402, .84, 18)}${ring(443)}
<path fill="#000" stroke="none" d="${teeth(447, 468, 110)}"/>${ring(474)}${ring(484, 5)}
</g>`;
}

// A lotus in outline, seen from the side.
function lotus() {
  const petal = (angle, length, width) =>
    `<path transform="rotate(${angle} 0 0)" d="M0 ${-length}C${width} ${-length * .62} ${width} ${-length * .2} 0 0C${-width} ${-length * .2} ${-width} ${-length * .62} 0 ${-length}Z"/>`
    + `<path stroke-width="1.2" transform="rotate(${angle} 0 0)" d="M0 ${-length * .8}V${-length * .3}M${width * .28} ${-length * .62}Q${width * .4} ${-length * .4} ${width * .2} ${-length * .2}M${-width * .28} ${-length * .62}Q${-width * .4} ${-length * .4} ${-width * .2} ${-length * .2}"/>`;
  // Petals behind are hidden by those in front.
  const petals = [[-78, 74, 20], [78, 74, 20], [-52, 80, 24], [52, 80, 24], [-26, 84, 26], [26, 84, 26], [0, 86, 27]];
  return `<defs><mask id="m" maskUnits="userSpaceOnUse" x="-90" y="-95" width="180" height="125"><g fill="#000" stroke="#fff" stroke-width="2.4">${petals.map(each => petal(...each)).join("")}</g>
<path fill="none" stroke="#fff" stroke-width="2.4" stroke-linecap="round" d="M-46 9Q-23 16 0 9T46 9M-70 19Q-35 27 0 19T70 19"/></mask></defs>
<rect x="-90" y="-95" width="180" height="125" mask="url(#m)"/>`;
}

// Always the same "random" numbers, so that a new run changes nothing.
function numbers(seed) {
  return (from, to) => {
    seed = (seed * 16807) % 2147483647;
    return round(from + (to - from) * (seed / 2147483647));
  };
}

// Giấy dó: loose bark fibres in the paper.
function paper() {
  const random = numbers(7);
  return times(64, () => {
    const [x, y, length, bend] = [random(24, 376), random(24, 376), random(-22, 22), random(-12, 12)];
    return `<path stroke="${random(0, 1) > .4 ? "#8a6a3c" : "#b9985f"}" stroke-width="${random(.4, 1.1)}" opacity="${random(.1, .3)}" d="M${x} ${y}q${round(length / 2 + bend)} ${bend} ${length} ${random(-12, 12)}"/>`;
  });
}

// Sơn mài: flecks of gold leaf under the lacquer.
function lacquer() {
  const random = numbers(11);
  return times(46, () => {
    const [x, y, size] = [random(8, 392), random(8, 392), random(.8, 2.6)];
    return `<path fill="#f2b632" opacity="${random(.08, .32)}" d="M${x} ${y}l${size} ${round(-size * .7)} ${round(size * .6)} ${size} ${round(-size)} ${round(size * .5)}z"/>`;
  });
}

save("drum", "-490 -490 980 980", drum());
save("lotus", "-90 -92 180 120", lotus());
save("meander", "0 0 24 12", `<path fill="none" stroke="#000" stroke-width="1.5" d="M0 11.2H21.2V1H5V8H15.5V4.5H9M21.2 11.2H24"/>`);
save("paper", "0 0 400 400", `<g fill="none" stroke-linecap="round">${paper()}</g>`, 'width="400" height="400"');
save("lacquer", "0 0 400 400", lacquer(), 'width="400" height="400"');
