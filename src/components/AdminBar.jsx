import { useState } from "react";
import { Dialog } from "./Dialog.jsx";

// For admins: what can be edited right now, the backup, and the one-time copy
// of the previous site's data. Visitors only see it when they read the bundled copy.
export function AdminBar({ database, family, onDone }) {
  const { source, isAdmin, user } = database;
  const [importing, setImporting] = useState(false);
  if (!isAdmin && source !== "bundled") return null;

  let text = `Đang quản trị: ${user?.email}`;
  if (source === "bundled") text = "Không đọc được cơ sở dữ liệu. Đây là bản lưu kèm trang, có thể chưa có thay đổi mới nhất.";
  if (source === "old-tree") text = "Dữ liệu còn ở dạng cũ, chưa sửa được. Hãy chuyển sang cơ sở dữ liệu mới trước.";

  return (
    <div className="admin-bar">
      <span>{text}</span>
      {isAdmin && source === "old-tree" && <button className="button primary" onClick={() => setImporting(true)}>Chuyển dữ liệu</button>}
      {isAdmin && <button className="button" onClick={() => download(family.members)}>Tải bản sao JSON</button>}
      {importing && (
        <ImportDialog database={database} onClose={() => setImporting(false)}
          onDone={count => { setImporting(false); onDone(`Đã chuyển ${count} người.`); database.reload(); }} />
      )}
    </div>
  );
}

function ImportDialog({ database, onClose, onDone }) {
  const { members, store } = database;
  const [saved, setSaved] = useState(null);
  const [error, setError] = useState("");
  const busy = saved !== null;

  async function run() {
    setSaved(0);
    setError("");
    try {
      const latest = await store.loadOldTree();
      await store.importMembers(latest, setSaved);
      onDone(latest.length);
    } catch (problem) {
      console.error(problem);
      setSaved(null);
      setError(`Chưa chuyển xong, trang vẫn dùng dữ liệu cũ. Có thể thử lại. (${problem.message})`);
    }
  }

  return (
    <Dialog title={`Chuyển ${members.length} người sang cơ sở dữ liệu mới?`} busy={busy} onClose={onClose}
      lead="Mỗi người thành một bản ghi riêng. Dữ liệu cũ được giữ nguyên, nhưng trang sẽ không đọc nó nữa.">
      {busy && <progress max={members.length} value={saved} aria-label="Tiến độ chuyển dữ liệu" />}
      {error && <p className="error" role="alert">{error}</p>}
      <div className="dialog-actions">
        <button className="button" disabled={busy} onClick={onClose}>Hủy</button>
        <button className="button save" disabled={busy} onClick={run}>{busy ? `Đã chuyển ${saved} người…` : "Xác nhận chuyển"}</button>
      </div>
    </Dialog>
  );
}

function download(members) {
  const records = members.map(({ updatedAt, ...member }) => member);
  const link = document.createElement("a");
  link.href = URL.createObjectURL(new Blob([`${JSON.stringify(records, null, 2)}\n`], { type: "application/json" }));
  link.download = `gia-pha-${new Date().toISOString().slice(0, 10)}.json`;
  link.click();
  setTimeout(() => URL.revokeObjectURL(link.href), 1000);
}
