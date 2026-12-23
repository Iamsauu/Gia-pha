import { useState } from "react";
import { buildCsv, buildGedcom } from "../export/dataFiles.js";
import { exportTree, fileName } from "../export/exportTree.js";
import { ROOT_ID } from "../lib/family.js";
import { saveFile } from "../lib/saveFile.js";
import { BranchPicker } from "./BranchPicker.jsx";
import { Dialog } from "./Dialog.jsx";
import { TileOptions } from "./TileOptions.jsx";

export function ExportDialog({ family, person, root, settings, onClose, onDone }) {
  // Starts with the part on screen; the selected person is ticked for when a branch is wanted, if they have children.
  const [scope, setScope] = useState(root.id === ROOT_ID ? "all" : "branches");
  const [chosen, setChosen] = useState([root.id === ROOT_ID ? person.id : root.id]
    .filter(id => id !== ROOT_ID && family.childrenOf(id).length));
  const branches = family.topmost(chosen);
  const [format, setFormat] = useState("pdf");
  const [options, setOptions] = useState(settings); // Starts as on screen; changes stay in this export.
  const isPicture = format === "pdf" || format === "png";
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  async function save(event) {
    event.preventDefault();
    const rootIds = scope === "all" ? [ROOT_ID] : branches;
    if (!rootIds.length) {
      setError("Hãy đánh dấu ít nhất một nhánh.");
      return;
    }
    setBusy(true);
    setError("");
    try {
      if (isPicture) await exportTree(family, rootIds, format, options);
      else {
        const [build, ending, type] = format === "csv" ? [buildCsv, "csv", "text/csv"] : [buildGedcom, "ged", "text/plain"];
        saveFile(new Blob([build(family, rootIds.flatMap(family.withSpouses))], { type }), `${fileName(family, rootIds)}.${ending}`);
      }
      onDone();
    } catch (problem) {
      console.error(problem);
      setBusy(false);
      setError("Không tạo được tệp trên thiết bị này. Thử xuất ít người hơn.");
    }
  }

  const choice = (name, value, current, choose, label) => (
    <label className="check">
      <input type="radio" name={name} checked={current === value} onChange={() => choose(value)} />{label}
    </label>
  );

  return (
    <Dialog title="Xuất cây gia phả" busy={busy} onClose={onClose}>
      <form onSubmit={save}>
        <fieldset className="choices" disabled={busy}>
          <legend>Phạm vi</legend>
          {choice("scope", "all", scope, setScope, `Toàn bộ cây, ${family.byGeneration.length} người`)}
          {choice("scope", "branches", scope, setScope, "Chọn nhánh")}
          {scope === "branches" && (
            <BranchPicker family={family} chosen={chosen} branches={branches}
              onChange={ids => { setChosen(ids); setError(""); }} />
          )}
        </fieldset>
        <fieldset className="choices" disabled={busy}>
          <legend>Định dạng</legend>
          {choice("format", "pdf", format, setFormat, "PDF, để in")}
          {choice("format", "png", format, setFormat, "PNG, ảnh để gửi")}
          {choice("format", "csv", format, setFormat, "CSV, bảng để mở bằng Excel")}
          {choice("format", "gedcom", format, setFormat, "GEDCOM, cho phần mềm gia phả khác")}
          {isPicture && scope === "branches" && branches.length > 1 && (
            <p className="soft">{format === "pdf" ? "Mỗi nhánh nằm trên một trang." : "Các nhánh nằm lần lượt trong một ảnh."}</p>
          )}
        </fieldset>
        {isPicture && (
          <TileOptions family={family} options={options} disabled={busy}
            onChange={(key, value) => setOptions({ ...options, [key]: value })} />
        )}
        {error && <p className="error" role="alert">{error}</p>}
        <div className="dialog-actions">
          <button className="button" type="button" disabled={busy} onClick={onClose}>Hủy</button>
          <button className="button save" type="submit" disabled={busy}>{busy ? "Đang tạo tệp…" : "Tải xuống"}</button>
        </div>
      </form>
    </Dialog>
  );
}
