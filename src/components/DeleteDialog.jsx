import { useState } from "react";
import { ConflictError } from "../data/errors.js";
import { ROOT_ID } from "../lib/family.js";
import { describeError, Dialog } from "./Dialog.jsx";

export function DeleteDialog({ family, person, store, onClose, onDone }) {
  const [deleting, setDeleting] = useState(false);
  const [error, setError] = useState("");
  const blockers = family.deleteBlockers(person);

  if (person.id === ROOT_ID || blockers.length) {
    const reason = person.id === ROOT_ID ? "Không thể xóa cụ tổ."
      : `Người này còn ${blockers.join(" và ")} trong gia phả. Hãy xóa hoặc sửa những người đó trước.`;
    return (
      <Dialog title={`Chưa thể xóa ${person.name}`} lead={reason} onClose={onClose}>
        <div className="dialog-actions"><button className="button" onClick={onClose}>Đã hiểu</button></div>
      </Dialog>
    );
  }

  async function remove() {
    setDeleting(true);
    setError("");
    try {
      await store.deleteMember(person.id);
      onDone();
    } catch (problem) {
      if (!(problem instanceof ConflictError)) console.error(problem);
      setDeleting(false);
      setError(problem instanceof ConflictError
        ? "Vừa có người thân của người này được thêm vào, nên chưa thể xóa." : describeError(problem));
    }
  }

  return (
    <Dialog title={`Xóa ${person.name}?`} lead="Không có lịch sử thay đổi, nên việc này không thể hoàn tác."
      busy={deleting} onClose={onClose}>
      {error && <p className="error" role="alert">{error}</p>}
      <div className="dialog-actions">
        <button className="button" disabled={deleting} onClick={onClose} autoFocus>Hủy</button>
        <button className="button delete" disabled={deleting} onClick={remove}>{deleting ? "Đang xóa…" : "Xác nhận xóa"}</button>
      </div>
    </Dialog>
  );
}
