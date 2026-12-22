import { useState } from "react";
import { exportTree } from "../export/exportTree.js";
import { ROOT_ID } from "../lib/family.js";
import { Dialog } from "./Dialog.jsx";
import { TileOptions } from "./TileOptions.jsx";

const count = (family, id) => family.countDescendants(id) + 1;

export function ExportDialog({ family, person, settings, onClose, onDone }) {
  const canBranch = person.id !== ROOT_ID;
  const [scope, setScope] = useState("all");
  const [format, setFormat] = useState("pdf");
  const [options, setOptions] = useState(settings); // Starts as on screen; changes stay in this export.
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  async function save(event) {
    event.preventDefault();
    setBusy(true);
    setError("");
    try {
      await exportTree(family, scope === "all" ? ROOT_ID : person.id, format, options);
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
    <Dialog title="Xuất cây gia phả" lead="Tất cả mọi người nằm trên một trang." busy={busy} onClose={onClose}>
      <form onSubmit={save}>
        <fieldset className="choices" disabled={busy}>
          <legend>Phạm vi</legend>
          {choice("scope", "all", scope, setScope, `Toàn bộ cây, ${count(family, ROOT_ID)} người`)}
          {canBranch
            ? choice("scope", "branch", scope, setScope, `Nhánh ${person.name}, ${count(family, person.id)} người`)
            : <p className="soft">Để xuất một nhánh, hãy chọn người đó trên cây trước.</p>}
        </fieldset>
        <fieldset className="choices" disabled={busy}>
          <legend>Định dạng</legend>
          {choice("format", "pdf", format, setFormat, "PDF, để in")}
          {choice("format", "png", format, setFormat, "PNG, ảnh để gửi")}
        </fieldset>
        <TileOptions family={family} options={options} disabled={busy}
          onChange={(key, value) => setOptions({ ...options, [key]: value })} />
        {error && <p className="error" role="alert">{error}</p>}
        <div className="dialog-actions">
          <button className="button" type="button" disabled={busy} onClick={onClose}>Hủy</button>
          <button className="button save" type="submit" disabled={busy}>{busy ? "Đang tạo tệp…" : "Tải xuống"}</button>
        </div>
      </form>
    </Dialog>
  );
}
