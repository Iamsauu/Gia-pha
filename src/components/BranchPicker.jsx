import { useEffect, useId, useRef, useState } from "react";
import { ROOT_ID } from "../lib/family.js";
import { Icon } from "./Icon.jsx";

// A dropdown to search and tick the people at the head of a branch: everyone
// with children, except the ancestor, whose branch is the whole tree.
// `chosen` holds who was ticked, `branches` leaves out those inside another one.
export function BranchPicker({ family, chosen, branches, onChange }) {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [active, setActive] = useState(0); // The option that Enter ticks.
  const box = useRef(null);
  const input = useRef(null);
  const listId = useId();

  const results = query.trim() ? family.search(query) : null;
  const found = results ? [...new Set(results.map(result => result.treeId))].map(family.get) : family.byGeneration;
  const heads = found.filter(person => person.id !== ROOT_ID && family.childrenOf(person.id).length);
  // Someone found by the name of their wife or husband shows that name too.
  const reason = ({ id }) => (results && !results.some(result => result.id === id) ? ` · ${family.spouseText(family.get(id))}` : "");
  const covered = id => !branches.includes(id) && branches.find(branch => family.isWithin(id, branch));
  const remove = id => onChange(chosen.filter(other => other !== id));

  useEffect(() => {
    if (open) box.current.querySelector(".active")?.scrollIntoView({ block: "nearest" });
  }, [open, active]);

  function search(text) {
    setQuery(text);
    setActive(0);
    setOpen(true);
  }

  function close() {
    setOpen(false);
    setQuery("");
    setActive(0);
  }

  // The list stays open for the next branch, and typing starts a new search.
  function toggle(index) {
    const { id } = heads[index];
    setActive(index);
    if (!covered(id)) chosen.includes(id) ? remove(id) : onChange([...chosen, id]);
    input.current.select();
  }

  function handleKey(event) {
    const step = { ArrowDown: 1, ArrowUp: -1 }[event.key];
    if (step) {
      event.preventDefault();
      if (!open) setOpen(true);
      else if (heads.length) setActive((active + step + heads.length) % heads.length);
    }
    if (event.key === "Enter") {
      event.preventDefault(); // Would start the export.
      if (open && heads.length) toggle(active);
    }
    if (event.key === "Escape" && open) {
      event.preventDefault(); // Closes the list, not the window.
      close();
    }
  }

  return (
    <div className="branches">
      <div className="dropdown" ref={box} onBlur={event => { if (!box.current.contains(event.relatedTarget)) close(); }}>
        <input ref={input} type="text" role="combobox" aria-expanded={open} aria-controls={listId} aria-autocomplete="list"
          aria-activedescendant={open && heads.length ? `${listId}-${active}` : undefined}
          aria-label="Người đứng đầu nhánh" placeholder="Chọn hoặc tìm người đứng đầu nhánh" autoComplete="off"
          value={query} onChange={event => search(event.target.value)} onClick={() => setOpen(true)} onKeyDown={handleKey} />
        <button type="button" tabIndex={-1} aria-label={open ? "Đóng danh sách" : "Mở danh sách"}
          onMouseDown={event => event.preventDefault()}
          onClick={() => { if (open) close(); else { input.current.focus(); setOpen(true); } }}><Icon name="down" /></button>
        {open && (
          <div className="dropdown-list" role="listbox" id={listId} aria-label="Các nhánh" aria-multiselectable="true"
            onMouseDown={event => event.preventDefault()}>
            {heads.map((person, index) => {
              const within = covered(person.id);
              const ticked = Boolean(within) || chosen.includes(person.id);
              return (
                <div key={person.id} id={`${listId}-${index}`} role="option" aria-selected={ticked} aria-disabled={Boolean(within)}
                  className={index === active ? "option active" : "option"} onClick={() => toggle(index)}>
                  <span className="tick">{ticked && <Icon name="check" />}</span>
                  <span>
                    {person.name}
                    <small>
                      {within
                        ? `Đã có trong nhánh ${family.get(within).name}`
                        : `${family.describe(person)} · ${family.countDescendants(person.id) + 1} người`}
                      {reason(person)}
                    </small>
                  </span>
                </div>
              );
            })}
            {!heads.length && <p className="soft" role="status">Không có người đứng đầu nhánh nào có tên này.</p>}
          </div>
        )}
      </div>
      <p className="soft" role="status">
        {branches.length
          ? `Đã chọn ${branches.length} nhánh, ${branches.reduce((sum, id) => sum + family.countDescendants(id) + 1, 0)} người.`
          : "Chưa chọn nhánh nào."}
      </p>
      {branches.length > 0 && (
        <div className="chips">
          {branches.map(id => (
            <button type="button" key={id} aria-label={`Bỏ nhánh ${family.get(id).name}`} onClick={() => remove(id)}>
              {family.get(id).name} <span aria-hidden="true">×</span>
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
