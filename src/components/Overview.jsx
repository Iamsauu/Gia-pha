import { ROOT_ID } from "../lib/family.js";
import { useKeptScroll } from "../useRoute.js";
import { BranchFilter } from "./BranchFilter.jsx";
import { Statistics } from "./Statistics.jsx";

// Everyone at once, stacked in one column: a block for each branch, in it a
// block for each person of generation 3, in that a row for each of generation
// 4 with all their descendants.
export function Overview({ family, branchId, onBranch, onSelect }) {
  const page = useKeptScroll("all");
  const branches = family.childrenOf(ROOT_ID);
  const shown = branches.some(branch => branch.id === branchId) ? branches.filter(branch => branch.id === branchId) : branches;
  const filters = [{ id: ROOT_ID, name: "Tất cả", count: family.countDescendants(ROOT_ID) + 1 },
    ...branches.map(branch => ({ id: branch.id, name: branch.name, count: family.countDescendants(branch.id) + 1 }))];
  const count = person => `${family.countDescendants(person.id) + 1} người`;
  const name = person => <button key={person.id} onClick={() => onSelect(person.id)}>{person.name}</button>;
  const descendants = person => family.childrenOf(person.id).flatMap(child => [child, ...descendants(child)]);

  return (
    <section className="overview" ref={page} aria-label="Toàn bộ gia phả">
      <div className="overview-stack">
        <Statistics family={family} />
        <BranchFilter branches={filters} value={shown.length === branches.length ? ROOT_ID : branchId} onChange={onBranch} />
        {shown.map(branch => (
          <section key={branch.id} className="overview-branch">
            <header className="gen-2"><h2>{name(branch)}</h2><span>Đời 2 · {count(branch)}</span></header>
            {family.childrenOf(branch.id).map(third => (
              <div key={third.id} className="overview-family">
                <header className="gen-3"><h3>{name(third)}</h3><span>{count(third)}</span></header>
                {family.childrenOf(third.id).map(fourth => {
                  const later = descendants(fourth);
                  return (
                    <div key={fourth.id} className="overview-group">
                      <h4>{name(fourth)}</h4>
                      {later.length > 0 && <div className="overview-names">{later.map(name)}</div>}
                    </div>
                  );
                })}
              </div>
            ))}
          </section>
        ))}
      </div>
    </section>
  );
}
