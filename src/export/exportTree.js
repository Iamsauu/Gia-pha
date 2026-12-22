// Draws the tree on a canvas and saves it as PNG or PDF.
import { normalize, ROOT_ID } from "../lib/family.js";
import { nodeLines } from "../lib/nodeLines.js";
import { formatSolar } from "../lib/lunar.js";
import { plaquePath } from "../lib/plaque.js";
import { saveFile } from "../lib/saveFile.js";
import { BOX, layoutExport } from "./layout.js";
import { buildPdf } from "./pdf.js";

const FONTS = {
  title: '600 34px "Spectral"', name: '600 16px "Spectral"',
  detail: '400 13px "Be Vietnam Pro"', note: '400 15px "Be Vietnam Pro"'
};
const PAGE_EDGE = 40;
const TITLE_SPACE = 104;
const MAX_SCALE = 3;
const MAX_SIDE = 16000;
const BETWEEN = 40; // Between branches in one picture.
const CANVAS_AREAS = [40e6, 16e6, 6e6]; // Phones refuse large canvases, so smaller ones follow.

// A PDF gets one page for each branch; a picture shows them under each other.
export async function exportTree(family, rootIds, format, options) {
  const context = document.createElement("canvas").getContext("2d");
  await loadFonts(family.members.map(member => `${member.name} ${member.alias || ""}`).join(" "));
  const measure = (text, kind) => {
    context.font = FONTS[kind];
    return context.measureText(text).width;
  };
  const parts = rootIds.map(rootId => {
    const tree = layoutExport(family, rootId, measure, person => nodeLines(person, options));
    const heading = headingFor(family, rootId);
    const legend = [...new Set(tree.boxes.map(item => item.generation))].sort((a, b) => a - b);
    const size = {
      width: Math.ceil(Math.max(tree.width, measure(heading.title, "title"), measure(heading.note, "note"), legend.length * 74)) + 2 * PAGE_EDGE,
      height: Math.ceil(tree.height) + TITLE_SPACE + legendSpace(legend) + 2 * PAGE_EDGE
    };
    return { tree, heading, legend, size };
  });
  const colors = lightColors();
  const file = format === "pdf" ? await makePdf(parts, colors) : await makePicture(parts, colors);
  saveFile(file, `${fileName(family, rootIds)}.${format}`);
}

async function makePdf(parts, colors) {
  const pages = [];
  for (const part of parts) { // One at a time, to spare the memory of phones.
    const { blob, pixels } = await paint(part.size, "image/jpeg", context => draw(context, part, colors));
    pages.push({ jpeg: new Uint8Array(await blob.arrayBuffer()), pixels, size: part.size });
  }
  return buildPdf(pages);
}

async function makePicture(parts, colors) {
  const width = Math.max(...parts.map(part => part.size.width));
  const height = parts.reduce((sum, part) => sum + part.size.height, (parts.length - 1) * BETWEEN);
  const { blob } = await paint({ width, height }, "image/png", context => {
    context.fillStyle = colors.page;
    context.fillRect(0, 0, width, height);
    let top = 0;
    for (const part of parts) {
      context.save();
      context.translate(0, top);
      draw(context, { ...part, size: { width, height: part.size.height } }, colors);
      context.restore();
      top += part.size.height + BETWEEN;
    }
  });
  return blob;
}

export function fileName(family, rootIds) {
  if (rootIds.length > 1) return `gia-pha-${rootIds.length}-nhanh`;
  const [rootId] = rootIds;
  return `gia-pha-${rootId === ROOT_ID ? "toan-bo" : normalize(family.get(rootId).name).replace(/[^a-z0-9]+/g, "-")}`;
}

const legendSpace = legend => (legend.length > 1 ? 40 : 0);

// Loads the letters that are needed, Vietnamese ones included, before drawing.
async function loadFonts(text) {
  await Promise.all(Object.values(FONTS).map(font => document.fonts.load(font, `${text} Gia phả họ sinh mất – 0123456789`)));
}

function headingFor(family, rootId) {
  const now = new Date();
  const date = formatSolar({ day: now.getDate(), month: now.getMonth() + 1, year: now.getFullYear() });
  const people = family.countDescendants(rootId) + 1;
  if (rootId === ROOT_ID) {
    return { title: "Gia phả họ Nguyễn Văn", note: `Trưởng chi · ${people} người qua ${family.generations} đời · ${date}` };
  }
  return {
    title: `Nhánh ${family.get(rootId).name}`,
    note: `Gia phả họ Nguyễn Văn · đời ${family.generationOf(rootId)} · ${people} người · ${date}`
  };
}

