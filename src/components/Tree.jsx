import { useLayoutEffect, useMemo, useRef } from "react";
import { nodeLines } from "../lib/nodeLines.js";
import { layoutTree, TILE } from "../lib/treeLayout.js";
import { generationClass } from "./generation.js";
import { Icon } from "./Icon.jsx";

const { width } = TILE;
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
    const show = nodes => {
      const { offsetLeft, offsetTop } = canvas.current;
      const heads = vertical ? { left: offsetLeft, top: 16 } : { left: 24, top: offsetTop };
      const from = key => Math.min(...nodes.map(each => each[key]));
      const right = Math.max(...nodes.map(each => each.x + width));
      const bottom = Math.max(...nodes.map(each => each.y + each.height));
      box.scrollLeft += nudge(offsetLeft + from("x"), offsetLeft + right, box.scrollLeft + heads.left, box.scrollLeft + box.clientWidth - 24);
      box.scrollTop += nudge(offsetTop + from("y"), offsetTop + bottom, box.scrollTop + heads.top, box.scrollTop + box.clientHeight - 24);
    };
    if (node.kids.length) show(node.kids);
    show([node]);
  }, [tree, selectedId, rootId, settings, vertical]);

  return [scroller, canvas, pressed];
}

// How far to scroll so that from…to is visible. Of something too long to fit,
// the first part is enough, so that the generations above stay in view.
function nudge(from, to, viewFrom, viewTo) {
  const room = viewTo - viewFrom;
  if (to - from > room) to = from + room / 2;
  if (from < viewFrom) return from - viewFrom;
  return to > viewTo ? to - viewTo : 0;
}

function Tile({ node, family, editing, vertical, lines, open, onSelect, onToggle, onTask }) {
  const { person, selected, onPath } = node;
  const descendants = family.countDescendants(person.id);
  const state = selected ? "selected" : onPath ? "on-path" : "";
  return (
    <div className={`tile ${generationClass(node.generation)} ${state}`} style={place({ ...node, width })}>
      <div className="tile-top">
        <button className="tile-main" title={[person.name, ...lines].join("\n")} aria-pressed={selected} onClick={() => onSelect(person.id)}>
          <span className="tile-name">{person.name}</span>
          {lines.map(line => <span key={line} className="tile-line">{line}</span>)}
          <span className={descendants ? "tile-detail with-count" : "tile-detail"}>{family.spouseText(person)}</span>
        </button>
        {descendants > 0 && <Toggle person={person} count={descendants} open={open} vertical={vertical} onToggle={onToggle} />}
      </div>
      {selected && editing && (
        <div className="tile-tools">
          <button onClick={() => onTask({ type: "edit", id: person.id })}>Sửa</button>
          <button onClick={() => onTask({ type: "delete", id: person.id })}>Xóa</button>
        </div>
      )}
    </div>
  );
}

// Shows or hides someone's children without selecting them.
export function Toggle({ person, count, open, vertical, onToggle }) {
  const label = `${open ? "Thu gọn" : "Mở"} nhánh ${person.name}, ${count} con cháu`;
  const [closedIcon, openIcon] = vertical ? ["down", "up"] : ["next", "back"];
  return (
    <button className="toggle" aria-expanded={open} aria-label={label} title={label} onClick={() => onToggle(person.id, !open)}>
      {count}<Icon name={open ? openIcon : closedIcon} />
    </button>
  );
}
