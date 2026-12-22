import { nodeLines } from "../lib/nodeLines.js";
import { generationClass } from "./generation.js";
import { Icon } from "./Icon.jsx";
import { Toggle } from "./Tree.jsx";

// One person at a time: ancestors above, children below. Each child can be
// opened in place to show their own children.
export function PhoneTree({ family, root, person, editing, settings, expanded, onSelect, onTask, onDetails }) {
  const path = family.pathTo(person.id);
  const first = path.indexOf(root);
  const children = family.childrenOf(person.id);
  return (
    <section className="phone-tree" aria-label="Cây gia phả">
      {path.map((ancestor, index) => index >= first && ancestor !== person && (
        <button key={ancestor.id} className={`ancestor ${generationClass(index + 1)}`} onClick={() => onSelect(ancestor.id)}>
          <span className="tile-name">{ancestor.name}</span><span>Đời {index + 1}</span>
        </button>
      ))}
      <div className="current">
        <h2>{person.name}</h2>
        <p>{[place(family, person, path.length), ...nodeLines(person, settings)].join(" · ")}</p>
        <div className="actions">
          <button className="button primary" onClick={onDetails}>Xem chi tiết</button>
          {editing && <button className="button" onClick={() => onTask({ type: "edit", id: person.id })}>Sửa</button>}
          {editing && <button className="button" onClick={() => onTask({ type: "delete", id: person.id })}>Xóa</button>}
        </div>
      </div>
      <div className="children">
        {children.map(child => (
          <Child key={child.id} family={family} person={child} generation={path.length + 1} settings={settings}
            expanded={expanded} onSelect={onSelect} />
        ))}
        {!children.length && <p className="soft">Chưa ghi nhận con.</p>}
        {editing && (
          <button className="add-button" onClick={() => onTask({ type: "child", id: person.id })}>
            <Icon name="add" />Thêm con
          </button>
        )}
      </div>
    </section>
  );
}

function Child({ family, person, generation, settings, expanded, onSelect }) {
  const count = family.countDescendants(person.id);
  const open = count > 0 && expanded.isOpen(person.id);
  return (
    <>
      <div className={`child ${generationClass(generation)}`}>
        <button className="child-main" onClick={() => onSelect(person.id)}>
          <span className="tile-name">{person.name}</span>
          {nodeLines(person, settings).map(line => <span key={line} className="tile-line">{line}</span>)}
          {family.spouseText(person)}
        </button>
        {count > 0 && <Toggle person={person} count={count} open={open} vertical onToggle={expanded.set} />}
      </div>
      {open && (
        <div className="children">
          {family.childrenOf(person.id).map(child => (
            <Child key={child.id} family={family} person={child} generation={generation + 1} settings={settings}
              expanded={expanded} onSelect={onSelect} />
          ))}
        </div>
      )}
    </>
  );
}

export function place(family, person, generation) {
  if (!person.parentId) return `Đời ${generation} · cụ tổ`;
  return `Đời ${generation} · con thứ ${family.birthPlace(person)} của ${family.get(person.parentId).name}`;
}