// Exports are for paper, so they use the light colours in both themes.
function lightColors() {
  const sample = document.createElement("div");
  sample.dataset.theme = "light";
  document.body.append(sample);
  const style = getComputedStyle(sample);
  const color = name => style.getPropertyValue(`--${name}`).trim();
  const colors = Object.fromEntries(["page", "ink", "soft", "wire", "line", "ochre"].map(name => [name, color(name)]));
  colors.page = "#ffffff"; // The paper itself.
  const shades = [1, 2, 3, 4, 5].map(generation => ({
    box: color(`gen-${generation}`), text: color(generation < 3 ? "on-early" : "on-late")
  }));
  sample.remove();
  const shade = generation => shades[Math.min(generation, 5) - 1];
  return { ...colors, box: generation => shade(generation).box, text: generation => shade(generation).text };
}

// Paints at the sharpest size the browser accepts.
async function paint(size, type, drawOn) {
  for (const area of CANVAS_AREAS) {
    const scale = Math.min(MAX_SCALE, Math.sqrt(area / (size.width * size.height)), MAX_SIDE / Math.max(size.width, size.height));
    const canvas = document.createElement("canvas");
    canvas.width = Math.floor(size.width * scale);
    canvas.height = Math.floor(size.height * scale);
    const context = canvas.getContext("2d");
    if (context) {
      context.scale(scale, scale);
      drawOn(context);
      // A canvas that is too large stays empty without an error.
      const filled = context.getImageData(canvas.width - 1, canvas.height - 1, 1, 1).data[3] === 255;
      const blob = filled && await new Promise(resolve => canvas.toBlob(resolve, type, 0.92));
      const pixels = { width: canvas.width, height: canvas.height };
      canvas.width = canvas.height = 0; // Frees the memory at once.
      if (blob) return { blob, pixels };
    }
  }
  throw new Error("The browser could not draw the tree.");
}

function draw(context, { tree, heading, legend, size }, colors) {
  context.fillStyle = colors.page;
  context.fillRect(0, 0, size.width, size.height);
  context.textBaseline = "middle";
  const write = (text, x, y, font, color) => {
    context.font = font;
    context.fillStyle = color;
    context.fillText(text, x, y);
  };

  write(heading.title, PAGE_EDGE, PAGE_EDGE + 20, FONTS.title, colors.ink);
  write(heading.note, PAGE_EDGE, PAGE_EDGE + 54, FONTS.note, colors.soft);
  context.fillStyle = colors.ochre;
  context.fillRect(PAGE_EDGE, PAGE_EDGE + 76, size.width - 2 * PAGE_EDGE, 3);
  if (legendSpace(legend)) {
    legend.forEach((generation, index) => {
      const x = PAGE_EDGE + index * 74;
      roundedBox(context, x, PAGE_EDGE + 100, 64, 26, colors.box(generation), colors.line);
      write(`Đời ${generation}`, x + 14, PAGE_EDGE + 113, FONTS.detail, colors.text(generation));
    });
  }

  context.translate(PAGE_EDGE, PAGE_EDGE + TITLE_SPACE + legendSpace(legend));
  context.strokeStyle = colors.wire;
  context.lineWidth = 2;
  context.lineCap = "square";
  context.beginPath();
  for (const [x1, y1, x2, y2] of tree.wires) {
    context.moveTo(x1, y1);
    context.lineTo(x2, y2);
  }
  context.stroke();
  context.textAlign = "center";
  for (const item of tree.boxes) {
    const color = colors.text(item.generation);
    plaque(context, item, colors.box(item.generation), colors.wire, color);
    let y = item.y + BOX.padY;
    for (const text of item.names) {
      write(text, item.x + item.width / 2, y + BOX.nameLine / 2, FONTS.name, color);
      y += BOX.nameLine;
    }
    for (const text of item.details) {
      write(text, item.x + item.width / 2, y + BOX.detailLine / 2, FONTS.detail, color);
      y += BOX.detailLine;
    }
  }
}

function roundedBox(context, x, y, width, height, fill, line) {
  context.beginPath();
  context.roundRect(x, y, width, height, 6);
  context.fillStyle = fill;
  context.fill();
  context.save();
  context.strokeStyle = line; // Keeps the palest shade visible on paper.
  context.lineWidth = 1;
  context.stroke();
  context.restore();
}

// The same shape as on the screen.
function plaque(context, { x, y, width, height }, fill, edge, frame) {
  context.save();
  context.translate(x, y);
  const outline = new Path2D(plaquePath(width, height, 6));
  context.fillStyle = fill;
  context.fill(outline);
  context.lineWidth = 1;
  context.strokeStyle = edge; // Keeps the palest shade visible on paper.
  context.stroke(outline);
  context.globalAlpha = 0.35;
  context.strokeStyle = frame;
  context.stroke(new Path2D(plaquePath(width, height, 6, 3)));
  context.restore();
}
