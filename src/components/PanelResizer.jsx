import { useRef, useState } from "react";
import { PANEL } from "../hooks.js";

const STEP = 24; // For each press of an arrow key.

// The line between the tree and the panel: drag it, use the arrow keys, or
// double-click it for the usual width.
export function PanelResizer({ width, onChange }) {
  const [dragging, setDragging] = useState(false);
  const drag = useRef(null);
  const area = event => event.currentTarget.parentElement;
  const largest = main => Math.max(PANEL.min, main.clientWidth - PANEL.tree);
  const fit = (value, main) => Math.round(Math.min(largest(main), Math.max(PANEL.min, value)));
  // The window can be too small for the width that was chosen.
  const shown = event => event.currentTarget.nextElementSibling.offsetWidth;

  function start(event) {
    if (event.button !== 0) return;
    event.preventDefault(); // No text gets selected on the way.
    event.currentTarget.focus({ focusVisible: false });
    event.currentTarget.setPointerCapture(event.pointerId);
    drag.current = { from: event.clientX, width: shown(event), next: null };
    setDragging(true);
  }

  // While dragging only the style changes; drawing the whole tree each time would be slow.
  function move(event) {
    if (!drag.current || event.clientX === drag.current.from && drag.current.next === null) return;
    drag.current.next = fit(drag.current.width + drag.current.from - event.clientX, area(event));
    area(event).style.setProperty("--panel-width", `${drag.current.next}px`);
  }

  function end() {
    if (!drag.current) return;
    const { next } = drag.current;
    drag.current = null;
    setDragging(false);
    if (next !== null) onChange(next);
  }

  function handleKey(event) {
    const now = shown(event);
    const next = { ArrowLeft: now + STEP, ArrowRight: now - STEP, Home: PANEL.min, End: Infinity, Enter: PANEL.usual }[event.key];
    if (next === undefined) return;
    event.preventDefault();
    onChange(fit(next, area(event)));
  }

  return (
    <div className={dragging ? "resizer dragging" : "resizer"} role="separator" tabIndex={0} aria-orientation="vertical"
      aria-label="Độ rộng của khung thông tin" aria-valuenow={width} aria-valuemin={PANEL.min} aria-valuetext={`${width} điểm ảnh`}
      title="Kéo để đổi độ rộng, bấm đúp để về mặc định"
      onPointerDown={start} onPointerMove={move} onPointerUp={end} onPointerCancel={end} onLostPointerCapture={end}
      onDoubleClick={() => onChange(PANEL.usual)} onKeyDown={handleKey} />
  );
}
