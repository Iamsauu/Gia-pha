import { useLayoutEffect, useMemo, useRef } from "react";
import { nodeLines } from "../lib/nodeLines.js";
import { layoutBranch, TILE } from "../lib/family.js";
import { generationClass } from "./generation.js";
import { Icon } from "./Icon.jsx";

const place = ({ x, y, width, height }) => ({ left: x, top: y, width, height });

export function Tree({ family, root, person, editing, settings, onSelect, onTask }) {
  const branch = useMemo(() => layoutBranch(family, person.id, {
    editing, rootId: root.id, heightOf: someone => TILE.height + nodeLines(someone, settings).length * TILE.line
  }), [family, person.id, root.id, editing, settings]);
  const scroller = useRef(null);
  const selected = useRef(null);

  // Keeps the selected person and their children in view.
  useLayoutEffect(() => {
    scroller.current.scrollLeft = scroller.current.scrollWidth;
    selected.current?.scrollIntoView({ block: "nearest", inline: "nearest" });
  }, [person.id, root.id, settings]);

  return (
    <section className="tree" aria-label="Cây gia phả" ref={scroller}>
      <div className="tree-heads" style={{ width: branch.width }}>
        {branch.columns.map(column => (
          <div key={column.generation} style={{ left: column.x, width: TILE.width }}>
            <b>Đời {column.generation}</b> · {column.count} người
          </div>
        ))}
      </div>
      <div className="tree-canvas" style={{ width: branch.width, height: branch.height }}>
        {branch.lines.map((line, index) => (
          <div key={index} className={line.onPath ? "wire on-path" : "wire"} style={place(line)} aria-hidden="true" />
        ))}
        {branch.nodes.map(node => (
          <Tile key={node.person.id} node={node} family={family} editing={editing} lines={nodeLines(node.person, settings)} onSelect={onSelect} onTask={onTask}
            ref={node.selected ? selected : null} />
        ))}
        {branch.add && (
          <button className="add-tile" style={place({ ...branch.add, width: TILE.width, height: TILE.height })}
            onClick={() => onTask({ type: "child", id: person.id })}>
            <Icon name="add" />Thêm con
          </button>
        )}
      </div>
    </section>
  );
}

function Tile({ node, family, editing, lines, onSelect, onTask, ref }) {
  const { person, selected, onPath } = node;
  const descendants = family.countDescendants(person.id);
  const state = selected ? "selected" : onPath ? "on-path" : "";
  return (
    <div ref={ref} className={`tile ${generationClass(node.generation)} ${state}`}
      style={place({ ...node, width: TILE.width })}>
      <button className="tile-main" title={[person.name, ...lines].join("\n")} aria-pressed={selected} onClick={() => onSelect(person.id)}>
        <span className="tile-name">{person.name}</span>
        {lines.map(line => <span key={line} className="tile-line">{line}</span>)}
        <span className="tile-detail">
          <span>{family.spouseText(person)}</span>
          {descendants > 0 && <Descendants count={descendants} />}
        </span>
      </button>
      {selected && editing && (
        <div className="tile-tools">
          <button onClick={() => onTask({ type: "edit", id: person.id })}>Sửa</button>
          <button onClick={() => onTask({ type: "delete", id: person.id })}>Xóa</button>
        </div>
      )}
    </div>
  );
}

export function Descendants({ count }) {
  return <span className="descendants"><span className="sr-only">Con cháu: </span>{count}<Icon name="next" /></span>;
}
