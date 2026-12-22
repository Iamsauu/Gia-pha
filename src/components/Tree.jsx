import { useMemo } from "react";
import { nodeLines } from "../lib/nodeLines.js";
import { plaquePath } from "../lib/plaque.js";
import { INDENT, layoutTree, TILE } from "../lib/treeLayout.js";
import { generationClass } from "./generation.js";
import { Icon } from "./Icon.jsx";
import { useTreeView, ZOOM_STEPS } from "./useTreeView.js";

const { width } = TILE;
const place = ({ x, y, width, height }) => ({ left: x, top: y, width, height });

export function Tree({ family, root, person, editing, settings, expanded, zoom, onZoom, onSelect, onToggle, onVertical, onTask }) {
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
  const { scroller, canvas, pressed, zoomTo } = useTreeView(tree, { selectedId: person.id, rootId: root.id, settings, zoom, onZoom });
  const smaller = ZOOM_STEPS.findLast(step => step < zoom - .01);
  const larger = ZOOM_STEPS.find(step => step > zoom + .01);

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
        <div className="switch" role="group" aria-label="Cỡ của cây">
          <button className="zoom" aria-label="Thu nhỏ" title="Thu nhỏ" disabled={!smaller} onClick={() => zoomTo(smaller)}><Icon name="less" /></button>
          <button aria-label={`Cỡ ${Math.round(zoom * 100)}%, về 100%`} title="Về 100%" onClick={() => zoomTo(1)}>{Math.round(zoom * 100)}%</button>
          <button className="zoom" aria-label="Phóng to" title="Phóng to" disabled={!larger} onClick={() => zoomTo(larger)}><Icon name="add" /></button>
        </div>
        <button className="link" onClick={expanded.openAll}>Mở tất cả</button>
        <button className="link" onClick={expanded.closeOthers}>Thu gọn</button>
      </div>
      <section className={vertical ? "tree vertical" : "tree"} aria-label="Cây gia phả" ref={scroller}>
        <div className="tree-body">
          <div className="tree-heads" style={vertical ? { height: tree.height * zoom } : { width: tree.width * zoom }}>
            {tree.heads.map(head => (
              <div key={head.generation} style={vertical ? { top: head.y * zoom } : { left: head.x * zoom, width: width * zoom }}>
                <b>Đời {head.generation}</b><span> · </span>{head.count} người
              </div>
            ))}
          </div>
          <div className="tree-canvas" style={{ width: tree.width * zoom, height: tree.height * zoom }} ref={canvas}>
            <div className="tree-scale" style={{ width: tree.width, height: tree.height, transform: zoom === 1 ? undefined : `scale(${zoom})` }}>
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
        </div>
      </section>
    </div>
  );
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
