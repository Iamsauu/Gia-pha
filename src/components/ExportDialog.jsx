import { Fragment, useState } from "react";
import { buildCsv, buildGedcom } from "../export/dataFiles.js";
import { exportTree, fileName } from "../export/exportTree.js";
import { ROOT_ID } from "../lib/family.js";
import { saveFile } from "../lib/saveFile.js";
import { Dialog } from "./Dialog.jsx";
import { TileOptions } from "./TileOptions.jsx";

const count = (family, id) => family.countDescendants(id) + 1;

export function ExportDialog({ family, person, root, settings, onClose, onDone }) {
  // The whole tree, the part on screen and the selected person's branch, without repeats.
  const branches = [...new Set([root, person])].filter(member => member.id !== ROOT_ID);
  const [scope, setScope] = useState(root.id);
  const [format, setFormat] = useState("pdf");
  const [options, setOptions] = useState(settings); // Starts as on screen; changes stay in this export.
  const isPicture = format === "pdf" || format === "png";
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  async function save(event) {
    event.preventDefault();
    setBusy(true);
    setError("");
    try {
      if (isPicture) await exportTree(family, scope, format, options);
      else {
        const [build, ending, type] = format === "csv" ? [buildCsv, "csv", "text/csv"] : [buildGedcom, "ged", "text/plain"];
        saveFile(new Blob([build(family, family.withSpouses(scope))], { type }), `${fileName(family, scope)}.${ending}`);
      }
      onDone();
    } catch (problem) {
      console.error(problem);
      setBusy(false);
      setError("Không tạo được tệp trên thiết bị này. Thử xuất một nhánh nhỏ hơn.");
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
          {choice("scope", ROOT_ID, scope, setScope, `Toàn bộ cây, ${count(family, ROOT_ID)} người`)}
          {branches.map(member => (
            <Fragment key={member.id}>
              {choice("scope", member.id, scope, setScope, `Nhánh ${member.name}, ${count(family, member.id)} người`)}
            </Fragment>
          ))}
          {!branches.length && <p className="soft">Để xuất một nhánh, hãy chọn người đó trên cây trước.</p>}
        </fieldset>
        <fieldset className="choices" disabled={busy}>
          <legend>Định dạng</legend>
          {choice("format", "pdf", format, setFormat, "PDF, để in")}
          {choice("format", "png", format, setFormat, "PNG, ảnh để gửi")}
          {choice("format", "csv", format, setFormat, "CSV, bảng để mở bằng Excel")}
          {choice("format", "gedcom", format, setFormat, "GEDCOM, cho phần mềm gia phả khác")}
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
