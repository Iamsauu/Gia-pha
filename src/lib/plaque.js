// The outline of a tile: a plaque whose corners are cut inwards. `inset` gives
// the line that runs inside it. Works as an SVG path and on a canvas.
export function plaquePath(width, height, notch, inset = 0) {
  const radius = notch + inset;
  const cut = Math.sqrt(radius ** 2 - inset ** 2); // Where the corner meets the sides.
  const [left, top, right, bottom] = [inset, inset, width - inset, height - inset];
  const corner = (x, y) => `A${radius} ${radius} 0 0 0 ${x} ${y}`;
  return [
    `M${cut} ${top}H${width - cut}`, corner(right, cut),
    `V${height - cut}`, corner(width - cut, bottom),
    `H${cut}`, corner(left, height - cut),
    `V${cut}`, corner(cut, top), "Z"
  ].join("");
}
