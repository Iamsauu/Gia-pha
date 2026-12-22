import { useState } from "react";
import { ROOT_ID } from "../lib/family.js";

// A search field over a list of people to tick, each standing for their branch.
// `chosen` holds what was ticked, `branches` leaves out those inside another one.
export function BranchPicker({ family, chosen, branches, onChange }) {
  const [query, setQuery] = useState("");
  const results = query.trim() ? family.search(query) : null;
  const found = results ? [...new Set(results.map(result => result.treeId))].map(family.get) : family.byGeneration;
  // Someone found by the name of their wife or husband shows that name too.
  const reason = ({ id }) => (results && !results.some(result => result.id === id) ? ` · ${family.spouseText(family.get(id))}` : "");
  const people = found.filter(person => person.id !== ROOT_ID);
  const covered = id => !branches.includes(id) && branches.find(branch => family.isWithin(id, branch));
  const remove = id => onChange(chosen.filter(other => other !== id));
  const toggle = id => (chosen.includes(id) ? remove(id) : onChange([...chosen, id]));

  function handleKey(event) {
    if (event.key === "Enter") event.preventDefault(); // Would start the export.
    if (event.key === "Escape" && query) {
      event.preventDefault();
      setQuery("");
    }
  }

  return (
    <div className="branches">
      <div className="search">
        <input type="search" value={query} onChange={event => setQuery(event.target.value)} onKeyDown={handleKey} autoComplete="off"
          aria-label="Tìm nhánh để xuất" placeholder="Tìm tên hoặc hiệu, không cần dấu" />
      </div>
      <div className="branch-list" role="group" aria-label="Các nhánh">
        {people.map(person => {
          const within = covered(person.id);
          return (
            <label className="check" key={person.id}>
              <input type="checkbox" checked={Boolean(within) || chosen.includes(person.id)} disabled={Boolean(within)}
                onChange={() => toggle(person.id)} />
              <span>
                {person.name}
                <small>
                  {within
                    ? `Đã có trong nhánh ${family.get(within).name}`
                    : `${family.describe(person)} · ${family.countDescendants(person.id) + 1} người`}
                  {reason(person)}
                </small>
              </span>
            </label>
          );
        })}
        {!people.length && <p className="soft" role="status">Không tìm thấy ai có tên này.</p>}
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
