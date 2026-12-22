import { useCallback, useEffect, useLayoutEffect, useRef } from "react";
import { TILE } from "../lib/treeLayout.js";

export const ZOOM_STEPS = [.4, .5, .6, .75, .9, 1, 1.25, 1.5, 2];
const BEAD = 28; // How far the button for the children sticks out.
const limit = zoom => Math.min(ZOOM_STEPS.at(-1), Math.max(ZOOM_STEPS[0], zoom));

// Scrolling and zooming of the tree on wide screens.
// Opening a branch moves the others. The pressed or selected tile stays where
// it was on screen, then the children just opened come into view. Zooming
// keeps the point under the pointer, or the middle, in place.
export function useTreeView(tree, { selectedId, rootId, settings, zoom, onZoom }) {
  const { vertical } = settings;
  const scroller = useRef(null);
  const canvas = useRef(null);
  const pressed = useRef(null);
  const held = useRef(null); // While zooming: a point of the tree and its place in the scroller.
  const latest = useRef(zoom); // Pinching sends new sizes faster than they are drawn.
  const last = useRef({});

  useLayoutEffect(() => {
    const before = last.current;
    const places = new Map(tree.nodes.map(node => [node.person.id, node]));
    const id = places.has(pressed.current) ? pressed.current : selectedId;
    const changed = pressed.current || before.selectedId !== selectedId || before.rootId !== rootId || before.settings !== settings;
    pressed.current = null;
    last.current = { selectedId, rootId, settings, places, zoom };
    latest.current = zoom;

    const box = scroller.current;
    const { offsetLeft, offsetTop } = canvas.current;
    if (before.places && before.zoom !== zoom && held.current) {
      const { x, y, left, top } = held.current;
      box.scrollLeft = offsetLeft + x * zoom - left;
      box.scrollTop = offsetTop + y * zoom - top;
    }
    const node = places.get(id);
    const old = before.settings?.vertical === vertical && before.places.get(id);
    if (old) {
      box.scrollLeft += (node.x - old.x) * zoom;
      box.scrollTop += (node.y - old.y) * zoom;
    }
    if (!changed) return;
    const heads = vertical ? { left: offsetLeft, top: 16 } : { left: 24, top: offsetTop };
    const show = nodes => {
      const from = key => Math.min(...nodes.map(each => each[key]));
      const right = Math.max(...nodes.map(each => each.x + TILE.width)) + (vertical ? 0 : BEAD);
      const bottom = Math.max(...nodes.map(each => each.y + each.height)) + (vertical ? BEAD : 0);
      box.scrollLeft += nudge(offsetLeft + from("x") * zoom, offsetLeft + right * zoom, offsetLeft + (node.x + TILE.width / 2) * zoom,
        box.scrollLeft + heads.left, box.scrollLeft + box.clientWidth - 24);
      box.scrollTop += nudge(offsetTop + from("y") * zoom, offsetTop + bottom * zoom, offsetTop + (node.y + node.height / 2) * zoom,
        box.scrollTop + heads.top, box.scrollTop + box.clientHeight - 24);
    };
    if (node.kids.length) show(node.kids);
    show([node]);
  }, [tree, selectedId, rootId, settings, vertical, zoom]);

  // `point` is where the pointer is in the window.
  const zoomTo = useCallback((size, point) => {
    const next = limit(size);
    if (next === latest.current) return;
    const box = scroller.current.getBoundingClientRect();
    const area = canvas.current.getBoundingClientRect();
    const { x, y } = point || { x: box.left + box.width / 2, y: box.top + box.height / 2 };
    const drawn = last.current.zoom;
    held.current = { x: (x - area.left) / drawn, y: (y - area.top) / drawn, left: x - box.left, top: y - box.top };
    latest.current = next;
    onZoom(next);
  }, [onZoom]);

  useEffect(() => {
    const box = scroller.current;
    let start = null; // The size and, for fingers, their distance when a pinch began.
    const listen = (name, action) => {
      box.addEventListener(name, action, { passive: false });
      return () => box.removeEventListener(name, action);
    };
    const fingers = ([a, b]) => ({
      distance: Math.hypot(a.clientX - b.clientX, a.clientY - b.clientY),
      middle: { x: (a.clientX + b.clientX) / 2, y: (a.clientY + b.clientY) / 2 }
    });
    const stops = [
      // Ctrl or Cmd with the wheel. Browsers also report a trackpad pinch like this, except Safari.
      listen("wheel", event => {
        if (!event.ctrlKey && !event.metaKey) return;
        event.preventDefault();
        const turn = Math.max(-20, Math.min(20, event.deltaY));
        zoomTo(latest.current * Math.exp(-turn / 100), { x: event.clientX, y: event.clientY });
      }),
      listen("gesturestart", event => {
        event.preventDefault();
        start = { zoom: latest.current };
      }),
      listen("gesturechange", event => {
        event.preventDefault();
        if (start) zoomTo(start.zoom * event.scale, { x: event.clientX, y: event.clientY });
      }),
      listen("touchstart", event => {
        if (event.touches.length === 2) start = { zoom: latest.current, distance: fingers(event.touches).distance };
      }),
      listen("touchmove", event => {
        if (event.touches.length !== 2 || !start?.distance) return;
        event.preventDefault();
        const { distance, middle } = fingers(event.touches);
        zoomTo(start.zoom * distance / start.distance, middle);
      })
    ];
    return () => stops.forEach(stop => stop());
  }, [zoomTo]);

  return { scroller, canvas, pressed, zoomTo };
}

// How far to scroll so that from…to is visible. Of something too long to fit,
// only the part nearest to `focus` is shown.
function nudge(from, to, focus, viewFrom, viewTo) {
  const room = viewTo - viewFrom;
  if (to - from > room) {
    const near = Math.min(to, Math.max(from, focus));
    [from, to] = [Math.max(from, near - room / 2), Math.min(to, near + room / 2)];
  }
  if (from < viewFrom) return from - viewFrom;
  return to > viewTo ? to - viewTo : 0;
}
