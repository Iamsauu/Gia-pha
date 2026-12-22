// A one-page PDF holding a single JPEG, written by hand to avoid a PDF library.
const A4 = [595.28, 841.89]; // Points.
const MARGIN = 28;
const SMALLEST = 0.4; // Points per layout unit, so names print at 6.4pt or more.

// The smallest standard page, A4 up to A0, on which the names stay readable.
export function pageFor(width, height) {
  let [short, long] = A4;
  for (let step = 0; ; step++) {
    const [pageWidth, pageHeight] = width > height ? [long, short] : [short, long];
    const scale = Math.min((pageWidth - 2 * MARGIN) / width, (pageHeight - 2 * MARGIN) / height, 0.75);
    if (scale >= SMALLEST || step === 4) return { pageWidth, pageHeight, scale };
    [short, long] = [long, short * 2];
  }
}

export function buildPdf(jpeg, pixels, { width, height }) {
  const { pageWidth, pageHeight, scale } = pageFor(width, height);
  const [w, h] = [width * scale, height * scale];
  const number = value => value.toFixed(2);
  const content = `q ${number(w)} 0 0 ${number(h)} ${number((pageWidth - w) / 2)} ${number(pageHeight - MARGIN - h)} cm /Tree Do Q`;
  const encoder = new TextEncoder();
  const parts = [];
  const offsets = [];
  let size = 0;
  const write = part => {
    const bytes = typeof part === "string" ? encoder.encode(part) : part;
    parts.push(bytes);
    size += bytes.length;
  };
  const object = (...body) => {
    offsets.push(size);
    write(`${offsets.length} 0 obj\n`);
    body.forEach(write);
    write("\nendobj\n");
  };

  write("%PDF-1.4\n");
  object("<< /Type /Catalog /Pages 2 0 R >>");
  object("<< /Type /Pages /Kids [3 0 R] /Count 1 >>");
  object(`<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${number(pageWidth)} ${number(pageHeight)}] `
    + "/Resources << /XObject << /Tree 4 0 R >> >> /Contents 5 0 R >>");
  object(`<< /Type /XObject /Subtype /Image /Width ${pixels.width} /Height ${pixels.height} /ColorSpace /DeviceRGB `
    + `/BitsPerComponent 8 /Filter /DCTDecode /Length ${jpeg.length} >>\nstream\n`, jpeg, "\nendstream");
  object(`<< /Length ${content.length} >>\nstream\n${content}\nendstream`);
  const start = size;
  write(`xref\n0 ${offsets.length + 1}\n0000000000 65535 f \n`
    + offsets.map(offset => `${String(offset).padStart(10, "0")} 00000 n \n`).join("")
    + `trailer\n<< /Size ${offsets.length + 1} /Root 1 0 R >>\nstartxref\n${start}\n%%EOF\n`);
  return new Blob(parts, { type: "application/pdf" });
}
