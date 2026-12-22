import { useLayoutEffect, useMemo, useRef } from "react";
import { nodeLines } from "../lib/nodeLines.js";
import { plaquePath } from "../lib/plaque.js";
import { INDENT, layoutTree, TILE } from "../lib/treeLayout.js";
import { generationClass } from "./generation.js";
import { Icon } from "./Icon.jsx";

const { width } = TILE;
const BEAD = 28; // How far the button for the children sticks out.
const place = ({ x, y, width, height }) => ({ left: x, top: y, width, height });

export function Tree({ family, root, person, editing, settings, expanded, onSelect, onToggle, onVertical, onTask }) {
  const { vertical } = settings;
  const { isOpen } = expanded;
  const shown = family.members.filter(({ id }) => isOpen(id)).map(({ id }) => id).join();
  const tree = useMemo(() => {
    const open = new Set(shown.split(","));
    return layoutTree(family, {
      rootId: root.id, selectedId: person.id, isOpen: id => open.has(id), vertical, editing,
      heightOf: someone => TILE.height + nodeLines(someone, settings).length * TILE.line
    });
  }, [family, person.id, root.id, shown, vertical, editing, settings]);
  const [scroller, canvas, pressed] = useKeptPlace(tree, { selectedId: person.id, rootId: root.id, settings });

  function toggle(id, open) {
    pressed.current = id;
    onToggle(id, open);
  }

  return (
    <div className="tree-area">
      <div className="tree-bar">
        <div className="switch" role="group" aria-label="Chiều của cây">
          <button aria-pressed={!vertical} onClick={() => onVertical(false)}>Ngang</button>
          <button aria-pressed={vertical} onClick={() => onVertical(true)}>Dọc</button>
        </div>
        <button className="link" onClick={expanded.openAll}>Mở tất cả</button>
        <button className="link" onClick={expanded.closeOthers}>Thu gọn</button>
      </div>
      <section className={vertical ? "tree vertical" : "tree"} aria-label="Cây gia phả" ref={scroller}>
        <div className="tree-body">
          <div className="tree-heads" style={vertical ? { height: tree.height } : { width: tree.width }}>
            {tree.heads.map(head => (
              <div key={head.generation} style={vertical ? { top: head.y } : { left: head.x, width }}>
                <b>Đời {head.generation}</b><span> · </span>{head.count} người
              </div>
            ))}
          </div>
          <div className="tree-canvas" style={{ width: tree.width, height: tree.height }} ref={canvas}>
            {tree.lines.map((line, index) => (
              <div key={index} className={line.onPath ? "wire on-path" : "wire"} style={place(line)} aria-hidden="true" />
            ))}
            {tree.nodes.map(node => (
              <Tile key={node.person.id} node={node} family={family} editing={editing} vertical={vertical}
                lines={nodeLines(node.person, settings)} open={isOpen(node.person.id)}
                onSelect={onSelect} onToggle={toggle} onTask={onTask} />
            ))}
            {tree.add && (
              <button className="add-tile" style={place({ ...tree.add, width })} onClick={() => onTask({ type: "child", id: person.id })}>
                <Icon name="add" />Thêm con
              </button>
            )}
          </div>
        </div>
      </section>
    </div>
  );
}

// Opening a branch moves the others. This keeps the pressed or selected tile
// where it was on screen, then brings the children just opened into view.
function useKeptPlace(tree, { selectedId, rootId, settings }) {
  const { vertical } = settings;
  const scroller = useRef(null);
  const canvas = useRef(null);
  const pressed = useRef(null);
  const last = useRef({});

  useLayoutEffect(() => {
    const before = last.current;
    const places = new Map(tree.nodes.map(node => [node.person.id, node]));
    const id = places.has(pressed.current) ? pressed.current : selectedId;
    const changed = pressed.current || before.selectedId !== selectedId || before.rootId !== rootId || before.settings !== settings;
    pressed.current = null;
    last.current = { selectedId, rootId, settings, places };

    const box = scroller.current;
    const node = places.get(id);
    const old = before.settings?.vertical === vertical && before.places.get(id);
    if (old) {
      box.scrollLeft += node.x - old.x;
      box.scrollTop += node.y - old.y;
    }
    if (!changed) return;
    const { offsetLeft, offsetTop } = canvas.current;
    const heads = vertical ? { left: offsetLeft, top: 16 } : { left: 24, top: offsetTop };
    const show = nodes => {
      const from = key => Math.min(...nodes.map(each => each[key]));
      const right = Math.max(...nodes.map(each => each.x + width)) + (vertical ? 0 : BEAD);
      const bottom = Math.max(...nodes.map(each => each.y + each.height)) + (vertical ? BEAD : 0);
      box.scrollLeft += nudge(offsetLeft + from("x"), offsetLeft + right, offsetLeft + node.x + width / 2,
        box.scrollLeft + heads.left, box.scrollLeft + box.clientWidth - 24);
      box.scrollTop += nudge(offsetTop + from("y"), offsetTop + bottom, offsetTop + node.y + node.height / 2,
        box.scrollTop + heads.top, box.scrollTop + box.clientHeight - 24);
    };
    if (node.kids.length) show(node.kids);
    show([node]);
  }, [tree, selectedId, rootId, settings, vertical]);

  return [scroller, canvas, pressed];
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

function Tile({ node, family, editing, vertical, lines, open, onSelect, onToggle, onTask }) {
  const { person, selected, onPath, height } = node;
  const count = family.countDescendants(person.id);
  const spouses = family.spouseText(person);
  const texts = [...lines, spouses].filter(Boolean);
  const state = selected ? "selected" : onPath ? "on-path" : "";
  // Where the line to the children starts.
  let exit = { left: "100%", top: node.tile / 2 };
  if (vertical) exit = { left: node.listed ? INDENT / 2 : "50%", top: "100%" };
  return (
    <div className={`tile ${generationClass(node.generation)} ${state}`} style={place({ ...node, width })}>
      <svg className="plaque" viewBox={`0 0 ${width} ${height}`} aria-hidden="true">
        <path className="plaque-body" d={plaquePath(width, height, 10)} />
        <path className="plaque-frame" d={plaquePath(width, height, 10, 5)} />
      </svg>
      <button className="tile-main" title={[person.name, ...texts].join("\n")} aria-pressed={selected} onClick={() => onSelect(person.id)}>
        <span className="tile-name">{person.name}</span>
        {texts.map(text => <span key={text} className="tile-line">{text}</span>)}
      </button>
      {selected && editing && (
        <div className="tile-tools">
          <button onClick={() => onTask({ type: "edit", id: person.id })}>Sửa</button>
          <button onClick={() => onTask({ type: "delete", id: person.id })}>Xóa</button>
        </div>
      )}
      {count > 0 && <Toggle person={person} count={count} open={open} style={exit} onToggle={onToggle} />}
    </div>
  );
}

// Shows or hides someone's children without selecting them. Closed, it says
// how many descendants are hidden.
export function Toggle({ person, count, open, style, onToggle }) {
  const label = `${open ? "Thu gọn" : "Mở"} nhánh ${person.name}, ${count} con cháu`;
  return (
    <button className="toggle" style={style} aria-expanded={open} aria-label={label} title={label} onClick={() => onToggle(person.id, !open)}>
      <span>{open ? <Icon name="less" /> : count}</span>
    </button>
  );
}
