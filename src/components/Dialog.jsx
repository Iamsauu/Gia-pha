import { useLayoutEffect, useRef } from "react";

// A native modal dialog: keeps focus inside and closes with Esc unless busy.
export function Dialog({ title, lead, busy = false, onClose, children }) {
  const dialog = useRef(null);
  // Closing before the element is removed returns focus to the button that opened it.
  useLayoutEffect(() => {
    const element = dialog.current;
    element.showModal();
    return () => element.close();
  }, []);
  return (
    <dialog ref={dialog} aria-labelledby="dialog-title"
      onCancel={event => { event.preventDefault(); if (!busy) onClose(); }}>
      <h2 id="dialog-title">{title}</h2>
      {lead && <p className="soft">{lead}</p>}
      {children}
    </dialog>
  );
}

export function MessageDialog({ title, text, onClose }) {
  return (
    <Dialog title={title} onClose={onClose}>
      <p>{text}</p>
      <div className="dialog-actions"><button className="button" onClick={onClose}>Đã hiểu</button></div>
    </Dialog>
  );
}

export function describeError(error) {
  if (error.code === "permission-denied") return "Tài khoản này không còn quyền sửa, hoặc dữ liệu không hợp lệ. Chưa có gì được lưu.";
  return "Chưa lưu được. Kiểm tra kết nối mạng rồi thử lại.";
}
