import { useState } from "react";
import { ROOT_ID } from "../lib/family.js";

// Everyone at once: a section per branch, generation 3 as headings,
// generation 4 in bold, later generations listed after their parent.
export function Overview({ family, onSelect }) {
  const [branchId, setBranchId] = useState("");
  const branches = family.childrenOf(ROOT_ID);
  const shown = branches.some(branch => branch.id === branchId) ? branches.filter(branch => branch.id === branchId) : branches;
  const filters = [{ id: "", name: "Tất cả", count: family.countDescendants(ROOT_ID) + 1 },
    ...branches.map(branch => ({ id: branch.id, name: branch.name, count: family.countDescendants(branch.id) + 1 }))];
  const name = person => <button key={person.id} onClick={() => onSelect(person.id)}>{person.name}</button>;
  const descendants = person => family.childrenOf(person.id).flatMap(child => [child, ...descendants(child)]);

  return (
    <section className="overview" aria-label="Toàn bộ gia phả">
      <div className="filters">
        {filters.map(filter => (
          <button key={filter.id} aria-pressed={filter.id === (shown.length === branches.length ? "" : branchId)}
            onClick={() => setBranchId(filter.id)}>
            {filter.name} <span>{filter.count}</span>
          </button>
        ))}
      </div>
      {shown.map(branch => (
        <section key={branch.id}>
          <h2>{name(branch)}</h2>
          <div className="overview-columns">
            {family.childrenOf(branch.id).map(third => (
              <div key={third.id} className="overview-family">
                <h3>{name(third)}</h3>
                {family.childrenOf(third.id).map(fourth => (
                  <div key={fourth.id} className="overview-group">
                    <h4>{name(fourth)}</h4>
                    <div className="overview-names">{descendants(fourth).map(name)}</div>
                  </div>
                ))}
              </div>
            ))}
          </div>
        </section>
      ))}
    </section>
  );
}
