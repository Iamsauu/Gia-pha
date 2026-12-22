import { yearsText } from "../lib/nodeLines.js";

// The two choices of what a tile shows, used by the settings and the export.
export function TileOptions({ family, options, onChange, disabled }) {
  const option = (key, label) => (
    <label className="check">
      <input type="checkbox" checked={options[key]} onChange={event => onChange(key, event.target.checked)} />{label}
    </label>
  );
  return (
    <fieldset className="choices" disabled={disabled}>
      <legend>Hiện trên mỗi ô</legend>
      {option("showYears", "Năm sinh, năm mất")}
      {!family.members.some(yearsText) && <p className="soft check-note">Chưa có ai được ghi năm sinh hoặc năm mất.</p>}
      {option("showAlias", "Tên tự, hiệu")}
    </fieldset>
  );
}
