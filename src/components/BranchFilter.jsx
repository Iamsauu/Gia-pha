// "Everyone" and one button per branch, each with a number.
export function BranchFilter({ branches, value, onChange }) {
  return (
    <div className="filters">
      {branches.map(({ id, name, count }) => (
        <button key={id} aria-pressed={id === value} onClick={() => onChange(id)}>{name} <span>{count}</span></button>
      ))}
    </div>
  );
}
